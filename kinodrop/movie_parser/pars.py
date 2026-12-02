import sys

if hasattr(sys.stdout, 'reconfigure'):
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

try:
    import distutils.version
except ImportError:
    try:
        import setuptools._distutils.version
        sys.modules['distutils.version'] = setuptools._distutils.version
        sys.modules['distutils'] = setuptools._distutils
    except Exception:
        pass

import urllib.parse
import urllib.request
import time
import re
import json
import os
from datetime import datetime, timezone

from pathlib import Path

if not __package__:
    # Direct launches from another folder also need sibling project modules.
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

if __package__:
    from .database import sync_movies
else:
    from database import sync_movies

try:
    from .awards import parse_awards_text
    from .cast import parse_cast_html
except ImportError:
    from awards import parse_awards_text
    from cast import parse_cast_html

try:
    from .render import (DEFAULT_OUTPUT_DIR, DEFAULT_TEMPLATE, PROJECT_DIR,
                         build_pages, load_movies, render_single_movie_html,
                         generate_index_html, generate_catalog_cards_html,
                         generate_stills_html, generate_actors_html, generate_awards_html)
except ImportError:
    from render import (DEFAULT_OUTPUT_DIR, DEFAULT_TEMPLATE, PROJECT_DIR,
                        build_pages, load_movies, render_single_movie_html,
                        generate_index_html, generate_catalog_cards_html,
                        generate_stills_html, generate_actors_html, generate_awards_html)

# Selenium and yt-dlp are loaded only when a browser/download is needed.
By = None


# === ФУНКЦИЯ ПОИСКА ФОТО АКТЕРА (100% ТОЧНАЯ) ===
def get_actor_image_url(actor_name, kp_id=""):
    # 1. Если есть ID Кинопоиска, берем официальную фотку напрямую с их CDN
    if kp_id:
        return f"https://st.kp.yandex.net/images/actor_iphone/iphone360_{kp_id}.jpg"
        
    # 2. Если ID вдруг нет, фолбэк на Википедию
    try:
        url = f"https://ru.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch={urllib.parse.quote(actor_name)}&gsrlimit=1&prop=pageimages&format=json&pithumbsize=300"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=3) as response:
            data = json.loads(response.read().decode())
            pages = data.get('query', {}).get('pages', {})
            for page_id, page_info in pages.items():
                if 'thumbnail' in page_info:
                    return page_info['thumbnail']['source']
    except Exception:
        pass
    
    # Дефолтная аватарка
    return "https://avatars.mds.yandex.net/get-kinopoisk-image/1777765/d645e7f1-bc93-4a0b-93aa-7e3f8469ad5f/120x120"

# --- ПОИСК В ВК ВИДЕО ---
def find_vk_video(driver, title, year):
    try:
        clean_title = re.sub(r'[^\w\s]', '', title).lower().strip()
        query = urllib.parse.quote(f"{title} {year}")
        driver.get(f"https://vk.com/video?q={query}")
        time.sleep(3.5)
        
        videos = driver.find_elements(By.XPATH, '//div[contains(@class, "video_item")] | //a[contains(@href, "/video-")]')
        for v in videos:
            try:
                text = v.text.lower()
                href = v.get_attribute('href')
                if href and ('/video-' in href or 'z=video' in href):
                    if clean_title in text and "трейлер" not in text and "обзор" not in text:
                        if 'z=video' in href:
                            match = re.search(r'z=(video-?\d+_\d+)', href)
                            if match: return f"https://vk.com/{match.group(1)}"
                        if 'section=' not in href: return href
            except Exception:
                continue
    except Exception:
        pass
    return f"https://vk.com/video?q={urllib.parse.quote(title + ' ' + str(year))}"


# --- ПОИСК ТРЕЙЛЕРА В ВК ВИДЕО (БЕЗ СКАЧИВАНИЯ ФАЙЛОВ) ---
def find_vk_trailer(driver, title, year):
    try:
        clean_title = re.sub(r'[^\w\s]', '', title).lower().strip()
        query = urllib.parse.quote(f"{clean_title} русский трейлер")
        driver.get(f"https://vk.com/video?q={query}")
        time.sleep(3.5)
        
        links = driver.find_elements(By.TAG_NAME, 'a')
        for a in links:
            href = a.get_attribute('href') or ''
            m = re.search(r'video(-?\d+)_(\d+)', href)
            if m:
                oid, vid = m.group(1), m.group(2)
                return f"https://vk.com/video_ext.php?oid={oid}&id={vid}&hd=3"
    except Exception:
        pass
    return f"https://vk.com/video?q={urllib.parse.quote(title + ' трейлер')}"


