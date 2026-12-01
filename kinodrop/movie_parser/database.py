"""SQLite storage and JSON import for KinoDrop; Python standard library only."""
import argparse
from contextlib import contextmanager
import hashlib
import hmac
import json
import math
from pathlib import Path
import re
import secrets
import sqlite3
import unicodedata


PROJECT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATABASE_DIR = PROJECT_DIR / "база данных"
DEFAULT_SOURCE_DIR = PROJECT_DIR / "страница с оцениванием фильмов"
PASSWORD_ITERATIONS = 600_000


def normalize(value):
    return " ".join(unicodedata.normalize("NFKC", str(value or "")).casefold().replace("ё", "е").split())


def labels(value):
    if isinstance(value, str):
        value = re.split(r"[,;]", value)
    if not isinstance(value, (list, tuple)):
        return []
    result = {}
    for item in value:
        name = str(item.get("label") or item.get("name") or "") if isinstance(item, dict) else str(item or "")
        name = " ".join(name.split())
        key = normalize(name)
        if key and key not in {"не указано", "неизвестно", "n/a", "-", "—"}:
            result.setdefault(key, name)
    return list(result.values())


def movie_actors(movie):
    result = []
    for item in movie.get("actors") or []:
        if isinstance(item, dict):
            name, person_id = item.get("name"), item.get("id", "")
        elif isinstance(item, (list, tuple)) and item:
            name, person_id = item[0], item[1] if len(item) > 1 else ""
        elif isinstance(item, str):
            name, person_id = item, ""
        else:
            continue
        name, person_id = str(name or "").strip(), str(person_id or "").strip()
        if name:
            result.append((name, person_id))
    return result


def number(value):
    try:
        result = float(str(value).replace(",", "."))
        return result if math.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def like(value):
    return "%" + normalize(value).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


