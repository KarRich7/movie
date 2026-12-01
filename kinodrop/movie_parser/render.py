"""Generate KinoDrop film pages from saved JSON; no browser dependencies."""
from pathlib import Path
import html
import json
import os
import re
from datetime import datetime, timezone
from urllib.parse import quote, urlsplit, urljoin

if __package__:
    from .database import MovieDatabase, database_dir_for_output, sync_movies
    from .editorial import apply_overrides, read_settings
    from .media import mp4_duration
else:
    from database import MovieDatabase, database_dir_for_output, sync_movies
    from editorial import apply_overrides, read_settings
    from media import mp4_duration

try:
    from .awards import normalise_awards
except ImportError:
    from awards import normalise_awards


PROJECT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = PROJECT_DIR / "страница с оцениванием фильмов"
DEFAULT_TEMPLATE = DEFAULT_OUTPUT_DIR / "template.html"
PLACEHOLDER = re.compile(r"\{\{([A-Z_]+)\}\}")
EMPTY_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='450'%3E%3Crect width='300' height='450' fill='%2310131a'/%3E%3C/svg%3E"


def text(value):
    return html.escape(str(value if value is not None else ""), quote=True)


def write_atomic(destination, source):
    destination = Path(destination)
    temporary = destination.with_suffix(destination.suffix + '.tmp')
    temporary.write_text(source, encoding='utf-8')
    temporary.replace(destination)


def script_json(value):
    # JSON is embedded in HTML, where even application/json closes at </script>.
    return json.dumps(value, ensure_ascii=False, allow_nan=False).replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def connect_catalog_scripts(source):
    """Keep older generated templates connected to the shared live catalog."""
    match = re.search(r'<script\b[^>]*\bsrc="([^"]*?)kinodrop-shell\.js(?:\?v=\d+)?"[^>]*>\s*</script>', source)
    if not match:
        return source
    if 'kinodrop-catalog.js' not in source:
        source = source[:match.start()] + f'<script src="{match[1]}kinodrop-catalog.js?v=5" defer></script>\n' + source[match.start():]
    source = re.sub(r'kinodrop-catalog\.js(?:\?v=\d+)?', 'kinodrop-catalog.js?v=5', source)
    return re.sub(r'kinodrop-shell\.js(?:\?v=\d+)?', 'kinodrop-shell.js?v=6', source)


def clean_movie_title(value):
    return re.sub(r"\s*\(\d{4}\)\s*$", "", str(value or "")).strip()


def is_catalog_movie(movie):
    title = clean_movie_title(movie.get("title")).casefold()
    return bool(title and title not in {"не найдено", "404. страница не найдена", "страница не найдена"})


def make_highres_url(value):
    return re.sub(r"/(?:[0-9]+x[0-9]*|x[0-9]+)$", "/orig", str(value or ""))


def movie_id(movie):
    value = str(movie.get("id", ""))
    if not re.fullmatch(r"\d+", value):
        raise ValueError(f"Некорректный ID фильма: {value!r}")
    return value


def base_path(output_dir):
    return quote(Path(os.path.relpath(PROJECT_DIR, output_dir)).as_posix(), safe="/.").rstrip("/") + "/"


def media_url(value, output_dir):
    value = str(value or "").replace("\\", "/")
    parsed = urlsplit(value)
    if parsed.scheme and parsed.scheme not in ("http", "https"):
        return ""
    if value.startswith("assets/") and not (Path(output_dir) / value).exists():
        return base_path(output_dir) + value
    if value and not parsed.scheme and not value.startswith(("/", "//")) and not (Path(output_dir) / value).exists():
        saved_media = DEFAULT_OUTPUT_DIR / value
        if saved_media.is_file():
            return quote(Path(os.path.relpath(saved_media, output_dir)).as_posix(), safe="/.")
    return value


def actors(movie):
    result = []
    for item in movie.get("actors") or []:
        if isinstance(item, dict):
            name, person_id = item.get("name", ""), item.get("id", "")
        elif isinstance(item, (list, tuple)) and item:
            name, person_id = item[0], item[1] if len(item) > 1 else ""
        else:
            continue
        person_id = str(person_id or "")
        result.append((str(name), person_id if person_id.isdigit() else ""))
    return result


