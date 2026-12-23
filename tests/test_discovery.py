"""Check discovery against an isolated database and a simulated TMDb collection."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from config import database, library, sagas


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        location = Path(tmp.name)
        self.enterContext(patch.multiple(database, DB=location/'test.db', DATA=location))
        database.setup()
        database.save_setting('tmdb_key', 'test')

    def scan(self):
        responses = [
            {'movie_results':[{'id':10}]},
            {'belongs_to_collection':{'id':123, 'name':'Original'}},
            {'parts':[{'title':'One', 'id':10}, {'title':'Two', 'id':20}]}
        ]
        with patch.object(sagas, 'external_json', side_effect=responses):
            self.assertEqual(sagas.saga_scan_tmdb()['errors'], [])

    def test_scan_keeps_changes(self):
        library.add_movie({'title':'One', 'imdb_id':'tt1234567'})
        self.scan()
        key = 'tmdb:123'
        sagas.saga_rename(key, 'Favoritos')
        sagas.saga_remove_part(key, 'tmdb:20')
        sagas.saga_add_part(key, 'Three')
        self.scan()
        folder = sagas.get_saga(key)
        self.assertEqual(folder['name'], 'Favoritos')
        self.assertEqual([p['title'] for p in folder['parts']], ['One', 'Three'])
        sagas.saga_delete(key)
        self.scan()
        self.assertEqual(sagas.saga_list(), [])
        self.assertEqual(len(library.all_movies()), 1)