class SQLiteDatabase:
    def __init__(self, directory, name):
        self.path = Path(directory).resolve() / f"{name}.sqlite3"
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > 1:
                raise ValueError(f"Неподдерживаемая версия базы: {version}")
            if version == 0:
                schema = (DEFAULT_DATABASE_DIR / f"{name}.schema.sql").read_text(encoding="utf-8")
                db.executescript("BEGIN;\n" + schema + "\nCOMMIT;")

    @contextmanager
    def connection(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        try:
            with db:
                yield db
        finally:
            db.close()


class MovieDatabase(SQLiteDatabase):
    def __init__(self, directory=DEFAULT_DATABASE_DIR):
        super().__init__(directory, "movies")

    def import_movies(self, movies, source_dir=None, source_path=None):
        """Update by Kinopoisk ID atomically; absent films are kept."""
        if not isinstance(movies, (list, tuple)):
            raise ValueError("Ожидается массив фильмов")
        with self.connection() as db:
            for movie in movies:
                if not isinstance(movie, dict) or not re.fullmatch(r"[0-9]+", str(movie.get("id", ""))):
                    raise ValueError("У каждого фильма должен быть числовой id")
                film_id = str(movie["id"])
                title = str(movie.get("title") or "").strip()
                if not title:
                    raise ValueError(f"У фильма {film_id} отсутствует название")
                genres = labels(movie.get("genres", movie.get("genre")))
                countries = labels(movie.get("countries", movie.get("country")))
                topics = labels(movie.get("topics"))
                actors = movie_actors(movie)
                year_match = re.search(r"\b[0-9]{4}\b", str(movie.get("year") or ""))
                duration = number(movie.get("duration_minutes"))
                if duration is None:
                    hours = re.search(r"(\d+)\s*ч", str(movie.get("duration") or ""))
                    minutes = re.search(r"(\d+)\s*мин", str(movie.get("duration") or ""))
                    if hours or minutes:
                        duration = (int(hours[1]) if hours else 0) * 60 + (int(minutes[1]) if minutes else 0)
                source = str(Path(source_path).resolve()) if source_path else ""
                if source_dir and not source_path:
                    folder = Path(source_dir).resolve()
                    source = str(folder / f"film_{film_id}.json" if (folder / f"film_{film_id}.json").is_file() else folder / "movies.json")
                fields = {
                    "id": film_id, "title": title, "title_key": normalize(title),
                    "original_title": str(movie.get("original_title") or ""),
                    "year": int(year_match[0]) if year_match else None,
                    "description": str(movie.get("description") or ""),
                    "duration_minutes": int(duration) if duration is not None and duration >= 0 else None,
                    "age_rating": str(movie.get("age") or ""),
                    "director": str(movie.get("director") or ""), "director_key": normalize(movie.get("director")),
                    "director_id": str(movie.get("director_id") or ""),
                    "rating_kp": number(movie.get("ratingKP")), "rating_site": number(movie.get("ratingSite")),
                    "poster": str(movie.get("poster") or ""),
                    "search_text": normalize(" ".join([title, str(movie.get("original_title") or ""), str(movie.get("year") or ""), str(movie.get("description") or ""), str(movie.get("director") or ""), *genres, *countries, *topics, *(name for name, _ in actors)])),
                    "data_json": json.dumps(movie, ensure_ascii=False, allow_nan=False), "source_path": source,
                }
                columns = ", ".join(fields)
                values = ", ".join("?" for _ in fields)
                updates = ", ".join(f"{key}=excluded.{key}" for key in fields if key != "id")
                db.execute(f"INSERT INTO movies ({columns}) VALUES ({values}) ON CONFLICT(id) DO UPDATE SET {updates}, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", tuple(fields.values()))
                for table, relation, column, names in [
                    ("genres", "movie_genres", "genre_id", genres),
                    ("countries", "movie_countries", "country_id", countries),
                    ("topics", "movie_topics", "topic_id", topics),
                ]:
                    db.execute(f"DELETE FROM {relation} WHERE movie_id=?", (film_id,))
                    for name in names:
                        db.execute(f"INSERT INTO {table} (name, name_key) VALUES (?, ?) ON CONFLICT(name_key) DO NOTHING", (name, normalize(name)))
                        label_id = db.execute(f"SELECT id FROM {table} WHERE name_key=?", (normalize(name),)).fetchone()[0]
                        db.execute(f"INSERT INTO {relation} (movie_id, {column}) VALUES (?, ?)", (film_id, label_id))
                db.execute("DELETE FROM movie_actors WHERE movie_id=?", (film_id,))
                for position, (name, person_id) in enumerate(actors):
                    identity = "id:" + person_id if person_id else "name:" + normalize(name)
                    db.execute("INSERT INTO actors (identity_key, kinopoisk_id, name, name_key) VALUES (?, ?, ?, ?) ON CONFLICT(identity_key) DO UPDATE SET name=excluded.name, name_key=excluded.name_key", (identity, person_id, name, normalize(name)))
                    actor_id = db.execute("SELECT id FROM actors WHERE identity_key=?", (identity,)).fetchone()[0]
                    db.execute("INSERT OR IGNORE INTO movie_actors (movie_id, actor_id, position) VALUES (?, ?, ?)", (film_id, actor_id, position))
        return len({str(movie["id"]) for movie in movies})

    def get(self, film_id):
        with self.connection() as db:
            row = db.execute("SELECT data_json FROM movies WHERE id=?", (str(film_id),)).fetchone()
            return json.loads(row[0]) if row else None

    def filmographies(self):
        """Read each person's saved films from the many-to-many relationships."""
        people = {}
        with self.connection() as db:
            rows = db.execute("""SELECT a.kinopoisk_id, a.name, m.id, m.title, m.year
                FROM actors a JOIN movie_actors ma ON ma.actor_id=a.id
                JOIN movies m ON m.id=ma.movie_id
                ORDER BY m.year DESC, m.title_key, m.id""")
            for row in rows:
                person_id = row["kinopoisk_id"]
                if not re.fullmatch(r"[0-9]+", person_id or ""):
                    continue
                person = people.setdefault(person_id, {"name": row["name"], "films": [], "directedFilms": []})
                person["films"].append({"id": row["id"], "title": row["title"], "year": str(row["year"] or "")})
            for row in db.execute("SELECT director_id, director, id, title, year FROM movies ORDER BY year DESC, title_key, id"):
                person_id = row["director_id"]
                if not re.fullmatch(r"[0-9]+", person_id or ""):
                    continue
                person = people.setdefault(person_id, {"name": row["director"], "films": [], "directedFilms": []})
                person["directedFilms"].append({"id": row["id"], "title": row["title"], "year": str(row["year"] or "")})
        return people

    def search(self, query="", *, genres=(), country="", topic="", year=None, year_from=None,
               year_to=None, min_rating=None, director="", actor="", sort="rating", limit=50, offset=0):
        if sort not in {"rating", "year", "title"}:
            raise ValueError("Сортировка: rating, year или title")
        if not 1 <= limit <= 500 or offset < 0:
            raise ValueError("limit должен быть от 1 до 500, offset — не меньше 0")
        clauses, params = [], []
        if query.strip():
            for word in normalize(query).split():
                clauses.append("m.search_text LIKE ? ESCAPE '\\'")
                params.append(like(word))
        if isinstance(genres, str):
            genres = [genres]
        for table, relation, column, names in [
            ("genres", "movie_genres", "genre_id", genres),
            ("countries", "movie_countries", "country_id", [country] if country else []),
            ("topics", "movie_topics", "topic_id", [topic] if topic else []),
        ]:
            for name in names:
                clauses.append(f"EXISTS (SELECT 1 FROM {relation} r JOIN {table} t ON t.id=r.{column} WHERE r.movie_id=m.id AND t.name_key=?)")
                params.append(normalize(name))
        for clause, value in [("m.year=?", year), ("m.year>=?", year_from), ("m.year<=?", year_to), ("m.rating_kp>=?", min_rating)]:
            if value is not None:
                clauses.append(clause)
                params.append(value)
        if director:
            clauses.append("m.director_key LIKE ? ESCAPE '\\'")
            params.append(like(director))
        if actor:
            clauses.append("EXISTS (SELECT 1 FROM movie_actors r JOIN actors a ON a.id=r.actor_id WHERE r.movie_id=m.id AND a.name_key LIKE ? ESCAPE '\\')")
            params.append(like(actor))
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        order = {"rating": "m.rating_kp DESC, m.title_key", "year": "m.year DESC, m.title_key", "title": "m.title_key"}[sort]
        with self.connection() as db:
            total = db.execute("SELECT COUNT(*) FROM movies m" + where, params).fetchone()[0]
            rows = db.execute("SELECT m.data_json FROM movies m" + where + " ORDER BY " + order + ", m.id LIMIT ? OFFSET ?", [*params, limit, offset]).fetchall()
            return {"total": total, "limit": limit, "offset": offset, "items": [json.loads(row[0]) for row in rows]}

    def genres(self):
        with self.connection() as db:
            return [dict(row) for row in db.execute("SELECT g.name, COUNT(*) AS movie_count FROM genres g JOIN movie_genres r ON r.genre_id=g.id GROUP BY g.id ORDER BY g.name_key")]


def hash_password(password):
    if not isinstance(password, str) or len(password) < 8:
        raise ValueError("Пароль должен содержать не менее 8 символов")
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), PASSWORD_ITERATIONS).hex()
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt}${digest}"