def film_people(movies, output_dir, shows=()):
    """Embed a filmography fallback for pages before the shared catalog loads."""
    from movie_parser.catalog_media import credit_dict, person_key
    prefix = quote(Path(os.path.relpath(output_dir, PROJECT_DIR)).as_posix(), safe="/.") + "/"
    people = {}
    for kind, items, field in (('film', movies, 'actors'), ('series', shows, 'cast')):
        for item in sorted(items, key=lambda row: str(row.get('year') or ''), reverse=True):
            identifier = str(item['id'])
            work = {'id': identifier, 'title': clean_movie_title(item.get('title')), 'year': str(item.get('year') or ''),
                    'href': prefix + f'{kind}_{identifier}.html'}
            cast = [credit_dict(credit) for credit in item.get(field, [])]
            directors = [credit_dict(entry) for entry in item.get('directors', [])] or ([{'name': item['director'], 'id': item.get('director_id')}]
                                                  if item.get('director') not in ('', None, 'Не указано') else [])
            for bucket, credits in (('films', cast), ('directedFilms', directors)):
                for key, credit in {person_key(credit): credit for credit in credits if credit.get('name')}.items():
                    person = people.setdefault(key, {'name': credit['name'], 'films': [], 'directedFilms': []})
                    if credit.get('image') and not person.get('image'):
                        person['image'] = urljoin(prefix, media_url(credit['image'], output_dir))
                    person[bucket].append(work)
    return people


def person_link(name, person_id, content, class_name):
    if not person_id:
        return f'<div class="{class_name}">{content}</div>'
    destination = (f'href="https://www.kinopoisk.ru/name/{person_id}/" target="_blank" rel="noopener noreferrer"'
                   if person_id.isdigit() else 'href="#film-person-popover"')
    return (f'<a class="{class_name}" data-person="{text(person_id)}" aria-label="{text(name)}" '
            f'aria-haspopup="dialog" aria-expanded="false" aria-controls="film-person-popover" {destination}>{content}</a>')


def actor_art(name, photo, image_class="actor-photo"):
    fallback = text(''.join(word[0] for word in name.split()[:2]).upper())
    image = f'<img class="{image_class}" src="{text(photo)}" alt="" width="360" height="450" loading="lazy">' if photo else ''
    return f'<span class="kd-credit-photo"><span aria-hidden="true">{fallback}</span>{image}</span>'


def generate_actors_html(main_actors, director_name, output_dir=None):
    from movie_parser.catalog_media import PORTRAIT, credit_dict, kp_id, person_key
    cards = []
    for entry in main_actors:
        credit = credit_dict(entry)
        name, person_id = credit.get('name', ''), kp_id(credit)
        if not name or name in [part.strip() for part in str(director_name).split(",")]:
            continue
        photo = media_url(credit.get('image'), output_dir or DEFAULT_OUTPUT_DIR) or (PORTRAIT.format(person_id) if person_id else '')
        content = actor_art(name, photo) + f'<div class="actor-name">{text(name)}</div>'
        cards.append(person_link(name, person_key(credit), content, "actor-card"))
    return "\n".join(cards[:15]) or '<p class="film-history-empty">Информация об актёрах пока отсутствует.</p>'


def generate_stills_html(gallery_urls, title, trailer_url=""):
    cards = []
    if trailer_url:
        handler = text("openLightboxTrailer(" + script_json(trailer_url) + ")")
        is_vk = "video_ext.php" in trailer_url or urlsplit(trailer_url).hostname in {"vk.com", "vkvideo.ru", "www.vkvideo.ru"}
        match = re.search(r"video(-?\d+)_(\d+)", trailer_url)
        embed = f"https://vk.com/video_ext.php?oid={match[1]}&id={match[2]}&hd=2&autoplay=1&mute=1" if is_vk and match else trailer_url
        preview = (f'<iframe src="{text(embed)}" title="Трейлер фильма {text(title)}" class="w-full h-full pointer-events-none" allow="autoplay; fullscreen" loading="lazy"></iframe>' if is_vk else
                   f'<video src="{text(trailer_url)}" autoplay loop muted playsinline class="w-full h-full object-cover pointer-events-none"></video>')
        cards.append(f'<figure class="flex-shrink-0 w-64 md:w-80 aspect-video bg-black rounded-xl overflow-hidden cursor-pointer relative snap-start" onclick="{handler}" title="Смотреть трейлер">{preview}<span class="absolute inset-0 flex items-center justify-center bg-black/30"><svg aria-hidden="true" class="w-10 h-10" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg></span></figure>')
    for index, image in enumerate(gallery_urls):
        cards.append(f'<figure class="flex-shrink-0 w-64 md:w-80 aspect-video bg-zinc-900 rounded-xl overflow-hidden cursor-pointer snap-start" onclick="openStillsGallery({index})" title="Увеличить фото"><img alt="Кадр из фильма {text(title)}" class="w-full h-full object-cover" src="{text(make_highres_url(image))}" loading="lazy"></figure>')
    return "\n".join(cards) or '<p class="film-history-empty">Кадры пока отсутствуют.</p>'


