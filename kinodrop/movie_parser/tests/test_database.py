import copy
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from movie_parser.database import MovieDatabase, UserDatabase, import_movie_source, sync_movies
from movie_parser import render


class MovieDatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.folder = Path(self.temp.name)
        self.database_dir = self.folder / "db"
        self.db = MovieDatabase(self.database_dir)
        self.movie = {
            "id": "101", "title": "Зелёная миля", "original_title": "The Green Mile",
            "year": "1999", "genre": "Драма, Фэнтези, драма", "country": "США",
            "director": "Фрэнк Дарабонт", "ratingKP": "8,9", "ratingSite": "8.5",
            "duration": "3 ч 9 мин", "actors": [["Том Хэнкс", "9144"]],
            "topics": [{"id": "friendship", "label": "Дружба"}],
            "awards": [{"name": "Оскар", "year": "2000"}],
            "gallery": ["assets/frame.jpg"], "custom_field": {"preserve": True},
        }
        self.other = {"id": "102", "title": "Другой фильм", "year": "2014", "genre": "Фантастика", "ratingKP": "7.2"}

    def tearDown(self):
        self.temp.cleanup()

    def test_new_and_reparsed_films_preserve_shared_actor_filmography(self):
        second = {**self.other, "actors": [{"id": "9144", "name": "Том Хэнкс"}]}
        self.db.import_movies([self.movie])
        self.db.import_movies([second])
        films = self.db.filmographies()["9144"]["films"]
        self.assertEqual([film["id"] for film in films], ["102", "101"])
        self.db.import_movies([{**second, "title": "Обновлённое название"}])
        self.assertEqual(len(self.db.filmographies()["9144"]["films"]), 2)
        with self.db.connection() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM actors WHERE kinopoisk_id='9144'").fetchone()[0], 1)
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
        # Updating one cast must leave the actor's other film association intact.
        self.db.import_movies([{**second, "actors": []}])
        self.assertEqual([film["id"] for film in self.db.filmographies()["9144"]["films"]], ["101"])

    def test_director_filmography_uses_person_id(self):
        self.db.import_movies([{**self.movie, "director_id": "100"}, {**self.other, "director_id": "100", "director": self.movie["director"]}])
        self.assertEqual([film["id"] for film in self.db.filmographies()["100"]["directedFilms"]], ["102", "101"])

    def test_import_preserves_full_json_and_normalizes_search_fields(self):
        self.db.import_movies([self.movie, self.other])
        self.assertEqual(self.db.get("101"), self.movie)
        with self.db.connection() as conn:
            row = conn.execute("SELECT year, duration_minutes, rating_kp FROM movies WHERE id='101'").fetchone()
            self.assertEqual(tuple(row), (1999, 189, 8.9))
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM movie_genres WHERE movie_id='101'").fetchone()[0], 2)
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(self.db.search("ЗЕЛЕНАЯ МИЛЯ")["items"], [self.movie])
        self.assertEqual(self.db.search("green mile")["items"], [self.movie])
        self.assertEqual(self.db.search(genres=["ДРАМА", "фэнтези"], country="сша", topic="ДРУЖБА", year=1999, min_rating=8, director="ДАРАБОНТ", actor="хЭнКс")["total"], 1)
        self.assertEqual(self.db.search(year_from=2000, year_to=2020)["items"], [self.other])

    def test_repeat_import_updates_in_place_and_replaces_relations(self):
        self.db.import_movies([self.movie, self.other])
        updated = {**self.movie, "genre": "Комедия", "country": "Канада", "actors": [], "topics": []}
        self.db.import_movies([updated, updated])
        self.assertEqual(self.db.search()["total"], 2)
        self.assertEqual(self.db.search(genres="Драма")["total"], 0)
        self.assertEqual(self.db.search(actor="Хэнкс")["total"], 0)
        self.assertEqual(self.db.search(country="США")["total"], 0)
        self.assertEqual(self.db.search(topic="Дружба")["total"], 0)
        self.assertEqual(self.db.get("101"), updated)
        self.assertEqual(self.db.genres(), [{"name": "Комедия", "movie_count": 1}, {"name": "Фантастика", "movie_count": 1}])

    def test_invalid_record_rolls_back_whole_batch(self):
        self.db.import_movies([self.movie])
        with self.assertRaises(ValueError):
            self.db.import_movies([{**self.movie, "title": "Не должно сохраниться"}, {"id": "oops", "title": "Bad"}])
        self.assertEqual(self.db.get("101"), self.movie)
        invalid = {**self.other, "ratingKP": "11"}
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.import_movies([self.other, invalid])
        self.assertIsNone(self.db.get("102"))

    def test_individual_json_overrides_catalog_and_import_creates_both_databases(self):
        (self.folder / "movies.json").write_text(json.dumps([self.movie, self.other]), encoding="utf-8")
        edited = {**self.movie, "title": "Из индивидуального JSON"}
        (self.folder / "film_101.json").write_text("\ufeff" + json.dumps(edited), encoding="utf-8")
        self.assertEqual(import_movie_source(self.folder, self.database_dir), 2)
        self.assertEqual(self.db.get("101"), edited)
        self.assertTrue((self.database_dir / "users.sqlite3").is_file())
        with self.db.connection() as conn:
            self.assertEqual(Path(conn.execute("SELECT source_path FROM movies WHERE id='101'").fetchone()[0]), self.folder / "film_101.json")

    def test_search_escapes_sql_and_like_wildcards_and_paginates(self):
        self.db.import_movies([self.movie, self.other])
        for query in ("%", "_", "' OR 1=1 --", "\\"):
            self.assertEqual(self.db.search(query)["total"], 0)
        self.assertEqual(self.db.search(limit=1, offset=1)["items"], [self.other])
        self.assertEqual(self.db.search(sort="year")["items"], [self.other, self.movie])
        for options in ({"sort": "DROP TABLE movies"}, {"limit": 0}, {"limit": 501}, {"offset": -1}):
            with self.assertRaises(ValueError):
                self.db.search(**options)

    def test_parser_save_syncs_database_and_keeps_user_records(self):
        render.save_movies([self.movie], self.folder)
        directory = self.folder / "база данных"
        user_db = UserDatabase(directory)
        user = user_db.create_user("viewer", "viewer@example.com", "test-password-123")
        render.save_movies([self.movie, self.other], self.folder)
        self.assertEqual(MovieDatabase(directory).search()["total"], 2)
        self.assertEqual(user_db.authenticate("viewer", "test-password-123")["id"], user["id"])
        self.assertEqual(sync_movies([self.other], self.folder), 1)

    def test_cli_works_from_another_directory_and_single_file_imports(self):
        source = self.folder / "single.json"
        source.write_text(json.dumps(self.movie), encoding="utf-8")
        script = render.PROJECT_DIR / "movie_parser/database.py"
        base = [sys.executable, str(script), "--database-dir", str(self.database_dir)]
        imported = subprocess.run([*base, "import", str(source)], cwd=self.folder, capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(imported.returncode, 0, imported.stderr)
        with self.db.connection() as conn:
            self.assertEqual(Path(conn.execute("SELECT source_path FROM movies WHERE id='101'").fetchone()[0]), source)
        found = subprocess.run([*base, "search", "--genre", "ДРАМА", "--actor", "ХЭНКС"], cwd=self.folder, capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(found.returncode, 0, found.stderr)
        self.assertEqual(json.loads(found.stdout)["total"], 1)


class UserDatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=render.PROJECT_DIR)
        self.db = UserDatabase(Path(self.temp.name))
        self.user = {"id": "source-1", "username": "Зритель", "email": "viewer@example.com", "display_name": "Анна", "password": "test-password-123"}

    def tearDown(self):
        self.temp.cleanup()

    def test_password_is_hashed_and_authentication_is_case_insensitive(self):
        result = self.db.import_users([self.user])[0]
        self.assertNotIn("password", result)
        self.assertNotIn("password_hash", result)
        self.assertEqual(self.db.authenticate("ЗРИТЕЛЬ", self.user["password"])["id"], result["id"])
        self.assertEqual(self.db.authenticate("VIEWER@EXAMPLE.COM", self.user["password"])["id"], result["id"])
        self.assertIsNone(self.db.authenticate("Зритель", "wrong-password"))
        self.assertIsNone(self.db.authenticate("unknown", self.user["password"]))
        with self.db.connection() as conn:
            encoded = conn.execute("SELECT password_hash FROM users").fetchone()[0]
            self.assertTrue(encoded.startswith("pbkdf2_sha256$"))
            self.assertNotIn(self.user["password"], encoded)

    def test_reimport_updates_profile_without_changing_id_or_password(self):
        created = self.db.import_users([self.user])[0]
        updated = copy.deepcopy(self.user)
        del updated["password"]
        updated["display_name"] = "Новое имя"
        result = self.db.import_users([updated])[0]
        self.assertEqual(result["id"], created["id"])
        self.assertEqual(result["display_name"], "Новое имя")
        self.assertIsNotNone(self.db.authenticate("Зритель", self.user["password"]))
        with self.db.connection() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0], 1)

    def test_new_registration_cannot_replace_existing_password_or_email(self):
        created = self.db.create_user("viewer", "viewer@example.com", self.user["password"])
        for username, email in [("VIEWER", "new@example.com"), ("VIEWER", "VIEWER@example.com"), ("newname", "viewer@example.com")]:
            with self.assertRaises(ValueError):
                self.db.create_user(username, email, "another-password")
        with self.assertRaises(ValueError):
            self.db.import_users([{"username": "viewer", "email": "new@example.com", "password": "another-password"}])
        self.assertEqual(self.db.authenticate("viewer", self.user["password"])["id"], created["id"])

    def test_invalid_user_rolls_back_batch_and_identity_conflicts_fail(self):
        with self.assertRaises(ValueError):
            self.db.import_users([self.user, {"username": "bad", "email": "broken", "password": "short"}])
        self.assertIsNone(self.db.authenticate("Зритель", self.user["password"]))
        self.db.import_users([self.user])
        self.db.create_user("another", "another@example.com", "test-password-456")
        with self.assertRaises(ValueError):
            self.db.import_users([{**self.user, "username": "another"}])
        for user in ({"username": "valid", "email": "valid@example.com"}, {"username": "valid", "email": "valid@example.com", "password": "short"}):
            with self.assertRaises(ValueError):
                self.db.import_users([user])


if __name__ == "__main__":
    unittest.main()