def download_trailer_480p(vk_video_url, output_path):
    """Скачивает трейлер в компактном формате 480p MP4 (без необходимости ffmpeg)"""
    try:
        import yt_dlp
        clean_url = vk_video_url
        if "video_ext.php" in clean_url:
            parsed = urllib.parse.urlparse(clean_url)
            qs = urllib.parse.parse_qs(parsed.query)
            oid = qs.get("oid", [""])[0]
            vid = qs.get("id", [""])[0]
            if oid and vid:
                clean_url = f"https://vkvideo.ru/video{oid}_{vid}"

        ydl_opts = {
            'format': 'best[height<=480][acodec!=none][vcodec!=none]/url480/best[acodec!=none][vcodec!=none]',
            'outtmpl': output_path,
            'quiet': True,
            'no_warnings': True,
            'noplaylist': True,
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([clean_url])
        if os.path.exists(output_path) and os.path.getsize(output_path) > 100000:
            return True
    except Exception as e:
        print(f"⚠️ Ошибка скачивания трейлера 480p: {e}")
    return False


# --- ПОИСК НА РУТУБЕ ---
def find_rutube_video(driver, title, year):
    try:
        query = urllib.parse.quote(f"{title} {year} фильм")
        driver.get(f"https://rutube.ru/search/?query={query}")
        time.sleep(3)
        links = driver.find_elements(By.TAG_NAME, 'a')
        for link in links:
            text = link.text
            if re.search(r'\d+:\d{2}:\d{2}', text):
                href = link.get_attribute('href')
                if href and 'rutube.ru/video/' in href:
                    return href
    except Exception:
        pass
    return f"https://rutube.ru/search/?query={urllib.parse.quote(title + ' ' + str(year))}"

def make_highres_url(u):
    if not u:
        return u
    return re.sub(r'/(?:[0-9]+x[0-9]*|x[0-9]+)$', '/orig', u)


def clean_movie_title(raw_title):
    if not raw_title:
        return ""
    # Удаляем дублирующийся год в конце, например "Интерстеллар (2014)" -> "Интерстеллар"
    return re.sub(r'\s*\(\d{4}\)\s*$', '', raw_title).strip()


def get_installed_chrome_version():
    """Автоматически определяет мажорную версию установленного Chrome на Windows"""
    try:
        import winreg
        for root in [winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE]:
            for subkey in [r"Software\Google\Chrome\BLBeacon", r"Software\WOW6432Node\Google\Chrome\BLBeacon"]:
                try:
                    key = winreg.OpenKey(root, subkey)
                    v, _ = winreg.QueryValueEx(key, "version")
                    return int(v.split('.')[0])
                except Exception:
                    pass
    except Exception:
        pass
    try:
        import subprocess
        out = subprocess.check_output('powershell -Command "(Get-Item \'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe\').VersionInfo.ProductVersion"', shell=True, text=True)
        return int(out.strip().split('.')[0])
    except Exception:
        pass
    return None



CATEGORIES = {
    "top250": {"name": "ТОП-250 Кинопоиска", "url": "https://www.kinopoisk.ru/lists/movies/top250/?page={page}"},
    "top_1000": {"name": "Популярные (ТОП-1000)", "url": "https://www.kinopoisk.ru/lists/movies/top_1000/?page={page}"},
    "sci-fi": {"name": "Фантастика", "url": "https://www.kinopoisk.ru/lists/movies/genre--sci-fi/?page={page}"},
    "action": {"name": "Боевики", "url": "https://www.kinopoisk.ru/lists/movies/genre--action/?page={page}"},
    "comedy": {"name": "Комедии", "url": "https://www.kinopoisk.ru/lists/movies/genre--comedy/?page={page}"},
    "drama": {"name": "Драмы", "url": "https://www.kinopoisk.ru/lists/movies/genre--drama/?page={page}"},
    "thriller": {"name": "Триллеры", "url": "https://www.kinopoisk.ru/lists/movies/genre--thriller/?page={page}"},
    "animation": {"name": "Мультфильмы", "url": "https://www.kinopoisk.ru/lists/movies/genre--animation/?page={page}"},
    "adventure": {"name": "Приключения", "url": "https://www.kinopoisk.ru/lists/movies/genre--adventure/?page={page}"},
    "horror": {"name": "Ужасы", "url": "https://www.kinopoisk.ru/lists/movies/genre--horror/?page={page}"},
    "ussr-movies": {"name": "Советское кино", "url": "https://www.kinopoisk.ru/lists/movies/ussr-movies/?page={page}"},
    "series-top250": {"name": "Сериалы (ТОП-250)", "url": "https://www.kinopoisk.ru/lists/movies/series-top250/?page={page}"},
}


def extract_movie_urls(input_data):
    """
    Извлекает каноничные ссылки на фильмы Кинопоиска из строки или списка.
    Поддерживает прямые ссылки (/film/123, /series/123) или просто ID фильмов через запятую/пробел.
    """
    if isinstance(input_data, list):
        text = " ".join(str(x) for x in input_data)
    else:
        text = str(input_data or "")

    ids = []
    link_matches = re.findall(r'kinopoisk\.ru/(?:film|series)/(\d+)', text)
    if link_matches:
        ids.extend(link_matches)

    clean_text = re.sub(r'kinopoisk\.ru/(?:film|series)/\d+', '', text)
    num_matches = re.findall(r'\b\d{3,10}\b', clean_text)
    if num_matches:
        ids.extend(num_matches)

    unique_ids = list(dict.fromkeys(ids))
    return [f"https://www.kinopoisk.ru/film/{movie_id}/" for movie_id in unique_ids]


def resolve_category_source(category_key="top250", start_page=None):
    """Keep list filters intact and replace, rather than append, the page query."""
    source = str(category_key or "top250").strip()
    cat_info = CATEGORIES.get(source)
    if not cat_info:
        cat_info = next((value for value in CATEGORIES.values() if value["name"].lower() == source.lower()), None)
    if cat_info:
        name, address = cat_info["name"], cat_info["url"]
    else:
        parsed = urllib.parse.urlsplit(source.replace("{page}", "1"))
        if parsed.scheme not in {"http", "https"} or parsed.hostname not in {"kinopoisk.ru", "www.kinopoisk.ru"} or not parsed.path.startswith("/lists/"):
            raise ValueError("Укажите категорию или ссылку на список Кинопоиска, например https://www.kinopoisk.ru/lists/movies/top250/")
        name, address = "Список по ссылке", source
    parsed = urllib.parse.urlsplit(address.replace("{page}", "1"))
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query_page = next((value for key, value in query if key == "page"), "1")
    try:
        page = int(start_page if start_page is not None else query_page)
    except (TypeError, ValueError):
        raise ValueError("Номер начальной страницы должен быть целым числом больше 0.") from None
    if page < 1:
        raise ValueError("Номер начальной страницы должен быть больше 0.")
    query = [(key, value) for key, value in query if key != "page"]
    address = urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(query), ""))
    return name, address, page


