"""Content editing and upload storage for the local admin panel."""
import json
from pathlib import Path
import uuid

from movie_parser.editorial import read_settings, validate_tags, validate_featured, validate_watch_links, series_topics
from movie_parser.detail_sections import watch_links
from movie_parser import render
from admin_panel import carousels


class ContentStore:
    def __init__(self, output_dir):
        self.output = Path(output_dir)

    def state(self):
        movies = render.load_movies(self.output)
        movies = [movie for movie in movies if render.clean_movie_title(movie.get('title')).casefold() not in {'не найдено', '404. страница не найдена', 'страница не найдена'}]
        prefix = self.output.relative_to(render.PROJECT_DIR).as_posix() + '/'
        def media(value):
            value = render.media_url(value, self.output)
            return value if value.startswith(('http://', 'https://')) else '/site/' + prefix + value if value else ''
        settings = read_settings(self.output)
        collection_library = carousels.library(self.output)
        from movie_parser.series_store import load_series
        serials = load_series(self.output)
        return {'movies': [{'id': str(movie['id']), 'title': render.clean_movie_title(movie.get('title')), 'year': movie.get('year', ''),
                            'genres': movie.get('genre', ''), 'rating': render.rating_number(movie.get('ratingKP')), 'tags': [label for _, label in render.topics(movie)],
                            'poster': movie.get('poster', ''), 'posterUrl': media(movie.get('poster')),
                            'coverUrl': media(next(iter(movie.get('gallery') or []), '') or movie.get('poster')),
                            'trailer': movie.get('trailer', ''), 'trailerUrl': media(movie.get('trailer')),
                            'watchLinks':watch_links(movie), 'description': movie.get('description', ''), 'href': '/site/' + prefix + f"film_{movie['id']}.html"} for movie in movies],
                'series': [{'id':item['id'], 'title':item['title'], 'year':item.get('year',''), 'genres':item.get('genre',''),
                            'tags':[label for _,label in render.topics({'topics':series_topics(item)})],
                            'watchLinks':watch_links(item), 'posterUrl':media(item.get('poster')), 'href':'/site/'+prefix+f"series_{item['id']}.html"} for item in serials],
                'featured': settings['featured'], 'siteUrl': '/site/movies.html', 'mediaPrefix': '/site/' + prefix,
                'carouselLibrary': collection_library, 'carousels': carousels.read_settings(self.output, collection_library),
                'uploadPrefix': prefix}

    def save(self, data):
        if not isinstance(data, dict):
            raise ValueError('Проверьте данные формы.')
        if data.get('action') == 'carousel':
            carousels.save(self.output, data)
            return self.state()
        if data.get('action') == 'catalog-page':
            carousels.save_catalog_page(self.output, data)
            return self.state()
        if data.get('action') == 'watch':
            kind, media_id = data.get('kind'), str(data.get('media_id', ''))
            if kind not in {'movies','series'} or media_id not in {entry['id'] for entry in self.state()[kind]}:
                raise ValueError('Выберите сохранённый фильм или сериал.')
            settings=read_settings(self.output)
            settings[kind].setdefault(media_id,{})['watch_links']=validate_watch_links(data.get('links'))
            render.write_atomic(self.output/'editorial.json',json.dumps(settings,ensure_ascii=False,indent=2))
            if kind == 'series':
                from movie_parser.series_store import load_series
                from movie_parser.series_render import build_series_pages
                build_series_pages(load_series(self.output),self.output,requested={media_id})
            else:
                movies=render.load_movies(self.output)
                render.build_pages(movies,render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'),self.output,render_movies=[m for m in movies if str(m['id'])==media_id])
            return self.state()
        movies = render.load_movies(self.output)
        ids = {movie['id'] for movie in self.state()['movies']}
        settings = read_settings(self.output)
        if data.get('action') == 'tags':
            if data.get('kind') == 'series':
                from movie_parser.series_store import load_series
                from movie_parser.series_render import build_series_pages
                items = load_series(self.output)
                series_id = str(data.get('series_id',''))
                if series_id not in {item['id'] for item in items}:
                    raise ValueError('Выберите сохранённый сериал.')
                settings['series'].setdefault(series_id,{})['topics'] = validate_tags(data.get('tags'))
                render.write_atomic(self.output / 'editorial.json',json.dumps(settings,ensure_ascii=False,indent=2))
                build_series_pages(load_series(self.output),self.output,requested={series_id})
                return self.state()
            if data.get('kind', 'movies') != 'movies':
                raise ValueError('Выберите фильмы или сериалы.')
            film_id = str(data.get('film_id', ''))
            if film_id not in ids:
                raise ValueError('Выберите сохранённый фильм.')
            settings['movies'].setdefault(film_id, {})['topics'] = validate_tags(data.get('tags'))
        elif data.get('action') == 'featured':
            settings['featured'] = validate_featured(data.get('featured'), ids)
        else:
            raise ValueError('Неизвестное действие.')
        render.write_atomic(self.output / 'editorial.json', json.dumps(settings, ensure_ascii=False, indent=2))
        movies = render.load_movies(self.output)
        render.build_pages(movies, render.DEFAULT_TEMPLATE.read_text(encoding='utf-8'), self.output)
        return self.state()

    def upload(self, stream, length, kind, filename):
        if kind not in {'poster', 'trailer'} or length < 1 or length > (20 if kind == 'poster' else 300) * 1024 * 1024:
            raise ValueError('Постер: до 20 МБ. Трейлер MP4: до 300 МБ.')
        extension = Path(filename).suffix.lower()
        header = stream.read(min(64, length))
        image = {'.png': header.startswith(b'\x89PNG\r\n\x1a\n'), '.jpg': header.startswith(b'\xff\xd8\xff'),
                 '.jpeg': header.startswith(b'\xff\xd8\xff'), '.webp': header.startswith(b'RIFF') and header[8:12] == b'WEBP'}
        valid = image.get(extension, False) if kind == 'poster' else extension == '.mp4' and header[4:8] == b'ftyp'
        if not valid:
            raise ValueError('Постер: JPG, PNG или WebP. Трейлер: MP4.')
        folder = self.output / 'assets/uploads'
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / (uuid.uuid4().hex + extension)
        temporary = target.with_suffix(extension + '.tmp')
        try:
            with temporary.open('wb') as output:
                output.write(header)
                remaining = length - len(header)
                while remaining:
                    chunk = stream.read(min(128 * 1024, remaining))
                    if not chunk:
                        raise ValueError('Загрузка прервалась. Выберите файл ещё раз.')
                    output.write(chunk)
                    remaining -= len(chunk)
            temporary.replace(target)
        except Exception:
            temporary.unlink(missing_ok=True)
            raise
        path = target.relative_to(self.output).as_posix()
        return {'path': path, 'url': '/site/' + target.relative_to(render.PROJECT_DIR).as_posix(), 'filename': Path(filename).name}
