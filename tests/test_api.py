"""Smoke tests: no network API key and no real user database required."""
from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


SOURCE = Path(__file__).resolve().parents[1]


class CineDuoServer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix="cineduo-smoke-")
        cls.folder = Path(cls.tmp.name)
        for filename in ("app.py", "app.js", "draws.js", "draw-games.js", "draws.css", "index.html", "style.css", "favicon.svg"):
            shutil.copy2(SOURCE / filename, cls.folder / filename)
        shutil.copytree(SOURCE / "config", cls.folder / "config", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        env = os.environ.copy()
        env["CINEDUO_NO_BROWSER"] = "1"
        env["CINEDUO_QUIET"] = "1"
        cls.proc = subprocess.Popen(
            [sys.executable, "-u", "app.py", "--port", str(cls.port)],
            cwd=cls.folder, env=env,
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        )
        cls.base = f"http://127.0.0.1:{cls.port}"
        for _ in range(90):
            if cls.proc.poll() is not None:
                raise RuntimeError(f"CineDuo stopped during startup: {cls.proc.stderr.read().decode()}")
            try:
                with urlopen(cls.base + "/api/movies", timeout=0.3):
                    break
            except (URLError, TimeoutError):
                time.sleep(0.1)
        else:
            raise RuntimeError("CineDuo did not become available on localhost")

    @classmethod
    def tearDownClass(cls):
        if cls.proc.poll() is None:
            cls.proc.terminate()
            try:
                cls.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                cls.proc.kill()
                cls.proc.wait(timeout=5)
        cls.proc.stderr.close()
        cls.tmp.cleanup()

    @classmethod
    def request(cls, path, data=None, method=None):
        payload = None if data is None else json.dumps(data).encode("utf-8")
        req = Request(cls.base + path, data=payload, method=method,
                      headers={"Content-Type": "application/json"} if payload else {})
        try:
            with urlopen(req, timeout=8) as response:
                raw = response.read()
                return response.status, json.loads(raw) if response.headers.get_content_type() == "application/json" else raw
        except HTTPError as ex:
            return ex.code, json.loads(ex.read())

    def api(self, path, data=None, method=None):
        status, body = self.request(path, data, method)
        self.assertEqual(status, 200, body)
        return body


class CineDuoSmokeTests(CineDuoServer):
    def test_catalog_and_ranking_without_external_services(self):
        status, movies = self.request("/api/movies")
        self.assertEqual(status, 200)
        self.assertEqual(movies, [], "A fresh installation must not include personal movie data")

        status, first = self.request("/api/movies", {
            "title": "A Órfã", "year": "2009", "imdb_id": "tt1148204",
            "personal_rating": 8, "imdb_rating": "7.0", "metascore": "42",
            "content_type": "movie"
        })
        self.assertEqual(status, 200)
        self.assertEqual(first["personal_rating"], 8)
        first_id = first["id"]

        status, second = self.request("/api/movies", {
            "title": "Orphan: First Kill", "year": "2022",
            "personal_rating": 7, "content_type": "movie"
        })
        self.assertEqual(status, 200)

        status, _ = self.request("/api/top3", {"id": first_id, "action": "add"})
        self.assertEqual(status, 200)
        status, movie = self.request(f"/api/movies/{first_id}")
        self.assertEqual(movie["top3_position"], 1)

        status, _ = self.request(f"/api/movies/{first_id}", {"notes": "A personal note"}, "PATCH")
        self.assertEqual(status, 200)
        status, movie = self.request(f"/api/movies/{first_id}")
        self.assertEqual(movie["notes"], "A personal note")

        status, duplicates = self.request("/api/movies", {
            "title": "Another copy", "imdb_id": "tt1148204"})
        self.assertEqual(status, 400)
        self.assertIn("error", duplicates)

        status, _ = self.request("/api/actors/manual", {"movie_id": first_id, "name": "Isabelle Fuhrman"})
        self.assertEqual(status, 200)
        status, people = self.request("/api/actors")
        self.assertEqual(status, 200)
        self.assertIn("Isabelle Fuhrman", [person["name"] for person in people["artists"]])

        status, sagas = self.request("/api/sagas")
        self.assertEqual(status, 200)
        orphan = [s for s in sagas["sagas"] if "órfã" in s["name"].lower()]
        self.assertTrue(orphan, "The Orphan duology should still be detected")

        status, movies = self.request("/api/movies")
        self.assertEqual(len(movies), 2)
        status, backup = self.request("/api/export.json")
        self.assertEqual(status, 200)
        self.assertEqual(backup["format"], "CineDuo")
        self.assertEqual(len(backup["movies"]), 2)
        status, settings = self.request("/api/settings")
        self.assertFalse(settings["has_key"])
        self.assertFalse(settings["has_tmdb_key"])

    def test_frontend_assets(self):
        for path in ("/", "/app.js", "/draws.js", "/draw-games.js", "/draws.css", "/style.css", "/favicon.svg"):
            status, body = self.request(path)
            self.assertEqual(status, 200)
            self.assertGreater(len(body), 100)

    def test_partial_html_has_recovery_instructions(self):
        page = self.folder / 'index.html'
        original = page.read_bytes()
        try:
            page.write_bytes(original[:3700])
            with self.assertRaises(HTTPError) as error:
                urlopen(self.base + '/', timeout=4)
            with error.exception as response:
                self.assertEqual(response.code, 500)
                self.assertIn('index.html', response.read().decode())
            self.assertEqual(self.request('/api/export.json')[0], 200)
        finally:
            page.write_bytes(original)


class SagaApiTests(CineDuoServer):
    def folders(self):
        return {s['key']: s for s in self.api('/api/sagas')['sagas']}

    def test_customization_and_backup(self):
        spider = self.api('/api/movies', {'title':'Spider-Man: Brand New Day', 'year':'2026'})
        movie = self.api('/api/movies', {'title':'Extra', 'personal_rating':8, 'watched_on':'2026-12-31'})
        series = self.api('/api/movies', {'title':'Series', 'content_type':'series'})
        key = 'known:mcu'
        mcu = self.folders()[key]
        self.assertEqual(mcu['total'], 39)
        self.assertEqual(mcu['parts'][-2]['movie']['id'], spider['id'])
        last = mcu['parts'][-1]
        self.assertIn('Doomsday', last['title'])
        self.assertIsNone(last['movie'])
        self.api('/api/sagas', {'key':key, 'name':'Nossa Marvel'}, 'PATCH')
        self.api('/api/sagas/part', {'key':key, 'movie_id':movie['id'], 'after':mcu['parts'][-2]['part_key']})
        for duplicate in (movie, spider, series):
            status, _ = self.request('/api/sagas/part', {'key':key, 'movie_id':duplicate['id']})
            self.assertEqual(status, 400)
        self.assertEqual(self.folders()[key]['parts'][-2]['title'], 'Extra')
        self.api('/api/sagas/reorder', {'key':key, 'index':38, 'action':'down'})
        self.api('/api/sagas/part', {'key':key, 'part_key':mcu['parts'][0]['part_key']}, 'DELETE')
        self.api('/api/movies/'+str(movie['id']), {'title':'Extra editado'}, 'PATCH')
        self.api('/api/sagas', {'key':'known:spider-man-holland'}, 'DELETE')
        backup = self.api('/api/export.json')
        self.api('/api/import', {'filename':'backup.json', 'mode':'replace', 'content':json.dumps(backup)})
        folders = self.folders()
        self.assertNotIn('known:spider-man-holland', folders)
        restored = folders[key]
        self.assertEqual(restored['name'], 'Nossa Marvel')
        self.assertEqual(restored['total'], 39)
        self.assertEqual(restored['parts'][-2]['title'], last['title'])
        self.assertEqual(restored['parts'][-1]['movie']['title'], 'Extra editado')
        self.assertEqual(restored['movie_average'], 8)
        self.api('/api/sagas', {'key':key}, 'DELETE')
        self.assertNotIn(key, self.folders())
        movies = self.api('/api/movies')
        self.assertEqual(len(movies), 3)
        self.assertEqual(next(m for m in movies if m['title']=='Extra editado')['watched_on'], '2026-12-31')

    def test_manual_folder(self):
        key = self.api('/api/sagas', {'name':'Maratona'})['key']
        self.api('/api/sagas/part', {'key':key, 'title':'Próximo', 'year':'2027'})
        self.api('/api/sagas/part', {'key':key, 'title':'Primeiro', 'after':''})
        parts = self.folders()[key]['parts']
        self.assertEqual([p['title'] for p in parts], ['Primeiro', 'Próximo'])
        self.api('/api/sagas/part', {'key':key, 'part_key':parts[0]['part_key']}, 'DELETE')
        self.assertEqual(self.folders()[key]['total'], 1)
        self.api('/api/sagas', {'key':key}, 'DELETE')
        self.assertNotIn(key, self.folders())


class DrawApiTests(CineDuoServer):
    def test_saved_draws_and_ranking(self):
        for data in ([], {'name':' '}, {'name':'x'*101}):
            self.assertEqual(self.request('/api/draws', data)[0], 400)
        first = self.api('/api/draws', {'name':'Sábado'})
        second = self.api('/api/draws', {'name':'Domingo'})
        path = f"/api/draws/{first['id']}"
        other = f"/api/draws/{second['id']}"
        film = {'title':'Interestelar', 'imdb_id':'tt0816692', 'year':'2014'}
        self.api(path, film)
        self.api(other, film)
        for invalid in (film, {'title':'INTERESTELAR'}, {'title':'Série','type':'series'}, {'title':''}):
            self.assertEqual(self.request(path, invalid)[0], 400)
        self.assertEqual(self.api('/api/movies'), [])
        sunday, saturday = self.api('/api/draws')
        self.assertEqual(saturday['name'], 'Sábado')
        self.assertFalse(saturday['movies'][0]['watched'])
        movie_id = saturday['movies'][0]['id']
        self.api(f'{other}/movies/{movie_id}', method='DELETE')
        self.assertEqual(self.api('/api/draws')[0], sunday)
        self.api(f'{path}/movies/{movie_id}', method='DELETE')
        self.assertEqual(self.api('/api/draws')[1]['movies'], [])
        self.api('/api/movies', dict(film, title='Interstellar'))
        self.assertEqual(self.request(path, film)[0], 400)
        self.assertTrue(self.api('/api/draws')[0]['movies'][0]['watched'])
        self.api(other, method='DELETE')
        self.assertEqual(len(self.api('/api/movies')), 1)
        self.assertEqual(len(self.api('/api/draws')), 1)


class DrawBackupTests(CineDuoServer):
    def restore(self, doc, expected=200):
        status, body = self.request('/api/import', {
            'filename':'backup.json', 'mode':'replace', 'content':json.dumps(doc)})
        self.assertEqual(status, expected, body)

    def test_draw_only_full_and_legacy_restore(self):
        draw = self.api('/api/draws', {'name':'Filmes'})
        path = f"/api/draws/{draw['id']}"
        self.api(path, {'title':'Duna', 'year':2021})
        backup = self.api('/api/export.json')
        self.assertNotIn('watched', backup['draws'][0]['movies'][0])
        self.api(path, method='DELETE')
        self.api('/api/movies', {'title':'Já visto'})
        self.restore(backup)
        self.assertEqual(self.api('/api/movies')[0]['title'], 'Já visto')
        self.assertEqual(self.api('/api/draws')[0]['movies'][0]['title'], 'Duna')
        full = self.api('/api/export.json')
        self.api('/api/draws', {'name':'Outro'})
        self.restore(full)
        before = self.api('/api/draws')
        self.assertEqual(len(before), 1)
        self.restore(dict(full, draws=[{'name':'', 'movies':[]}]), 400)
        self.assertEqual(self.api('/api/draws'), before)
        del full['draws']
        self.restore(full)
        self.assertEqual(self.api('/api/draws'), before)


if __name__ == "__main__":
    unittest.main()
