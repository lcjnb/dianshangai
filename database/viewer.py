"""按需从 SQLite 生成仅在本机使用的只读页面，无须常驻服务。"""
import argparse
import json
import webbrowser
from contextlib import closing
from pathlib import Path
from tempfile import NamedTemporaryFile

from store import DB, check, connect

HERE = Path(__file__).resolve().parent


def snapshot(path=DB):
    # 对外仅返回内部代号，不带平台 ID。北京时间用于展示，原始时间戳留在库内。
    with closing(connect(path, readonly=True)) as db:
        rows = db.execute("""
            SELECT n.creator, n.id, datetime(n.published_at,'unixepoch','+8 hours'),
                   o.sample_day, o.source, o.title, o.likes
              FROM notes n JOIN observations o ON o.note=n.id
             ORDER BY n.published_at DESC, n.id, o.sample_day DESC, o.source
        """)
        notes = {}
        for creator, key, published, day, source, title, likes in rows:
            item = notes.setdefault(key, dict(author=f'R{creator:03d}', code=f'N{key:03d}',
                                               published=published[:16], observations=[]))
            item['observations'].append(dict(day=day, source=source, title=title, likes=likes))
        return list(notes.values())


def render(path=DB):
    data = json.dumps(snapshot(path), ensure_ascii=False).replace('<', r'\u003c')
    return (HERE / 'library.html').read_text('utf-8').replace('/*DATABASE*/', data).encode()


def refresh(path=DB):
    check(path)
    content = render(path)
    output = path.with_name('library.html')
    with NamedTemporaryFile(dir=output.parent, delete=False) as tmp:
        tmp.write(content)
    Path(tmp.name).replace(output)
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    output = refresh()
    print(output)
    if args.open:
        webbrowser.open(output.as_uri())
