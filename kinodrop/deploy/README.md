# Публикация KinoDrop

Для сети подготовлен комплект для VPS с Debian 13. Caddy принимает запросы по HTTPS. Python запускает сайт, редактор и парсер, SQLite хранит данные. rclone каждые пять минут копирует сохранённые фото и видео в закрытую папку Google Диска. Посетители получают медиа с VPS и открывают сайт без аккаунта Google.

GitHub можно подключить для хранения кода и версий проекта. Для этого комплекта достаточно передать архив по SSH. GitHub Pages публикует статические файлы. Админка и парсер запускаются отдельным процессом на VPS. [Документация GitHub Pages](https://docs.github.com/ru/pages/getting-started-with-github-pages/what-is-github-pages)

## 1. Сервер и адрес

Нужны VPS с Debian 13 x64, доступом по SSH, публичным IP и доменом. Для начала подойдут 2 vCPU, 4 ГБ памяти и 20 ГБ диска. Домен должен указывать на сервер, входящие порты 80 и 443 должны принимать запросы. Caddy получает и обновляет сертификат автоматически. [Условия выпуска сертификата](https://caddyserver.com/docs/automatic-https#hostname-requirements)

Скопируйте `KinoDrop-Web.tar.gz` на VPS. Для примеров ниже замените `kino.example.org` на свой домен.

```bash
sudo mkdir -p /opt/kinodrop/site
sudo tar -xzf KinoDrop-Web.tar.gz --strip-components=1 -C /opt/kinodrop/site
cd /opt/kinodrop/site
sudo bash deploy/install.sh kino.example.org
```

Установщик добавит Python, Chromium и WebDriver, Caddy, FFmpeg и rclone. Он попросит задать пароль редактора. Имя пользователя редактора — `kinodrop`. Если на сервере уже работает другой сайт через Caddy, добавьте шаблон из `deploy/Caddyfile` в существующую конфигурацию и установите сервисы отдельно.

Откройте `https://kino.example.org/` для сайта и `https://kino.example.org/admin/` для редактора. В админке выберите **Парсер → Каталог → Собрать каталог** или измените настройки на вкладке **Страницы каталога**.

Пакетная сборка читает уже сохранённые данные. Сетевой режим работает через Chromium. Если источник ограничит доступ с сервера, парсер выведет причину в журнале. Сохранённые карточки остаются доступны. На сервере можно перепубликовать каталог из локальных файлов через ту же админку.

## 2. Google Диск

1. Создайте проект в Google Cloud, включите **Google Drive API** и создайте **OAuth client ID** типа **Desktop app**. Подключайте аккаунт, в котором должны храниться файлы. Для длительной работы проверьте статус публикации OAuth. Приложения со статусом Testing обычно получают токен обновления на семь дней. [Настройка клиента rclone](https://rclone.org/drive/#making-your-own-client-id) · [Срок действия токенов Google](https://developers.google.com/identity/protocols/oauth2#expiration)
2. Установите rclone на ПК с браузером. Запустите `rclone config --config kinodrop.rclone.conf`. Создайте подключение с именем **kinodrop**, типом **drive**, своим Client ID и Client Secret и доступом **drive.file**. Разрешите вход через браузер. Оставьте расширенные настройки по умолчанию. С таким доступом rclone создаст собственную папку **KinoDrop/media** при первой выгрузке. [Области доступа rclone](https://rclone.org/drive/#drive-file)
3. Перенесите файл `kinodrop.rclone.conf` по SSH на VPS и установите его с закрытыми правами. После переноса храните этот файл как секрет, как пароль. Загрузки в Git и публикации файла не требуются.

```bash
sudo install -m 600 -o kinodrop-drive -g kinodrop-drive kinodrop.rclone.conf /var/lib/kinodrop/drive/rclone.conf
sudo systemctl start kinodrop-media.service
sudo systemctl enable --now kinodrop-media.timer
sudo journalctl -u kinodrop-media.service -n 40 --no-pager
```

На Диск копируются изображения и видео из `assets` и папки каталога, включая загрузки из админки. Из имеющихся трейлеров 13 — сохранённые видео, остальные — ссылки на источники. Для размещения дополнительных роликов на Диске нужны сами видеофайлы. Первый запуск копирует весь набор. Следующие запуски обновляют новые и изменённые файлы. Удаление файла с VPS не удаляет его из Google Диска. [Команда rclone copy](https://rclone.org/commands/rclone_copy/)

При переносе на новый VPS можно вернуть только отсутствующие медиа по тем же относительным путям. Код, JSON каталога и SQLite переносите отдельной копией из старого сервера или из этого комплекта. При восстановлении SQLite снимите копию после остановки сервиса либо используйте SQLite Backup API.

```bash
restore_dir=$(mktemp -d)
sudo chown kinodrop-drive "$restore_dir"
sudo chmod 755 "$restore_dir"
sudo -u kinodrop-drive rclone copy kinodrop:KinoDrop/media "$restore_dir" \
  --config /var/lib/kinodrop/drive/rclone.conf \
  --filter-from /opt/kinodrop/site/deploy/drive.filter
sudo -u kinodrop cp -r --no-clobber "$restore_dir/." /opt/kinodrop/site/
```

Выполните восстановление с выключенным парсером.

## 3. Где что лежит

| Путь | Назначение |
| --- | --- |
| `/opt/kinodrop/site/index.html`, `movies.html`, `series.html` | Главная и каталоги |
| `/opt/kinodrop/site/admin_panel/` | Редактор |
| `/opt/kinodrop/site/movie_parser/` | Парсер и сервер сайта |
| `/opt/kinodrop/site/страница с оцениванием фильмов/` | Готовые карточки, каталоги, настройки, постеры и видео |
| `/opt/kinodrop/site/база данных/` | SQLite |
| `/opt/kinodrop/site/deploy/` | Конфигурация сети и копирования медиа |
| `/etc/caddy/Caddyfile` | HTTPS, проверка пароля, доставка запросов в Python |
| `/var/lib/kinodrop/drive/rclone.conf` | Закрытая авторизация Google Диска |
| **Мой диск → KinoDrop → media** | Копии изображений и видео |

После запуска `/healthz` должен вернуть `{"status":"ok"}`. Проверьте, что каталог открывается без пароля, а `/admin/` запрашивает пароль. Запустите сборку через админку и проверьте журнал, сохранение настроек и возможность перемотки локального трейлера. Для диагностики используйте `sudo journalctl -u kinodrop-web -n 50` и журнал `kinodrop-media`.