def generate_awards_html(found_awards, prefix="../"):
    awards = normalise_awards(found_awards)
    if not awards:
        return '<p class="film-history-empty">Информация о наградах пока отсутствует.</p>'
    icons = json.loads((PROJECT_DIR / "assets/detail-icons.json").read_text(encoding="utf-8"))
    arrow = re.sub(r'\s+(?:width|height)="[^"]*"', "", icons.get("arrow-up-right", "")).replace('<svg', '<svg aria-hidden="true"', 1)
    cards = []
    for index, award in enumerate(awards):
        key, name = award["key"], award["name"]
        featured = index == 0
        groups = []
        for status, label in [("Победа", "Победы"), ("Номинация", "Номинации"), ("", "Категории")]:
            results = [item for item in award["results"] if item["status"] == status]
            if results:
                entries = "".join(f'<li>{text(item["category"])}</li>' for item in results)
                groups.append(f'<div class="award-category-group{" is-winner" if status == "Победа" else ""}"><h4>{label} <span>({len(results)})</span></h4><ul>{entries}</ul></div>')
        if not groups:
            groups = ['<p class="film-history-empty">Категории пока не указаны.</p>']
        image = award["image"]
        image = prefix + image if image.startswith("assets/") else image if urlsplit(image).scheme in {"http", "https"} else ""
        art = f'<img src="{text(image)}" alt="Статуэтка премии {text(name)}" loading="lazy" width="160" height="280">' if image else f'<span class="film-award-monogram" aria-hidden="true">{text(name[:1])}</span>'
        year = text(award["year"]) + " год" if award["year"] else ""
        cards.append(f'''<article class="film-award-card{' is-featured' if featured else ''}" data-award-card="{key}" aria-labelledby="award-title-{key}">
          <div class="award-card-art award-photo-{award['art']}">{art}</div>
          <div class="award-card-copy"><div class="award-heading"><p class="award-eyebrow">{year}</p><h3 id="award-title-{key}" tabindex="-1">{text(name)}</h3><p class="award-compact-category">{text(award['summary'])}</p></div>
          <div id="award-expanded-{key}" class="award-expanded"{' hidden' if not featured else ''}>{''.join(groups)}{oscar_award_link(award,prefix)}</div></div>
          <span class="award-select-arrow" aria-hidden="true">{arrow}</span>
          <button class="award-select" type="button" data-award-select="{key}" aria-label="Показать награды фильма: {text(name)}" aria-expanded="{'true' if featured else 'false'}" aria-controls="award-expanded-{key}"{' hidden' if featured else ''}></button>
        </article>''')
    return cards[0] + '<div class="award-compact-list" role="group" aria-label="Выбрать другую премию">' + "\n".join(cards[1:]) + '</div>' if len(cards) > 1 else cards[0]


def oscar_award_link(award, prefix):
    if award['id'] == 'oscar':
        return f'<a class="detail-inline-link" href="{prefix}oscars.html">О премии «Оскар» <span aria-hidden="true">↗</span></a>'
    return ''


def topics(movie):
    value = movie.get("topics") or []
    if isinstance(value, str):
        value = [part.strip() for part in value.split(",") if part.strip() and part.strip() != "Не указано"]
    return [(str(item.get("id", "")), str(item.get("label", ""))) if isinstance(item, dict) else ("topic-" + str(item).lower().replace(" ", "_"), str(item)) for item in value]


