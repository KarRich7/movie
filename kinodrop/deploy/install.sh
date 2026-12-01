#!/usr/bin/env bash
set -euo pipefail

site=/opt/kinodrop/site
domain=${1:-}
if [[ $EUID -ne 0 || ! $domain =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$ ]]; then
    printf 'Запуск: sudo bash deploy/install.sh kino.example.org\n' >&2
    exit 2
fi
if [[ $(pwd -P) != "$site" || ! -f "$site/index.html" ]]; then
    printf 'Распакуйте комплект в %s и запустите команду из этой папки.\n' "$site" >&2
    exit 2
fi

apt-get update
apt-get install -y --no-install-recommends caddy python3-venv chromium chromium-driver chromium-sandbox rclone ffmpeg curl ca-certificates

if ! grep -q '^# KinoDrop deployment$' /etc/caddy/Caddyfile; then
    installed_checksum=$(dpkg-query -W -f='${Conffiles}' caddy | awk '$1 == "/etc/caddy/Caddyfile" {print $2}')
    current_checksum=$(md5sum /etc/caddy/Caddyfile | awk '{print $1}')
    if [[ -z $installed_checksum || $installed_checksum != "$current_checksum" ]]; then
        printf 'В Caddy уже есть своя конфигурация. Добавьте deploy/Caddyfile к ней вручную.\n' >&2
        exit 2
    fi
fi

id kinodrop >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/kinodrop/app --shell /usr/sbin/nologin kinodrop
id kinodrop-drive >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin kinodrop-drive
install -d -m 700 -o kinodrop-drive -g kinodrop-drive /var/lib/kinodrop/drive
install -d -m 755 /etc/kinodrop
python3 -m venv "$site/.venv"
"$site/.venv/bin/python" -m pip install -r "$site/deploy/requirements.txt"
chown -R kinodrop:kinodrop "$site"
chmod -R u+rwX,go=rX "$site"
chmod -R go-rwx "$site/база данных"

printf 'Задайте пароль админки. Имя пользователя: kinodrop\n'
password_hash=$(caddy hash-password </dev/tty)
if [[ ! $password_hash =~ ^\$2[aby]\$[0-9]{2}\$[a-zA-Z0-9./]{53}$ ]]; then
    printf 'Не удалось получить хеш пароля.\n' >&2
    exit 1
fi
temporary=$(mktemp)
trap 'rm -f -- "$temporary"' EXIT
{
    printf '# KinoDrop deployment\n'
    sed -e "s|KINODROP_DOMAIN|$domain|g" -e "s|KINODROP_PASSWORD_HASH|$password_hash|g" "$site/deploy/Caddyfile"
} > "$temporary"
caddy validate --config "$temporary" --adapter caddyfile
cp --no-clobber /etc/caddy/Caddyfile /etc/caddy/Caddyfile.pre-kinodrop
install -m 640 -o root -g caddy "$temporary" /etc/caddy/Caddyfile
printf 'KINODROP_PUBLIC_ORIGIN=https://%s\n' "$domain" > /etc/kinodrop/web.env
install -m 644 "$site"/deploy/kinodrop-{web,media}.service "$site/deploy/kinodrop-media.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable kinodrop-web caddy
systemctl restart kinodrop-web
systemctl reload-or-restart caddy
printf 'Сайт: https://%s/\nАдминка: https://%s/admin/\n' "$domain" "$domain"
printf 'Подключение Google Диска: deploy/README.md\n'