def category_page_url(address, page):
    parsed = urllib.parse.urlsplit(address)
    query = [(key, value) for key, value in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True) if key != "page"]
    query.append(("page", str(page)))
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(query), ""))


def check_kinopoisk_verification(driver):
    address = urllib.parse.urlsplit(getattr(driver, "current_url", ""))
    title = str(getattr(driver, "title", "")).casefold()
    if (address.hostname == "sso.passport.yandex.ru"
            or "captcha" in address.path.casefold()
            or any(text in title for text in ("я не робот", "проверка браузера", "доступ ограничен"))):
        raise RuntimeError("Кинопоиск запросил подтверждение доступа. Откройте исходную страницу в браузере. Сохранённый фильм можно собрать из JSON с выключенным обновлением.")


def collect_category_movie_urls(driver, category_key="top250", count=3, log_fn=print, start_page=None):
    """
    Собирает список URL фильмов из выбранной категории Кинопоиска.
    """
    if count < 1:
        raise ValueError("Количество фильмов должно быть больше 0.")
    cat_name, address, page = resolve_category_source(category_key, start_page)

    log_fn(f"🔍 Сбор списка фильмов из категории «{cat_name}» (нужно: {count})...")
    movie_links = []
    visited = 0
    max_pages = max(3, count)
    while len(movie_links) < count and visited < max_pages:
        url = category_page_url(address, page)
        log_fn(f"   📄 Загружаем страницу списка #{page}: {url}")
        driver.get(url)
        time.sleep(3.5)
        check_kinopoisk_verification(driver)
        links = driver.find_elements("xpath", '//a[contains(@href, "/film/") or contains(@href, "/series/")]')
        previous_count = len(movie_links)
        for link in links:
            href = link.get_attribute('href')
            if href:
                match = re.search(r'/(?:film|series)/(\d+)', href)
                if match:
                    movie_id = match.group(1)
                    full_link = f"https://www.kinopoisk.ru/film/{movie_id}/"
                    if full_link not in movie_links:
                        movie_links.append(full_link)
                        if len(movie_links) >= count:
                            break
        page += 1
        visited += 1
        if len(movie_links) == previous_count:
            log_fn("⚠️ Новых фильмов на странице нет. Сбор списка завершён.")
            break

    log_fn(f"🎯 Найдено {len(movie_links)} фильмов в категории.")
    return movie_links[:count]


