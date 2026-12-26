"""导入星选 AI 本机获准样本。批次由采样日标识，文件名格式 YYYYMMDD.jsonl。"""
import argparse
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / 'local-data' / 'creators.sqlite3'
SAMPLE = ROOT / 'local-samples' / '20261225.jsonl'

SCHEMA = """
CREATE TABLE IF NOT EXISTS creators (
    id INTEGER PRIMARY KEY,
    author_id TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY,
    note_id TEXT NOT NULL UNIQUE,
    creator INTEGER NOT NULL REFERENCES creators(id),
    published_at INTEGER NOT NULL CHECK(published_at > 0)
);
CREATE INDEX IF NOT EXISTS notes_by_creator ON notes(creator, published_at DESC);
CREATE TABLE IF NOT EXISTS batches (
    sample_day TEXT PRIMARY KEY NOT NULL,
    imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS observations (
    note INTEGER NOT NULL REFERENCES notes(id),
    sample_day TEXT NOT NULL REFERENCES batches(sample_day),
    source TEXT NOT NULL,
    title TEXT,
    likes INTEGER CHECK(likes IS NULL OR likes >= 0),
    PRIMARY KEY (note, sample_day, source)
);
CREATE INDEX IF NOT EXISTS obs_by_day ON observations(sample_day, source);
PRAGMA user_version = 1;
"""


def connect(path=DB, *, readonly=False):
    if readonly:
        db = sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)
        db.execute('PRAGMA query_only = ON')
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(path)
    db.execute('PRAGMA foreign_keys = ON')
    db.row_factory = sqlite3.Row
    version = db.execute('PRAGMA user_version').fetchone()[0]
    if version != 1 and (readonly or version != 0 or db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table'").fetchone()):
        db.close()
        raise ValueError('数据库版本不符，未改动原表')
    return db


def counts(db):
    return tuple(db.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0]
                 for table in ('creators', 'notes', 'observations'))


def parse_line(line):
    try:
        row = json.loads(line)
    except json.JSONDecodeError:
        raise ValueError('JSON 格式无效') from None
    if not isinstance(row, dict):
        raise ValueError('每行需要一个对象')
    for key in ('source', 'author_id', 'note_id'):
        if not isinstance(row.get(key), str) or not row[key].strip():
            raise ValueError(key + ' 缺失或格式无效')
        row[key] = row[key].strip()
    if type(row.get('time')) is not int or not 0 < row['time'] < 10**10:
        raise ValueError('time 需要 Unix 秒时间戳')
    likes, title = row.get('likes'), row.get('title')
    if likes is not None and (type(likes) is not int or not 0 <= likes <= 2**63-1):
        raise ValueError('likes 应为非负整数或空值')
    if title is not None and not isinstance(title, str):
        raise ValueError('title 应为文字或空值')
    row['title'] = (title or '').strip() or None
    return row


def insert_record(db, day, row):
    db.execute('INSERT INTO creators(author_id) VALUES (?) ON CONFLICT DO NOTHING',
               (row['author_id'],))
    creator = db.execute('SELECT id FROM creators WHERE author_id=?',
                         (row['author_id'],)).fetchone()[0]
    db.execute('''INSERT INTO notes(note_id, creator, published_at) VALUES (?,?,?)
                  ON CONFLICT(note_id) DO NOTHING''', (row['note_id'], creator, row['time']))
    note, owner, published = db.execute(
        'SELECT id, creator, published_at FROM notes WHERE note_id=?', (row['note_id'],)
    ).fetchone()
    if (owner, published) != (creator, row['time']):
        raise ValueError('同一笔记的作者或发布时间冲突')
    key = (note, day, row['source'])
    metrics = (row['title'], row.get('likes'))
    previous = db.execute('''SELECT title, likes FROM observations
                             WHERE note=? AND sample_day=? AND source=?''', key).fetchone()
    if previous is None:
        db.execute('INSERT INTO observations(note,sample_day,source,title,likes) VALUES (?,?,?,?,?)',
                   key + metrics)
    elif tuple(previous) != metrics:
        raise ValueError('同日同来源的观察值冲突，请核对采样批次')
    return previous is None


def ingest(sample=SAMPLE, path=DB, *, preview=False):
    """预览在内存副本运行，正式导入每个文件使用一个事务。"""
    if not sample.stem.isdigit() or len(sample.stem) != 8:
        raise ValueError('文件名请使用采样日 YYYYMMDD.jsonl')
    day = datetime.strptime(sample.stem, '%Y%m%d').date().isoformat()
    with sample.open(encoding='utf-8-sig') as lines, closing(
            sqlite3.connect(':memory:') if preview else connect(path)) as db:
        if preview and path.exists():
            with closing(connect(path, readonly=True)) as src:
                src.backup(db)
        db.execute('PRAGMA foreign_keys=ON')
        if db.execute('PRAGMA user_version').fetchone()[0] == 0:
            db.executescript(SCHEMA)
        with db:
            db.execute('BEGIN IMMEDIATE')
            before = counts(db)
            db.execute('INSERT INTO batches(sample_day) VALUES (?) ON CONFLICT DO NOTHING', (day,))
            rows = duplicates = 0
            for number, line in enumerate(lines, 1):
                if not line.strip():
                    continue
                try:
                    added = insert_record(db, day, parse_line(line))
                except ValueError as exc:
                    raise ValueError(f'第 {number} 行，{exc}。整批未写入') from None
                rows += 1
                duplicates += int(not added)
            if not rows:
                raise ValueError('文件没有记录，未导入')
            after = counts(db)
            delta = tuple(a-b for a,b in zip(after,before))
        return rows, duplicates, delta, after


def check(path=DB):
    with closing(connect(path, readonly=True)) as db:
        if (db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or
                db.execute('PRAGMA foreign_key_check').fetchone() is not None):
            raise ValueError('结构或关联检查未通过')
        return counts(db)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description='小红书本地样本库')
    cli.add_argument('action', choices=['preview', 'import', 'check'])
    cli.add_argument('sample', type=Path, default=SAMPLE, nargs='?')
    args = cli.parse_args()
    try:
        if args.action == 'check':
            total = check()
            print('数据库完整性及外键检查通过')
        else:
            n, repeat, new, total = ingest(args.sample, preview=args.action == 'preview')
            print('预览，不写入' if args.action == 'preview' else '导入完成',
                  f'共 {n} 行，重复 {repeat} 行')
            print('新增作者 {} 位，作品 {} 篇，观察 {} 条'.format(*new))
        print('合计作者 {} 位，作品 {} 篇，观察 {} 条'.format(*total))
    except (OSError, ValueError, sqlite3.Error) as error:
        cli.exit(1, f'操作失败，{error}\n')