def verify_password(password, encoded):
    if not isinstance(password, str):
        return False
    try:
        method, iterations, salt, expected = encoded.split("$")
        if method != "pbkdf2_sha256" or not 1 <= int(iterations) <= 2_000_000:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), int(iterations)).hex()
        return hmac.compare_digest(actual, expected)
    except (AttributeError, ValueError):
        return False


def public_user(row):
    return {key: row[key] for key in ("id", "source_id", "username", "email", "display_name", "avatar_url", "bio", "created_at", "updated_at")}


class UserDatabase(SQLiteDatabase):
    def __init__(self, directory=DEFAULT_DATABASE_DIR):
        super().__init__(directory, "users")

    def import_users(self, users, *, allow_update=True):
        if not isinstance(users, list):
            raise ValueError("Ожидается массив пользователей")
        result = []
        with self.connection() as db:
            for user in users:
                if not isinstance(user, dict):
                    raise ValueError("Каждый пользователь должен быть объектом JSON")
                username = str(user.get("username") or "").strip()
                email = str(user.get("email") or "").strip()
                if not re.fullmatch(r"[\w.-]{2,50}", username) or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
                    raise ValueError("Нужны username (2–50 букв, цифр, _, . или -) и корректный email")
                source_id = str(user["id"]) if user.get("id") is not None else None
                existing = db.execute("SELECT * FROM users WHERE email_key=? OR username_key=? OR source_id=?", (normalize(email), normalize(username), source_id)).fetchall()
                if len(existing) > 1:
                    raise ValueError("ID, email и username относятся к разным пользователям")
                previous = existing[0] if existing else None
                if previous and not allow_update:
                    raise ValueError("Пользователь с таким username или email уже существует")
                # A different email must not silently take over an existing username.
                if previous and normalize(email) != previous["email_key"] and (source_id is None or source_id != previous["source_id"]):
                    raise ValueError("Этот username уже занят")
                password_hash = hash_password(user["password"]) if "password" in user else previous["password_hash"] if previous else None
                if password_hash is None:
                    raise ValueError("Для нового пользователя нужен password")
                fields = {
                    "source_id": source_id if source_id is not None else previous["source_id"] if previous else None,
                    "username": username, "username_key": normalize(username), "email": email, "email_key": normalize(email),
                    "display_name": str(user.get("display_name", previous["display_name"] if previous else username)),
                    "avatar_url": str(user.get("avatar_url", previous["avatar_url"] if previous else "")),
                    "bio": str(user.get("bio", previous["bio"] if previous else "")), "password_hash": password_hash,
                }
                if previous:
                    updates = ", ".join(f"{key}=?" for key in fields)
                    db.execute(f"UPDATE users SET {updates}, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id=?", [*fields.values(), previous["id"]])
                    user_id = previous["id"]
                else:
                    columns = ", ".join(fields)
                    values = ", ".join("?" for _ in fields)
                    user_id = db.execute(f"INSERT INTO users ({columns}) VALUES ({values})", tuple(fields.values())).lastrowid
                result.append(public_user(db.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()))
        return result

    def create_user(self, username, email, password, **profile):
        return self.import_users([{**profile, "username": username, "email": email, "password": password}], allow_update=False)[0]

    def authenticate(self, login, password):
        with self.connection() as db:
            row = db.execute("SELECT * FROM users WHERE email_key=? OR username_key=?", (normalize(login), normalize(login))).fetchone()
            return public_user(row) if row and verify_password(password, row["password_hash"]) else None