def open_desktop_browser(log):
    try:
        import undetected_chromedriver as uc
    except ImportError as error:
        raise RuntimeError("Для парсинга установите зависимости: python -m pip install -r movie_parser/requirements.txt") from error
    log("⏳ Запускаю браузер Chrome (undetected)...")
    import tempfile
    profile_dir = os.path.join(tempfile.gettempdir(), "uc_movie_profile")

    options = uc.ChromeOptions()
    options.add_argument("--disable-blink-features=AutomationControlled")
    options.add_argument(f"--user-data-dir={profile_dir}")
    options.add_argument("--no-first-run")
    options.add_argument("--no-service-autorun")
    options.add_argument("--password-store=basic")

    chrome_ver = get_installed_chrome_version()
    try:
        if chrome_ver:
            log(f"ℹ️ Обнаружен Chrome v{chrome_ver}")
            driver = uc.Chrome(options=options, version_main=chrome_ver)
        else:
            driver = uc.Chrome(options=options)
    except Exception as e:
        log(f"⚠️ Первая попытка запуска: {e}. Повторный запуск...")
        try:
            driver = uc.Chrome(options=options)
        except Exception:
            driver = uc.Chrome(version_main=chrome_ver) if chrome_ver else uc.Chrome()
    return driver


def scrape_movies(urls=None, category=None, count=3, force_reparse=False, log_callback=None, output_dir=None, template_path=None, start_page=None, standard_browser=False):
    """
    Главная функция парсинга: поддерживает парсинг по списку URL/ID или по категории.
    Принимает необязательный log_callback(msg) для вывода логов в реальном времени в GUI/Web.
    """
    def log(msg):
        print(msg)
        if log_callback:
            try:
                log_callback(str(msg))
            except Exception:
                pass

    if count < 0 or (not urls and count == 0):
        raise ValueError("Количество фильмов должно быть больше 0.")
    if urls and not extract_movie_urls(urls):
        raise ValueError("Укажите ID фильма или ссылку Кинопоиска.")
    if not urls:
        resolve_category_source(category or "top250", start_page)
    template_path = Path(template_path or DEFAULT_TEMPLATE).resolve()
    template_html = template_path.read_text(encoding="utf-8-sig")
    output_dir = str(Path(output_dir or DEFAULT_OUTPUT_DIR).resolve())
    os.makedirs(output_dir, exist_ok=True)
    trailers_dir = os.path.join(output_dir, "trailers")
    os.makedirs(trailers_dir, exist_ok=True)

    # Saved films can be rebuilt without Chrome or third-party packages.
    if urls and not force_reparse:
        cached_links = extract_movie_urls(urls)
        if count:
            cached_links = cached_links[:count]
        saved = {str(movie["id"]): movie for movie in load_movies(output_dir)}
        if cached_links and all(link.split("/")[-2] in saved and saved[link.split("/")[-2]].get("title") not in (None, "", "Не найдено") for link in cached_links):
            log("⚡ Все указанные фильмы найдены в JSON. Обновляем страницы без браузера.")
            requested = [saved[link.split("/")[-2]] for link in cached_links]
            return build_pages(list(saved.values()), template_html, output_dir, render_movies=requested)

    global By
    try:
        from selenium.webdriver.common.by import By
    except ImportError as error:
        raise RuntimeError("Для парсинга установите зависимости: python -m pip install -r movie_parser/requirements.txt") from error

    if standard_browser:
        from movie_parser.category_preview import open_standard_browser
        driver = open_standard_browser()
    elif os.environ.get('KINODROP_HOST_CHROMIUM') == '1':
        from movie_parser.hosting import open_published_browser
        log("⏳ Запускаю Chromium на сервере…")
        driver = open_published_browser()
    else:
        driver = open_desktop_browser(log)

    parsed_movies_data = []

    try:
        movie_links = []
        if urls:
            movie_links = extract_movie_urls(urls)
            if count and len(movie_links) > count:
                movie_links = movie_links[:count]
            log(f"🎯 Спарсить по прямым ссылкам/ID: {len(movie_links)} шт.")
        elif category:
            movie_links = collect_category_movie_urls(driver, category, count=count, log_fn=log, start_page=start_page)
        else:
            movie_links = collect_category_movie_urls(driver, "top250", count=count, log_fn=log, start_page=start_page)

        if not movie_links:
            log("⚠️ Не найдено ни одной ссылки на фильмы для парсинга.")
            return []

        for index, url in enumerate(movie_links, 1):
            movie_id = url.split('/')[-2]
            json_filename = os.path.join(output_dir, f"film_{movie_id}.json")

            # Проверяем наличие пользовательских кастомизаций в существующем JSON
            existing_custom_star = ""
            existing_custom_star_light = ""
            existing_custom_star_dark = ""
            existing_custom_star_cinematic = ""
            existing_bg_video = ""
            old_data = {}
            if os.path.exists(json_filename):
                try:
                    with open(json_filename, "r", encoding="utf-8") as jf:
                        cached_data = json.load(jf)
                        old_data = cached_data if isinstance(cached_data, dict) else {}
                        existing_custom_star = old_data.get("customStarImg") or old_data.get("custom_star", "")
                        existing_custom_star_light = old_data.get("custom_star_light") or old_data.get("customStarLight", "")
                        existing_custom_star_dark = old_data.get("custom_star_dark") or old_data.get("customStarDark", "")
                        existing_custom_star_cinematic = old_data.get("custom_star_cinematic") or old_data.get("customStarCinematic", "")
                        existing_bg_video = old_data.get("bg_video", "") or old_data.get("day_video", "")
                except Exception:
                    pass


            # ⚡ ПРОВЕРКА НА УЖЕ СПАРСЕННЫЙ ФИЛЬМ:
            # Если фильм уже есть в кэше, пропускаем повторный скрапинг Kinopoisk/VK/Rutube
            # и берем готовые данные, чтобы обновить только сам дизайн HTML!
            if not force_reparse and old_data.get("title") and old_data["title"] != "Не найдено":
                print(f"\n⚡ [{index}/{len(movie_links)}] Фильм «{old_data['title']}» (ID: {movie_id}) уже есть в базе!")
                print("🎨 Данные загружены из кэша. Обновляется только HTML-дизайн.")
                parsed_movies_data.append(old_data)
                continue

            print(f"\n🎬 [{index}/{len(movie_links)}] Парсим фильм: {url}")
            driver.get(url)
            time.sleep(3)
            check_kinopoisk_verification(driver)

            try:
                raw_title = driver.find_element(By.XPATH, '//h1').get_attribute("textContent").strip()
                title = clean_movie_title(raw_title)
            except Exception:
                title = "Не найдено"

            if not title or title == "Не найдено":
                log(f"❌ Не удалось получить название фильма {movie_id}. Проверьте страницу Кинопоиска в Chrome и повторите запуск.")
                continue

            def get_fact(label):
                try:
                    xpath = f'//div[contains(text(), "{label}")]/following-sibling::div'
                    el = driver.find_element(By.XPATH, xpath)
                    return el.get_attribute("textContent").strip()
                except Exception:
                    return "Не указано"

            original_title = ""
            try:
                original_title = driver.find_element(By.XPATH, '//*[@data-tid="original-title"] | //span[contains(@class, "originalTitle")]').get_attribute("textContent").strip()
            except Exception:
                pass
            director_id = ""
            try:
                movie_studios=driver.execute_script("return [...document.querySelectorAll('a[href*=\"/company/\"]')].filter(a=>a.textContent.trim()).map(a=>({name:a.textContent.trim(),url:a.href}));")
            except Exception:
                movie_studios=[]
            try:
                director_link = driver.find_element(By.XPATH, '//div[contains(text(), "Режиссер") or contains(text(), "Режиссёр")]/following-sibling::div//a[contains(@href, "/name/")]')
                director_match = re.search(r'/name/(\d+)', director_link.get_attribute("href") or "")
                director_id = director_match.group(1) if director_match else ""
            except Exception:
                pass

            movie_info = {
                "year": get_fact("Год производства"),
                "country": get_fact("Страна"),
                "director": get_fact("Режиссер"),
                "budget": get_fact("Бюджет"),
                "age": get_fact("Возраст"),
                "duration": get_fact("Время"),
                "slogan": get_fact("Слоган")
            }

            if movie_info["budget"] != "Не указано":
                b_amounts = re.findall(r'\$[\d\s]+', movie_info["budget"])
                if b_amounts: movie_info["budget"] = b_amounts[0].strip()

            box_world = get_fact("Сборы в мире")
            if box_world != "Не указано":
                amounts = re.findall(r'\$[\d\s]+', box_world)
                movie_info["boxoffice"] = amounts[-1].strip() if amounts else box_world
            else:
                box_usa = get_fact("Сборы в США")
                amounts = re.findall(r'\$[\d\s]+', box_usa)
                movie_info["boxoffice"] = amounts[-1].strip() if amounts else box_usa

            if movie_info["slogan"] != "Не указано" and movie_info["slogan"] != "-":
                movie_info["slogan"] = movie_info["slogan"].strip('«»"\'')

            movie_info["genre"] = "Не указано"
            try:
                genre_div = driver.find_element(By.XPATH, '//div[contains(text(), "Жанр")]/following-sibling::div')
                genre_links = genre_div.find_elements(By.TAG_NAME, 'a')
                clean_genres = [g.get_attribute("textContent").strip() for g in genre_links if g.get_attribute("textContent").strip() and g.get_attribute("textContent").lower() not in ['слова']]
                if clean_genres: movie_info["genre"] = ", ".join(clean_genres[:3])
            except Exception:
                pass

            description = "Описание не найдено"
            try:
                meta_desc = driver.find_element(By.XPATH, '//meta[@property="og:description"]')
                desc_text = meta_desc.get_attribute("content").strip()
                if "Подробная информация" in desc_text:
                    desc_text = desc_text.split("Подробная информация")[0].strip()
                description = re.sub(r'^[^\wА-Яа-яA-Za-z]+', '', desc_text)
            except Exception:
                pass

            try:
                rating_raw = driver.find_element(By.XPATH, '//*[contains(@class, "film-rating-value")]').get_attribute("textContent").strip()
                rating_match = re.search(r'\d[.,]\d', rating_raw)
                rating = rating_match.group(0) if rating_match else rating_raw
            except Exception:
                rating = ""

            # === СБОР ПОСТЕРОВ СО СТРАНИЦЫ ПОСТЕРОВ КИНОПОИСКА ===
            posters_urls = []
            print(f"🖼️ Собираем постеры со страницы постеров Кинопоиска...")
            try:
                driver.get(f"https://www.kinopoisk.ru/film/{movie_id}/posters/")
                time.sleep(2.5)
                # Прокручиваем страницу для подгрузки lazy-load изображений
                driver.execute_script("window.scrollTo(0, 1200);")
                time.sleep(1)
                driver.execute_script("window.scrollTo(0, 0);")

                # Ищем ТОЛЬКО ссылки на фотографии этого фильма (/picture/), исключая боковые рекомендации и рекламу
                picture_links = driver.find_elements(By.XPATH, '//a[contains(@href, "/picture/")]')
                for a in picture_links:
                    imgs = a.find_elements(By.XPATH, './/img')
                    for img in imgs:
                        u = img.get_attribute('src') or img.get_attribute('data-src') or img.get_attribute('srcset') or ''
                        if u and "kinopoisk-image" in u and not u.startswith("data:"):
                            u = u.split(',')[0].split(' ')[0]
                            full_u = u if u.startswith('http') else 'https:' + u
                            highres_p = make_highres_url(full_u)
                            if highres_p not in posters_urls:
                                posters_urls.append(highres_p)
                                if len(posters_urls) >= 15:
                                    break
                    if len(posters_urls) >= 15:
                        break
            except Exception:
                pass

            # Если на странице постеров не нашлось, берем с главной страницы фильма
            poster_url = posters_urls[0] if posters_urls else ""
            if not poster_url:
                try:
                    driver.get(url)
                    time.sleep(1.5)
                    elements = driver.find_elements(By.XPATH, '//*[@src[contains(., "kinopoisk-image")] or @srcset[contains(., "kinopoisk-image")]]')
                    for el in elements:
                        u = el.get_attribute('src') or el.get_attribute('data-src') or el.get_attribute('srcset') or ''
                        if u and not u.startswith("data:"):
                            u = u.split(',')[0].split(' ')[0]
                            if "kinopoisk-image" in u:
                                full_u = u if u.startswith('http') else 'https:' + u
                                poster_url = make_highres_url(full_u)
                                if poster_url not in posters_urls:
                                    posters_urls.append(poster_url)
                                break
                except Exception:
                    pass

            if not poster_url:
                poster_url = "https://avatars.mds.yandex.net/get-kinopoisk-image/1777765/d645e7f1-bc93-4a0b-93aa-7e3f8469ad5f/orig"
                if poster_url not in posters_urls:
                    posters_urls.append(poster_url)

            # === 1. КАДРЫ ДЛЯ ГАЛЕРЕИ ===
            gallery_urls = []
            print(f"📸 Собираем кадры фильма в высоком разрешении...")
            try:
                driver.get(f"https://www.kinopoisk.ru/film/{movie_id}/stills/")
                time.sleep(2.5)
                driver.execute_script("window.scrollTo(0, 1200);")
                time.sleep(1)
                driver.execute_script("window.scrollTo(0, 0);")

                stills_links = driver.find_elements(By.XPATH, '//a[contains(@href, "/picture/")]')
                for a in stills_links:
                    imgs = a.find_elements(By.XPATH, './/img')
                    for el in imgs:
                        u = el.get_attribute('src') or el.get_attribute('data-src') or el.get_attribute('srcset') or ''
                        if u and "kinopoisk-image" in u and not u.startswith("data:"):
                            u = u.split(',')[0].split(' ')[0]
                            full_u = u if u.startswith('http') else 'https:' + u
                            highres_u = make_highres_url(full_u)
                            if highres_u not in gallery_urls:
                                gallery_urls.append(highres_u)
                                if len(gallery_urls) >= 15:
                                    break
                    if len(gallery_urls) >= 15:
                        break
            except Exception:
                pass

            # === 2. АКТЕРЫ И КОМАНДА ===
            print(f"🎭 Собираем команду актеров...")
            main_actors = [] # (имя, kp_id)
            try:
                driver.get(url)
                time.sleep(1.5)
                main_actors = parse_cast_html(driver.page_source)
            except Exception:
                pass

            if not main_actors:
                try:
                    driver.get(f"https://www.kinopoisk.ru/film/{movie_id}/cast/")
                    time.sleep(2)
                    main_actors = parse_cast_html(driver.page_source)
                except Exception:
                    pass

            # === 3. НАГРАДЫ ===
            print(f"🏆 Сканируем награды...")
            found_awards = []
            try:
                driver.get(f"https://www.kinopoisk.ru/film/{movie_id}/awards/")
                time.sleep(2)
                page_text = driver.find_element(By.TAG_NAME, 'body').text

                found_awards = parse_awards_text(page_text, (title, original_title))
            except Exception:
                pass

            # === 4. ПЛЕЕРЫ И ССЫЛКИ ===
            print(f"🔎 Ищем ссылки на просмотр...")
            # Viewing resources are curated in the editor; keep legacy links
            # without adding search results during a metadata refresh.
            watch_vk = old_data.get('watch_vk','')
            watch_rutube = old_data.get('watch_rutube','')
            watch_kp = old_data.get('watch_kp','')

            # === 5. ТРЕЙЛЕР (СКАЧИВАНИЕ В КОМПАКТНОМ 480P) ===
            trailer_filename = f"film_{movie_id}.mp4"
            trailer_filepath = os.path.join(trailers_dir, trailer_filename)
            trailer_url_for_html = f"trailers/{trailer_filename}"

            if not os.path.exists(trailer_filepath) or os.path.getsize(trailer_filepath) < 100000:
                print(f"🎬 Ищем трейлер в ВК Видео...")
                raw_vk_trailer = find_vk_trailer(driver, title, movie_info["year"])
                print(f"⬇️ Скачиваем трейлер в 480p ({trailer_filename})...")
                ok = download_trailer_480p(raw_vk_trailer, trailer_filepath)
                if not ok:
                    trailer_url_for_html = raw_vk_trailer
            else:
                print(f"🎬 Трейлер 480p уже скачан: {trailer_filepath}")

            if not existing_bg_video:
                if (PROJECT_DIR / f"assets/bg_{movie_id}.mp4").exists() or Path(output_dir, f"assets/bg_{movie_id}.mp4").exists():
                    existing_bg_video = f"assets/bg_{movie_id}.mp4"

            # Формируем объект фильма со всеми данными
            movie_obj = {
                "id": movie_id,
                "title": title,
                "original_title": original_title,
                "director_id": director_id,
                "studios": movie_studios,
                "year": movie_info["year"],
                "slogan": movie_info["slogan"],
                "description": description,
                "poster": poster_url,
                "posters": posters_urls if posters_urls else [poster_url],
                "duration": movie_info["duration"],
                "genre": movie_info["genre"],
                "age": movie_info["age"],
                "country": movie_info["country"],
                "director": movie_info["director"],
                "budget": movie_info["budget"],
                "boxoffice": movie_info["boxoffice"],
                "ratingKP": rating,
                "ratingSite": rating,
                "trailer": trailer_url_for_html,
                "bg_video": existing_bg_video,
                "watch_kp": watch_kp,
                "watch_rutube": watch_rutube,
                "watch_vk": watch_vk,
                "custom_star": existing_custom_star,
                "customStarImg": existing_custom_star,
                "custom_star_light": existing_custom_star_light,
                "customStarLight": existing_custom_star_light,
                "custom_star_dark": existing_custom_star_dark,
                "customStarDark": existing_custom_star_dark,
                "custom_star_cinematic": existing_custom_star_cinematic,
                "customStarCinematic": existing_custom_star_cinematic,
                "gallery": gallery_urls,
                "actors": main_actors,
                "actors_source": "original-cast",
                "awards": found_awards
            }
            from movie_parser.detail_sections import watch_links
            movie_obj['watch_links']=watch_links(old_data)
            # Keep manually supplied metadata when fetching the film again.
            try:
                from movie_parser.company_credits import fetch_companies,fetch_studio_titles
                log('🔍 IMDb: киностудии фильма')
                movie_obj.update(fetch_companies(driver,{**movie_obj,'imdb_id':old_data.get('imdb_id')}))
                if movie_obj.get('studios'):
                    related=fetch_studio_titles(driver,movie_obj)
                    if related:movie_obj['studio_related']=related
            except Exception as error:
                log('⚠️ Не удалось дополнить студии: '+str(error))
            if not movie_obj.get('studios') and old_data.get('studios'):
                movie_obj['studios']=old_data['studios']
                movie_obj['studios_source']=old_data.get('studios_source','')
            if not movie_obj.get('studio_related') and old_data.get('studio_related'):
                movie_obj['studio_related']=old_data['studio_related']
            for key in ("topics", "sample_reviews", "ratingSite"):
                if key in old_data:
                    movie_obj[key] = old_data[key]
            if not main_actors and old_data.get('actors_source') == 'original-cast':
                movie_obj['actors'] = old_data.get('actors', [])
                log('⚠️ Актёрский блок не найден: сохранён ранее проверенный состав фильма.')
            if not movie_obj["original_title"]:
                movie_obj["original_title"] = old_data.get("original_title", "")
            now = datetime.now(timezone.utc).isoformat()
            previous_time = datetime.fromtimestamp(os.path.getmtime(json_filename), timezone.utc).isoformat() if os.path.exists(json_filename) else now
            movie_obj["parsed_at"] = old_data.get("parsed_at") or previous_time
            movie_obj["updated_at"] = now
            from movie_parser.catalog_media import cache_title_images
            cache_title_images(movie_obj, Path(output_dir), 'actors')
            parsed_movies_data.append(movie_obj)

            # Сохраняем индивидуальный JSON
            temporary_json = Path(json_filename).with_suffix('.json.tmp')
            temporary_json.write_text(json.dumps(movie_obj, ensure_ascii=False, indent=4), encoding='utf-8')
            temporary_json.replace(json_filename)
            # Publish its page, database record and site catalog before the next
            # scrape, including when the user stops a long parsing job.
            build_pages(load_movies(output_dir), template_html, output_dir, render_movies=[movie_obj])

            print(f"✅ Фильм успешно спарсен: {title}")
            time.sleep(2)

    except Exception as e:
        print("❌ Ошибка в процессе скрапинга:", e)
    finally:
        try:
            driver.__del__ = lambda: None
            driver.quit()
        except (Exception, OSError):
            pass

    # === 6. СБОРКА И ГЕНЕРАЦИЯ HTML И ОБЩЕГО JSON ===
    if not parsed_movies_data:
        print("⚠️ Не удалось собрать фильмы.")
        return

    print("\n📦 Генерируем HTML-страницы и общий JSON...")

    # Shared styles/scripts remain in the project root; generated URLs are relative.
    merged = {str(movie["id"]): movie for movie in load_movies(output_dir)}
    for movie in parsed_movies_data:
        merged[str(movie["id"])] = movie
    final_movies_list = build_pages(list(merged.values()), template_html, output_dir, render_movies=parsed_movies_data)
    log(f"\n🎉 Готово! JSON, каталог и страницы фильмов сохранены в: {output_dir}")
    return final_movies_list