def related_cards(movie, all_movies):
    mine = {key for key, _ in topics(movie)}
    others = [item for item in all_movies if movie_id(item) != movie_id(movie)]
    others.sort(key=lambda item: (item.get("director") == movie.get("director"), len(mine & {key for key, _ in topics(item)})), reverse=True)
    result = []
    for item in others[:4]:
        title = clean_movie_title(item.get("title"))
        tags = " ".join(key for key, _ in topics(item))
        result.append(f'<a class="film-related-card" data-film-topics="{text(tags)}" href="film_{movie_id(item)}.html" aria-label="{text(title)} ({text(item.get("year", ""))})"><div class="film-related-art"><img src="{text(item.get("poster") or EMPTY_IMAGE)}" alt="Постер фильма {text(title)}" width="300" height="450" loading="lazy"></div><h3>{text(title)}</h3><p>{text(item.get("year", ""))} · {text(item.get("director", ""))}</p></a>')
    return "".join(result) or '<p class="film-history-empty">Другие фильмы появятся после следующего парсинга.</p>'


def generate_catalog_cards_html(movies_list, current_movie_id=""):
    cards = []
    for item in movies_list:
        if not is_catalog_movie(item):
            continue
        film_id = movie_id(item)
        current = ' aria-current="page"' if film_id == str(current_movie_id) else ''
        title = text(clean_movie_title(item.get("title")))
        rating, source = movie_rating(item)
        meta = text(" · ".join(part for part in (str(item.get("year") or ""), f"{source} {rating:g}" if rating is not None else "") if part))
        cards.append(f'<a href="film_{film_id}.html" class="film-related-card"{current}><div class="film-related-art"><img src="{text(item.get("poster") or EMPTY_IMAGE)}" alt="{title}" width="300" height="450" loading="lazy"></div><h3>{title}</h3><p>{meta}</p></a>')
    return "".join(cards)