def database_dir_for_output(output_dir):
    output = Path(output_dir).resolve()
    return DEFAULT_DATABASE_DIR if output == DEFAULT_SOURCE_DIR else output / "база данных"


def sync_movies(movies, output_dir):
    directory = database_dir_for_output(output_dir)
    UserDatabase(directory)
    return MovieDatabase(directory).import_movies(movies, source_dir=output_dir)


def import_movie_source(source, directory=DEFAULT_DATABASE_DIR):
    source = Path(source).resolve()
    if source.is_dir():
        try:
            from .render import load_movies
        except ImportError:
            from render import load_movies
        movies = load_movies(source)
        folder = source
    else:
        data = json.loads(source.read_text(encoding="utf-8-sig"))
        movies = data if isinstance(data, list) else [data]
        folder = source.parent
    UserDatabase(directory)
    return MovieDatabase(directory).import_movies(movies, source_dir=folder, source_path=source if source.is_file() else None)


def main(argv=None):
    parser = argparse.ArgumentParser(description="KinoDrop: базы пользователей и фильмов SQLite")
    parser.add_argument("--database-dir", type=Path, default=DEFAULT_DATABASE_DIR)
    commands = parser.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init", help="Создать обе базы и импортировать сохранённые фильмы")
    init.add_argument("--source", type=Path, default=DEFAULT_SOURCE_DIR)
    importer = commands.add_parser("import", help="Импортировать JSON или папку фильмов")
    importer.add_argument("source", type=Path)
    users = commands.add_parser("import-users", help="Импортировать JSON пользователей")
    users.add_argument("source", type=Path)
    commands.add_parser("genres", help="Жанры и количество фильмов")
    search = commands.add_parser("search", help="Поиск и фильтрация фильмов")
    search.add_argument("--query", "-q", default="")
    search.add_argument("--genre", action="append", default=[])
    for field in ("country", "director", "actor", "topic"):
        search.add_argument("--" + field, default="")
    for field in ("year", "year-from", "year-to"):
        search.add_argument("--" + field, type=int)
    search.add_argument("--min-rating", type=float)
    search.add_argument("--sort", choices=["rating", "year", "title"], default="rating")
    search.add_argument("--limit", type=int, default=50)
    search.add_argument("--offset", type=int, default=0)
    args = parser.parse_args(argv)
    try:
        if args.command in {"init", "import"}:
            result = {"imported_movies": import_movie_source(args.source, args.database_dir), "database_dir": str(args.database_dir.resolve())}
        elif args.command == "import-users":
            data = json.loads(args.source.read_text(encoding="utf-8-sig"))
            result = {"imported_users": len(UserDatabase(args.database_dir).import_users(data if isinstance(data, list) else [data]))}
        elif args.command == "genres":
            result = MovieDatabase(args.database_dir).genres()
        else:
            options = vars(args).copy()
            for key in ("command", "database_dir", "query", "genre"):
                options.pop(key)
            result = MovieDatabase(args.database_dir).search(args.query, genres=args.genre, **options)
    except (ValueError, OSError, sqlite3.Error) as error:
        parser.exit(1, f"Ошибка базы данных: {error}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    import sys
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    main()