def parse_top_250(movies_to_parse=3, force_reparse=False):
    """Обертка для обратной совместимости: парсит указанное количество фильмов из ТОП-250"""
    return scrape_movies(category="top250", count=movies_to_parse, force_reparse=force_reparse)


def refresh_all_designs(output_dir=None, template_path=None):
    """Regenerate film pages and the catalog from JSON, without a browser."""
    output_dir = Path(output_dir or DEFAULT_OUTPUT_DIR).resolve()
    template_path = Path(template_path or DEFAULT_TEMPLATE).resolve()
    template_html = template_path.read_text(encoding="utf-8-sig")
    movies = load_movies(output_dir)
    if not movies:
        print(f"⚠️ В папке {output_dir} нет JSON фильмов для обновления.")
        return []
    build_pages(movies, template_html, output_dir)
    print(f"✨ Обновлено {len(movies)} страниц. Каталог: {output_dir / 'index.html'}")
    return movies


if __name__ == "__main__":
    import sys
    import argparse

    parser = argparse.ArgumentParser(description="KinoDrop: парсинг фильмов и генерация страниц")
    parser.add_argument("--url", "-u", type=str, help="Ссылка или ID фильма (или несколько через запятую)")
    parser.add_argument("--urls-stdin", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--category", "-c", type=str, default="top250", help="Категория (top250, top_1000, sci-fi, comedy и др.)")
    parser.add_argument("--count", "-n", type=int, default=1, help="Количество фильмов для парсинга")
    parser.add_argument("--start-page", type=int, default=None, help="С какой страницы списка начать; по умолчанию из ссылки или с первой")
    parser.add_argument("--force", "-f", action="store_true", help="Принудительный перепарсинг (игнорировать кэш)")
    parser.add_argument("--refresh", "-d", "--update-design", action="store_true", help="Только обновить дизайн HTML из базы/JSON без браузера")

    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="Папка для JSON, HTML и трейлеров")
    parser.add_argument("--template", type=Path, default=DEFAULT_TEMPLATE, help="HTML-шаблон страницы фильма")
    parser.add_argument("--design-only", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()

    if args.refresh or args.design_only:
        refresh_all_designs(args.output_dir, args.template)
    elif args.url or args.urls_stdin:
        urls = sys.stdin.read().strip() if args.urls_stdin else args.url
        if not urls:
            parser.error('Укажите ссылки на фильмы.')
        result = scrape_movies(urls=urls, count=args.count, force_reparse=args.force, output_dir=args.output_dir,
                               template_path=args.template, start_page=args.start_page, standard_browser=args.urls_stdin)
        if not result:
            sys.exit(1)
    else:
        result = scrape_movies(category=args.category, count=args.count, force_reparse=args.force, output_dir=args.output_dir, template_path=args.template, start_page=args.start_page)
        if not result:
            sys.exit(1)