def render_single_movie_html(movie, all_movies, template_html, output_dir=None):
    from movie_parser.detail_sections import watch_html, recommendations, company_names
    output = Path(output_dir or DEFAULT_OUTPUT_DIR).resolve()
    output.mkdir(parents=True, exist_ok=True)
    film_id = movie_id(movie)
    title = clean_movie_title(movie.get("title"))
    from movie_parser.catalog_media import credit_dict, person_key
    cast = [credit_dict(credit) for credit in movie.get('actors', [])]
    director = str(movie.get("director") or "Не указано")
    director_id = person_key({'name': director, 'id': movie.get('director_id')}) if movie.get('director') else ''
    facts = []
    for label, field in [("Продолжительность", "duration"), ("Жанры", "genre"), ("Возраст", "age"), ("Год производства", "year"), ("Страны", "country"), ("Режиссёр", "director"), ("Бюджет", "budget"), ("Сборы в мире", "boxoffice"), ("Рейтинг Кинопоиска", "ratingKP"), ("Рейтинг IMDb", "ratingIMDb"), ("Рейтинг KinoDrop", "ratingSite")]:
        if (field == "ratingIMDb" or movie.get("source_url")) and not movie.get(field):
            continue
        value = movie.get(field) or "Не указано"
        content = text(value)
        if field.startswith("rating") and value != "Не указано":
            content = text(str(value).replace(".", ",")) + " / 10"
        if field == "ratingKP" and movie.get("rating_label") == "Кинопоиск · топ-250":
            label = "Рейтинг в топ-250 Кинопоиска"
        if field == "director" and director_id:
            content = person_link(director, director_id, content, "film-director-link")
        facts.append(f'<div class="film-fact-row"><dt>{label}</dt><dd>{content}</dd></div>')
    source = media_url(movie.get("source_url"), output)
    if source.startswith("https://"):
        facts.append(f'<div class="film-fact-row"><dt>Источник данных</dt><dd><a href="{text(source)}" target="_blank" rel="noopener noreferrer">{text(movie.get("source_name") or "Открыть источник")}</a></dd></div>')
    studios=company_names(movie,'film')
    if studios:
        facts.append('<div class="film-fact-row"><dt>Студия</dt><dd><a class="detail-company-link" href="#film-studio">'+text(', '.join(studios))+'</a></dd></div>')
    filmographies = film_people(all_movies, output)
    people = {key: {**filmographies.get(key, {}), "name": credit['name'], "role": "Актёр"}
              for credit in cast if (key := person_key(credit))}
    if director_id:
        people[director_id] = {**filmographies.get(director_id, {}), "name": director, "role": "Режиссёр"}
    posters = [media_url(make_highres_url(item), output) for item in movie.get("posters") or [movie.get("poster")] if item]
    gallery = [media_url(make_highres_url(item), output) for item in movie.get("gallery") or [] if item]
    poster = media_url(make_highres_url(movie.get("poster") or (posters[0] if posters else "")), output) or EMPTY_IMAGE
    trailer = media_url(movie.get("trailer"), output)
    if trailer and not urlsplit(trailer).scheme and not (output / trailer).is_file():
        trailer = ''
    trailer_page = trailer_link(movie.get('trailer_page'), trailer)
    awards = normalise_awards(movie.get("awards"))
    if not awards:
        template_html = re.sub(
            r'<section\b[^>]*\bid=["\']film-awards["\'][^>]*>.*?</section>\s*',
            '', template_html, flags=re.S,
        )
    slogan = movie.get("slogan") if movie.get("slogan") not in (None, "", "Не указано", "-") else ""
    values = {field.upper(): text(movie.get(field, "")) for field in ("year", "duration", "genre", "age", "country", "director", "budget", "boxoffice", "description")}
    values.update({
        "MOVIE_ID": film_id, "TITLE": text(title),
        "DISPLAY_TITLE": text(f'{title} ({movie["year"]})' if movie.get("year") else title),
        "ORIGINAL_TITLE": text(movie.get("original_title") or ""),
        "ORIGINAL_TITLE_HIDDEN": "" if movie.get("original_title") else "hidden",
        "SLOGAN": text(slogan), "SLOGAN_FORMATTED": text(f"«{slogan}»" if slogan else ""),
        "SLOGAN_HIDDEN": "" if slogan else "hidden",
        "POSTER_URL": text(poster), "HERO_BG_URL": text(gallery[0] if gallery else poster),
        "HERO_BADGE": text(" · ".join(str(movie.get(key)) for key in ("genre", "director") if movie.get(key))),
        "BASE_PATH": base_path(output), "BASE_PATH_JSON": script_json(base_path(output)),
        "TRAILER_SRC": text(trailer), "TRAILER_JSON": script_json(trailer),
        "TRAILER_HIDDEN": "" if trailer else "hidden",
        "FILM_DATA_JSON": script_json({"id": film_id, "people": people, "sampleReviews": movie.get("sample_reviews") or [], "awards": {item["key"]: item for item in awards}}),
        "FACTS_ROWS": "".join(facts),
        "TOPIC_BUTTONS": "".join(f'<button type="button" data-film-tag="{text(key)}" aria-label="Похожие фильмы: {text(label)}">{text(label)}</button>' for key, label in topics(movie)),
        "TOPICS_HIDDEN": "" if topics(movie) else "hidden",
        "ACTORS_CARDS": generate_actors_html(movie.get("actors") or [], director, output),
        "TRAILER_LINK": trailer_page,
        "AWARDS_CARDS": generate_awards_html(awards, base_path(output)) if awards else "",
        "AWARDS_LAYOUT_CLASS": "film-awards-switcher" + (" is-single" if len(awards) == 1 else "") if awards else "film-award-list",
        "AWARDS_ROWS": str(max(1, len(awards) - 1)),
        "STILLS_CARDS": generate_stills_html(gallery, title, trailer),
        "POSTERS_ARRAY_JSON": script_json(posters or [poster]), "GALLERY_ARRAY_JSON": script_json(gallery or [poster]),
        "RELATED_CARDS": related_cards(movie, all_movies),
        "WATCH_SECTION": watch_html(movie, output, 'film'),
        "RECOMMENDATION_SECTIONS": recommendations(movie, all_movies, output, 'film'),
        "CATALOG_MODAL_CARDS": generate_catalog_cards_html(all_movies, film_id),
        "WATCH_KP": text(media_url(movie.get("watch_kp") or (f"https://www.kinopoisk.ru/film/{film_id}/" if not movie.get("source_url") else ""), output)),
        "WATCH_RUTUBE": text(media_url(movie.get("watch_rutube") or "https://rutube.ru/search/?query=" + quote(title), output)),
        "WATCH_VK": text(media_url(movie.get("watch_vk") or "https://vkvideo.ru/?q=" + quote(title), output)),
    })
    for placeholder, snake, camel in [("CUSTOM_STAR_PNG", "custom_star", "customStarImg"), ("CUSTOM_STAR_LIGHT", "custom_star_light", "customStarLight"), ("CUSTOM_STAR_DARK", "custom_star_dark", "customStarDark"), ("CUSTOM_STAR_CINEMATIC", "custom_star_cinematic", "customStarCinematic")]:
        values[placeholder] = text(media_url(movie.get(snake) or movie.get(camel), output))
    unknown = set(PLACEHOLDER.findall(template_html)) - values.keys()
    if unknown:
        raise ValueError("Неизвестные поля шаблона: " + ", ".join(sorted(unknown)))
    rendered = PLACEHOLDER.sub(lambda match: values[match[1]], template_html)
    destination = output / f"film_{film_id}.html"
    write_atomic(destination, connect_catalog_scripts(rendered))
    return str(destination)


