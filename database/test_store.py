import json
import sqlite3
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from store import check, connect, ingest
from viewer import refresh, snapshot


class LocalLibraryTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.path = self.folder / 'library.sqlite3'
        self.row = dict(author_id='author-private-id', note_id='note-private-id', time=1788888888,
                        source='search', title='主卫改造', likes=0)

    def sample(self, *changes, day='20261225'):
        f = self.folder / (day + '.jsonl')
        f.write_text(''.join(json.dumps({**self.row, **c}) + '\n' for c in changes), 'utf-8')
        return f

    def test_preview_then_replay(self):
        f = self.sample({}, dict(source='recheck', likes=1), dict(note_id='second'))
        self.assertEqual(ingest(f, self.path, preview=True)[2], (1, 2, 3))
        self.assertFalse(self.path.exists())
        self.assertEqual(ingest(f, self.path)[3], (1, 2, 3))
        self.assertEqual(ingest(f, self.path)[1:3], (3, (0, 0, 0)))
        self.assertEqual(check(self.path), (1, 2, 3))
        self.assertEqual([len(r['observations']) for r in snapshot(self.path)], [2, 1])

    def test_later_batch_and_preview_existing(self):
        ingest(self.sample({}), self.path)
        later = self.sample(dict(likes=10, title='新标题'), day='20261226')
        self.assertEqual(ingest(later, self.path, preview=True)[2], (0, 0, 1))
        self.assertEqual(check(self.path), (1, 1, 1))
        ingest(later, self.path)
        obs = snapshot(self.path)[0]['observations']
        self.assertEqual([s['likes'] for s in obs], [10, 0])
        self.assertEqual([s['title'] for s in obs], ['新标题', '主卫改造'])

    def test_conflicts_roll_back_all_new_records(self):
        ingest(self.sample({}), self.path)
        for change in [dict(author_id='other'), dict(time=1788999999), dict(likes=2)]:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, '第 2 行'):
                ingest(self.sample(dict(note_id='new', author_id='new'), change), self.path)
            self.assertEqual(check(self.path), (1, 1, 1))

    def test_bad_input_leaves_no_batch(self):
        f = self.sample({})
        f.write_text(f.read_text() + 'invalid json', 'utf-8')
        with self.assertRaisesRegex(ValueError, '第 2 行'):
            ingest(f, self.path)
        for change in [dict(author_id=''), dict(time=True), dict(likes=-1), dict(note_id=None)]:
            with self.assertRaises(ValueError):
                ingest(self.sample(change), self.path)
        self.assertEqual(check(self.path), (0, 0, 0))
        with closing(connect(self.path, readonly=True)) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM batches').fetchone()[0], 0)

    def test_preserve_missing_values(self):
        ingest(self.sample(dict(title='  ', likes=None)), self.path)
        item = snapshot(self.path)[0]['observations'][0]
        self.assertIsNone(item['likes'])
        self.assertIsNone(item['title'])

    def test_read_only(self):
        ingest(self.sample({}), self.path)
        with closing(connect(self.path, readonly=True)) as db:
            with self.assertRaises(sqlite3.OperationalError):
                db.execute("INSERT INTO creators(author_id) VALUES ('other')")

    def test_view_hides_platform_ids_and_preserves_text(self):
        ingest(self.sample(dict(title='</script><img src=x>')), self.path)
        view = refresh(self.path).read_text('utf-8')
        self.assertNotIn(self.row['author_id'], view)
        self.assertNotIn(self.row['note_id'], view)
        self.assertNotIn('</script><img', view)
        self.assertIn(r'\u003c/script>', view)


if __name__ == '__main__':
    unittest.main()
