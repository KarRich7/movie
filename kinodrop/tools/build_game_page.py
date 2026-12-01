"""Render one game from its JSON and the shared game template, without changing catalogs.

Usage: python tools/build_game_page.py [--data path/to/game.json] [--output game.html]
"""
import argparse
import html
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / 'movie_parser/game-template.html'


def build_game_page(data_path=None, output_path=None):
    data_path = Path(data_path) if data_path else ROOT / 'assets/games/hades.json'
    output_path = Path(output_path).resolve() if output_path else ROOT / 'rate-game.html'
    data = json.loads(data_path.read_text(encoding='utf-8-sig'))
    text = lambda value: html.escape(str(value), quote=True)
    prefix = Path(os.path.relpath(ROOT, output_path.parent)).as_posix()
    prefix = '' if prefix == '.' else prefix + '/'

    def asset(value):
        parsed = urlsplit(value)
        if parsed.scheme:
            if parsed.scheme not in ('https', 'http'):
                raise ValueError('Unsupported asset URL: ' + value)
            return text(value)
        return text(prefix + value)

    icons = json.loads((ROOT / 'assets/detail-icons.json').read_text(encoding='utf-8'))
    values = {key.upper(): text(data.get(key, '')) for key in (
        'title', 'year', 'subtitle', 'tagline', 'developer', 'developer_url',
        'studio_description', 'store_url', 'age', 'mode', 'description')}
    count = len(data['screenshots'])
    frame_word = 'кадров' if 11 <= count % 100 <= 14 else 'кадр' if count % 10 == 1 else 'кадра' if count % 10 in (2, 3, 4) else 'кадров'
    for key in ('store_url', 'developer_url'):
        if urlsplit(data[key]).scheme not in ('https', 'http'):
            raise ValueError('Unsupported link URL: ' + data[key])
    values.update({
        'BASE_PATH': prefix,
        'GAME_ID': text(data['id']),
        'AGE_HIDDEN': '' if data.get('age') else 'hidden',
        'META_DESCRIPTION': text(f"{data['title']} — информация об игре, ваша оценка и личный дневник прохождения в KinoDrop."),
        'POSTER': asset(data['poster']),
        'BACKDROP': asset(data['backdrop']),
        'TRAILER_SRC': asset(data['trailer']) if data.get('trailer') else '',
        'TRAILER_HIDDEN': '' if data.get('trailer') else 'hidden',
        'GENRE_TAGS': ''.join(f'<li><button type="button" data-game-tag="{text(label)}" aria-pressed="false" aria-label="Похожие игры: {text(label)}">{text(label)}</button></li>' for label in data['genres']),
        'PLATFORM_TAGS': ''.join(f'<li>{text(label)}</li>' for label in data.get('platform_labels', data['platforms'])),
        'PLATFORM_OPTIONS': ''.join(f'<option>{text(label)}</option>' for label in data['platforms']),
        'FACTS_ROWS': ''.join(f'<div class="film-fact-row"><dt>{text(label)}</dt><dd>{text(value)}</dd></div>' for label, value in data['facts']),
        'SCREENSHOT_LABEL': f'{count} {frame_word}',
        'SCREENSHOTS': ''.join(
            f'<button type="button" data-game-image="{asset(frame["src"])}" data-image-caption="{text(frame["caption"])}" data-game-gallery aria-label="Увеличить кадр {index + 1}: {text(data["title"])}"><img src="{asset(frame["src"])}" alt="{text(frame["caption"])}" width="1280" height="720" loading="lazy"><span>{index + 1:02d}{icons["arrow-up-right"]}</span></button>'
            for index, frame in enumerate(data['screenshots'])),
        'DNA_CONTROLS': ''.join(
            f'<article class="game-aspect" data-game-aspect="{key}"><div class="game-aspect-heading"><span>{icons[symbol]}</span><h3>{label}</h3><output data-score aria-live="polite">Без оценки</output></div><p>{hint}</p><div class="game-aspect-rating"><button type="button" data-rating-step="-0.5" aria-label="{label}: уменьшить оценку">−</button><div class="detail-stars" data-stars role="group" aria-label="{label}: от 0,5 до 5"></div><button type="button" data-rating-step="0.5" aria-label="{label}: увеличить оценку">+</button></div><button type="button" class="detail-clear" data-clear-rating aria-label="{label}: снять оценку">Снять оценку</button></article>'
            for key, label, symbol, hint in [
                ('gameplay', 'Геймплей', 'gamepad-2', 'Хочется ли сделать ещё одну попытку?'),
                ('world', 'Мир и атмосфера', 'sparkles', 'Место, в котором хочется остаться'),
                ('story', 'История', 'bookmark', 'Персонажи, диалоги и повороты сюжета'),
                ('sound', 'Музыка и звук', 'disc-3', 'То, что звучит даже после игры')]),
        'RELATED_GAMES': ''.join(
            f'<a class="game-related-card" data-game-topics="{text(json.dumps(item["tags"], ensure_ascii=False))}" href="{text(item["url"])}" target="_blank" rel="noopener noreferrer"><div><img src="{asset(item["poster"])}" alt="Обложка {text(item["title"])}" width="600" height="900" loading="lazy"><span>Steam {icons["arrow-up-right"]}</span></div><h3>{text(item["title"])}</h3><p>{text(item["year"])} · {text(item["tags"][0])}</p></a>'
            for item in data.get('related', [])),
        'DETAIL_DATA': json.dumps({'icons': icons, 'imported': True}, ensure_ascii=False).replace('<', '\\u003c'),
    })
    for placeholder, name in {
        'GAMEPAD': 'gamepad-2', 'PLAY': 'play', 'EXTERNAL': 'arrow-up-right',
        'BACK': 'arrow-left', 'CHECK': 'check', 'HEART': 'heart', 'BOOKMARK': 'bookmark',
        'NOTE': 'message-square', 'CHART': 'chart-no-axes-combined', 'SPARKLES': 'sparkles', 'DISC': 'disc-3',
    }.items():
        values[placeholder + '_ICON'] = icons[name]
    template = TEMPLATE.read_text(encoding='utf-8')
    pattern = re.compile(r'\{\{([A-Z_]+)\}\}')
    unknown = set(pattern.findall(template)) - values.keys()
    if unknown:
        raise ValueError('Unknown template fields: ' + ', '.join(sorted(unknown)))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(pattern.sub(lambda match: values[match[1]], template), encoding='utf-8')
    return output_path


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    print(build_game_page(args.data, args.output))