def load_movies(output_dir):
    output = Path(output_dir)
    merged = {}
    catalog = output / "movies.json"
    if catalog.exists():
        data = json.loads(catalog.read_text(encoding="utf-8-sig"))
        if not isinstance(data, list):
            raise ValueError(f"{catalog}: ожидается массив фильмов")
        merged.update((movie_id(item), item) for item in data)
    # Individual JSON is the source of truth for manual edits.
    for source in sorted(output.glob("film_*.json")):
        item = json.loads(source.read_text(encoding="utf-8-sig"))
        merged[movie_id(item)] = item
    return apply_overrides([item for item in merged.values() if is_catalog_movie(item)], output)


def save_movies(movies, output_dir):
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    write_atomic(output / "movies.json", json.dumps(movies, ensure_ascii=False, indent=2))
    sync_movies(movies, output)


def generate_index_html(movies_list, template_html, output_dir):
    if not movies_list:
        return
    prefix = base_path(output_dir)
    source = f'''<!DOCTYPE html>
<html lang="ru" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Спарсенные фильмы — KinoDrop</title><link rel="stylesheet" href="{prefix}kinodrop-header.css"><link rel="stylesheet" href="{prefix}kinodrop-shell.css"><link rel="stylesheet" href="{prefix}kinodrop-detail.css"><link rel="stylesheet" href="{prefix}kinodrop-film.css"></head>
<body class="detail-page detail-film"><main class="detail-shell film-section"><a href="{prefix}movies.html">← Фильмы KinoDrop</a><h1>Спарсенные фильмы</h1><p>{len(movies_list)} фильмов</p><div class="film-related-grid">{generate_catalog_cards_html(movies_list)}</div></main></body></html>'''
    write_atomic(Path(output_dir, "index.html"), source)


def build_pages(movies, template_html, output_dir, render_movies=None):
    movies = apply_overrides(movies, output_dir)
    save_movies(movies, output_dir)
    requested = None if render_movies is None else {movie_id(movie) for movie in render_movies}
    for movie in movies:
        # A catalog link is published only after its detail page exists. Generate
        # missing pages even when a scrape requested just one existing film.
        if requested is None or movie_id(movie) in requested or not Path(output_dir, f"film_{movie_id(movie)}.html").is_file():
            print("📄 Создана/обновлена HTML-страница: " + render_single_movie_html(movie, movies, template_html, output_dir))
        else:
            page = Path(output_dir, f"film_{movie_id(movie)}.html")
            source = page.read_text(encoding='utf-8')
            connected = connect_catalog_scripts(source)
            if connected != source:
                write_atomic(page, connected)
    generate_index_html(movies, template_html, output_dir)
    publish_site_catalog(movies, output_dir)
    from admin_panel.carousels import publish as publish_carousels
    publish_carousels(output_dir)
    return movies


def rating_number(value):
    try:
        rating = float(str(value).replace(',', '.'))
        return rating if 0 <= rating <= 10 else None
    except (TypeError, ValueError):
        return None


