# GitHub Pages и сервер KinoDrop

GitHub Pages публикует HTML, CSS и JavaScript. Python, SQLite и редактор работают на сервере KinoDrop. Страницы обращаются к нему для входа, отзывов и личной библиотеки. Медиа открываются по HTTPS с того же сервера, который хранит локальную копию и выгружает новые файлы в Google Диск. [Справка GitHub Pages](https://docs.github.com/pages/getting-started-with-github-pages/what-is-github-pages)

## Развёртывание KarRich7/movie

- Сайт опубликован на [karrich7.github.io/movie](https://karrich7.github.io/movie/). Текущий HTTPS-адрес сервера указан в переменной репозитория `KINODROP_API_ORIGIN`.
- GitHub Actions добавляет в Pages копии публичных файлов из папки **Мой диск → KinoDrop → media**. Источник этой сборки — [релиз со снимком медиа](https://github.com/KarRich7/movie/releases/tag/kinodrop-media-2026-12-02). Постеры, кадры и сохранённые в снимок видео доступны при выключенном Windows-сервере. При добавлении новых медиа снимок нужно обновить. Папка Google Диска сохраняет свои настройки доступа.
- После перезагрузки Windows откройте файл **Открыть сайт в сети.cmd** в рабочем проекте. Пока сервер запущен, доступны аккаунты, админка и медиа, а новые локальные файлы копируются в **Мой диск → KinoDrop → media**.
- После импорта и правок витрин запустите **Обновить каталог на GitHub.cmd**. Команда отправит только публичные данные витрин и страницы карточек. На GitHub сборка стартует автоматически. [История публикаций](https://github.com/KarRich7/movie/actions/workflows/kinodrop-pages.yml)
- Публичный доступ проходит через Microsoft Dev Tunnels. Этот адрес настроен на 30 дней. [Параметры адреса и срока](https://learn.microsoft.com/en-us/azure/developer/dev-tunnels/cli-commands#advanced-manage-dev-tunnels)

## Настройка

1. Распакуйте актуальный `Готовый проект/KinoDrop.zip`, перенесите содержимое `KinoDrop/Site` на VPS в `/opt/kinodrop/site` и оттуда запустите `sudo bash deploy/install.sh api.example.org`. Папку `Site/runtime` можно пропустить при переносе на Linux. Подключите Google Диск и восстановите медиа по инструкции ниже. Проверьте адрес `https://api.example.org/healthz`.
2. В файле `/etc/kinodrop/web.env` задайте адрес сайта Pages. Например, если сайт откроется по адресу `https://username.github.io/KinoDrop/`, добавьте строку `KINODROP_FRONTEND_ARGS="--frontend-origin https://username.github.io"`. Перезапустите `kinodrop-web`.
3. Поместите код и сохранённый каталог в репозиторий GitHub. Шаблон рабочего процесса находится в `.github/workflows/pages.yml`. Включите **Settings → Pages → Source → GitHub Actions**. Добавьте переменную репозитория **KINODROP_API_ORIGIN** со значением `https://api.example.org`. Это публичный адрес, а не ключ доступа.
4. В **Actions → KinoDrop Pages** нажмите **Run workflow**. Загрузки пользователей и базы сеансов хранятся на сервере. Во время сборки загружается статический каталог. После добавления новых карточек опубликуйте обновлённый каталог повторно.
5. Проверьте регистрацию, профиль, закладки и отзывы на адресе Pages. Редактор открывается по адресу `https://api.example.org/admin/`.

Локальная сборка фронтенда из корня проекта:

```powershell
python tools/build-pages.py _site --api-origin https://api.example.org
```

Персональная база `база данных/users.sqlite3` содержит пользователей, хеши паролей, сеансы, отметки, подборки и отзывы. Оставляйте её на сервере и копируйте отдельно у себя. Готовый ZIP создаёт чистую базу на другом компьютере при первом запуске.

## Подключить уже заполненную папку Google Диска

Если медиа записаны с помощью Google Диска для Windows, в веб-версии Диска откройте **Мой диск → KinoDrop → media** и скопируйте ID этой папки из её адреса. Настройте удалённое подключение rclone с именем `kinodrop`, типом `drive`, доступом `drive` и параметром `root_folder_id`, равным ID папки **media**. Такой доступ позволяет читать файлы, ранее записанные Google Диском для Windows. [Права и корневая папка rclone](https://rclone.org/drive/#scopes)

Выполните шаги авторизации из [инструкции для VPS](README.md). На сервере задайте `KINODROP_MEDIA_REMOTE=kinodrop:` в `/etc/kinodrop/media.env`. Для первого восстановления используйте `kinodrop:` как источник в команде rclone из той же инструкции. Пакетное копирование будет сохранять прежние относительные пути и забирать изменения из папок сайта.