def movie_rating(movie):
    for field, source in (('ratingKP', 'Кинопоиск'), ('ratingIMDb', 'IMDb')):
        value = rating_number(movie.get(field))
        if value is not None:
            return value, (movie.get("rating_label") or source) if field == "ratingKP" else source
    return None, None


def trailer_link(page, inline_trailer):
    if not inline_trailer and urlsplit(str(page or '')).scheme == 'https':
        return f'<a class="detail-inline-link detail-trailer-link" href="{text(page)}" target="_blank" rel="noopener noreferrer">Смотреть трейлер <span aria-hidden="true">↗</span></a>'
    return ''


def publish_site_catalog(movies, output_dir):
    """Compact catalog consumed by film shelves and the shared site search."""
    output = Path(output_dir)
    prefix = quote(Path(os.path.relpath(output, PROJECT_DIR)).as_posix(), safe="/.") + "/"
    entries = []
    for movie in movies:
        film_id = movie_id(movie)
        title = clean_movie_title(movie.get("title"))
        page = output / f"film_{film_id}.html"
        if not is_catalog_movie(movie) or not page.is_file():
            continue
        rating, rating_source = movie_rating(movie)
        source = output / f"film_{film_id}.json"
        modified = source.stat().st_mtime if source.is_file() else page.stat().st_mtime
        added = movie.get("parsed_at") or datetime.fromtimestamp(modified, timezone.utc).isoformat()
        entries.append({
            "id": film_id, "title": title, "originalTitle": movie.get("original_title") or "",
            "year": str(movie.get("year") or ""),
            "genres": [genre.strip().lower() for genre in str(movie.get("genre") or "").split(",") if genre.strip() and genre.strip().casefold() not in {"не указано", "не найдено", "-", "—"}],
            "rating": rating, "ratingSource": rating_source, "poster": urljoin(prefix, media_url(movie.get("poster"), output)) if movie.get("poster") else EMPTY_IMAGE,
            "href": prefix + page.name, "addedAt": added,
        })
    destination = output / "catalog.json"
    films_by_id = {item["id"]: {key: item[key] for key in ("id", "title", "year", "href")} for item in entries}
    from movie_parser.series_store import catalog_entries, load_series
    series = catalog_entries(output)
    published = set(films_by_id) | {item['id'] for item in series}
    people = film_people([movie for movie in movies if movie_id(movie) in published], output,
                         [item for item in load_series(output) if item['id'] in published])
    settings = read_settings(output)
    selection = settings['featured']
    if selection is None:
        defaults = sorted(entries, key=lambda film: (film['id'] == '258687', film['rating'] or 0), reverse=True)[:3]
        selection = [{'film_id': film['id']} for film in defaults]
    by_id = {movie_id(movie): movie for movie in movies}
    featured = []
    for item in selection:
        film_id = item['film_id']
        if film_id not in films_by_id:
            continue
        movie = by_id[film_id]
        poster = item.get('poster') or next(iter(movie.get('gallery') or []), '') or movie.get('poster') or EMPTY_IMAGE
        trailer = item.get('trailer') or movie.get('trailer') or ''
        trailer_path = (output / media_url(trailer, output)).resolve()
        duration = mp4_duration(trailer_path) if trailer and trailer_path.is_relative_to(output.resolve()) else None
        featured.append({**films_by_id[film_id], 'title': item.get('headline') or clean_movie_title(movie.get('title')),
                         'year': item.get('year') or str(movie.get('year') or ''),
                         'text': item.get('text') or '', 'genres': item.get('genres') or movie.get('genre') or '',
                         'rating': item['rating'] if item.get('rating') is not None else next(film['rating'] for film in entries if film['id'] == film_id),
                         'trailerDuration': duration,
                         'poster': urljoin(prefix, media_url(poster, output)), 'trailer': urljoin(prefix, media_url(trailer, output)) if trailer else ''})
    data = {"version": 4, "movies": entries, "series": series, "people": people, "featured": featured}
    write_atomic(destination, json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2))
    # HTML opened directly from the filesystem cannot fetch local JSON. The
    # same automatically generated data is also available as a classic script.
    write_atomic(output / 'catalog-data.js', 'window.KinoDropParsedCatalog = ' + script_json(data) + ';\n')
