#!/usr/bin/env python3
"""本机文稿批注。只监听回环地址，正文与批注保存在独立数据目录。"""
import argparse
import base64
import copy
import fcntl
import datetime as dt
import errno
import hashlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
import threading
import time
import uuid
import webbrowser
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
LIMIT = 24 * 1024 * 1024
LOCK = threading.RLock()


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='milliseconds')


def text_length(text):
    # Browser Range offsets use UTF-16, including two positions for emoji.
    return len(text.encode('utf-16-le')) // 2


def text_slice(text, start, end):
    return text.encode('utf-16-le')[start * 2:end * 2].decode('utf-16-le')


def plain_md(s):
    return re.sub(r'\*\*(.*?)\*\*', r'\1', s).replace('`', '')


def markdown_blocks(text):
    blocks, table, row = [], 0, 0
    in_table = False
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line in ('<details>', '</details>'):
            continue
        kind, level = 'p', 0
        if line.startswith('|'):
            cells = [c.strip() for c in line.strip('|').split('|')]
            if all(re.fullmatch(r':?-+:?', c) for c in cells):
                continue
            if not in_table:
                table += 1
                row = 0
            for col, cell in enumerate(cells):
                blocks.append(dict(id='b' + str(len(blocks)), kind='cell', text=plain_md(cell),
                                   table=str(table), row=row, col=col))
            row += 1
            in_table = True
            continue
        in_table = False
        if line.startswith('<summary>'):
            kind, line = 'label', re.sub(r'</?summary>', '', line)
        elif re.match(r'^#{1,6}\s', line):
            head = re.match(r'^(#{1,6})\s+(.+)', line)
            level, line, kind = len(head[1]), head[2], 'h'
        elif line.startswith('>'):
            kind, line = 'quote', line.lstrip('> ').strip()
        elif line.startswith('【') and line.endswith('】'):
            kind = 'stage'
        elif line.startswith('**') and line.endswith('**'):
            kind = 'label'
        elif line.startswith('- '):
            line = '• ' + line[2:]
        if line:
            blocks.append(dict(id='b' + str(len(blocks)), kind=kind, text=plain_md(line), level=level))
    return blocks, []


def docx_blocks(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if sum(i.file_size for i in z.infolist()) > 80 * 1024 * 1024:
            raise ValueError('文档解压后过大，请分成较小的文件。')
        root = ET.fromstring(z.read('word/document.xml'))
        comments_xml = ET.fromstring(z.read('word/comments.xml')) if 'word/comments.xml' in z.namelist() else None
        styles = {}
        if 'word/styles.xml' in z.namelist():
            for st in ET.fromstring(z.read('word/styles.xml')).findall(W + 'style'):
                name = st.find(W + 'name')
                if name is not None:
                    styles[st.get(W + 'styleId')] = name.get(W + 'val', '')
        blocks, starts, ends = [], {}, {}
        body = root.find(W + 'body')

        def paragraph(p, cell=None):
            bid = 'b' + str(len(blocks))
            pieces = []
            for e in p.iter():
                tag = e.tag
                if tag == W + 'commentRangeStart':
                    starts[e.get(W + 'id')] = dict(blockId=bid, offset=sum(text_length(s) for s in pieces))
                elif tag == W + 'commentRangeEnd':
                    ends[e.get(W + 'id')] = dict(blockId=bid, offset=sum(text_length(s) for s in pieces))
                elif tag == W + 't':
                    pieces.append(e.text or '')
                elif tag == W + 'tab':
                    pieces.append('\t')
                elif tag == W + 'br':
                    pieces.append('\n')
            text = ''.join(pieces)
            ps = p.find(W + 'pPr/' + W + 'pStyle')
            style = styles.get(ps.get(W + 'val'), ps.get(W + 'val')) if ps is not None else ''
            kind, level = 'p', 0
            h = re.search(r'heading\s*([1-6])', style, re.I)
            if style.lower() == 'title':
                kind, level = 'h', 1
            elif h:
                kind, level = 'h', min(6, int(h[1]) + 1)
            elif style in ('Evidence',):
                kind = 'quote'
            elif style in ('Stage',):
                kind = 'stage'
            elif style in ('Record Label', 'Evidence Heading'):
                kind = 'label'
            item = dict(id=bid, kind=kind, text=text, level=level)
            if cell:
                item.update(cell)
            # Empty anchored paragraphs keep their position, including comments spanning paragraphs.
            if text or any(v['blockId'] == bid for v in list(starts.values()) + list(ends.values())):
                blocks.append(item)

        table_no = 0
        for child in body:
            if child.tag == W + 'p':
                paragraph(child)
            elif child.tag == W + 'tbl':
                table_no += 1
                for ri, tr in enumerate(child.findall(W + 'tr')):
                    for ci, tc in enumerate(tr.findall(W + 'tc')):
                        for p in tc.findall(W + 'p'):
                            paragraph(p, dict(kind='cell', table=str(table_no), row=ri, col=ci))
        index = {b['id']: i for i, b in enumerate(blocks)}
        comments = []
        if comments_xml is not None:
            for c in comments_xml.findall(W + 'comment'):
                cid = c.get(W + 'id')
                a, b = starts.get(cid), ends.get(cid)
                if not a or not b or a['blockId'] not in index or b['blockId'] not in index:
                    continue
                text = '\n'.join(''.join(e.text or '' for e in p.iter(W + 't')) for p in c.findall(W + 'p'))
                first, last = index[a['blockId']], index[b['blockId']]
                quote = '\n'.join(text_slice(x['text'], a['offset'] if i == first else 0, b['offset'] if i == last else text_length(x['text']))
                                  for i, x in enumerate(blocks) if first <= i <= last)
                comments.append(dict(id='word-' + cid, anchor=dict(start=a, end=b, quote=quote), text=text,
                                     author=c.get(W + 'author', '作者'), createdAt=c.get(W + 'date') or now(),
                                     updatedAt=c.get(W + 'date') or now(), resolved=False, replies=[]))
    return blocks, comments


def make_document(name, data):
    suffix = Path(name).suffix.lower()
    if suffix == '.docx':
        blocks, comments = docx_blocks(data)
    elif suffix == '.md':
        blocks, comments = markdown_blocks(data.decode('utf-8-sig'))
    elif suffix == '.txt':
        blocks = [dict(id='b' + str(i), kind='p', text=line) for i, line in enumerate(data.decode('utf-8-sig').splitlines()) if line.strip()]
        comments = []
    else:
        raise ValueError('请选择 Word（.docx）、Markdown 或纯文本文件。')
    if not blocks or not any(b['text'].strip() for b in blocks):
        raise ValueError('没有读到正文，请确认文档内容。')
    return dict(id=uuid.uuid4().hex, title=re.sub(r'^\d{2}\s+', '', Path(name).stem), sourceName=Path(name).name,
                createdAt=now(), blocks=blocks, comments=comments)


class Store:
    def __init__(self, folder, seed=True):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / '工作台.json'
        self.previous_backup = None
        if self.path.exists():
            self.data = json.loads(self.path.read_text('utf-8'))
        else:
            self.data = dict(schema=1, revision=0, documents=[])
            if seed:
                seeds = ROOT / '初始文稿'
                for file in sorted(seeds.glob('*')):
                    if file.suffix in ('.md', '.docx', '.txt'):
                        self.data['documents'].append(make_document(file.name, file.read_bytes()))
            self.save()

    def save(self):
        self.data['revision'] += 1
        payload = json.dumps(self.data, ensure_ascii=False, indent=2).encode('utf-8')
        if self.path.exists():
            minute = dt.datetime.now().strftime('%Y%m%d-%H%M')
            if self.previous_backup != minute:
                backup = self.folder / '自动备份'
                backup.mkdir(exist_ok=True)
                (backup / (minute + '.json')).write_bytes(self.path.read_bytes())
                for old in sorted(backup.glob('*.json'))[:-40]:
                    old.unlink()
                self.previous_backup = minute
        fd, temp = tempfile.mkstemp(prefix='.保存-', dir=str(self.folder))
        try:
            with os.fdopen(fd, 'wb') as f:
                f.write(payload)
                f.flush()
                os.fsync(f.fileno())
            os.replace(temp, self.path)
        finally:
            if os.path.exists(temp):
                os.unlink(temp)

    def doc(self, did):
        return next((d for d in self.data['documents'] if d['id'] == did), None)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def answer(self, data, status=200, content='application/json; charset=utf-8'):
        raw = json.dumps(data, ensure_ascii=False).encode() if isinstance(data, (dict, list)) else data
        self.send_response(status)
        self.send_header('Content-Type', content)
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(raw)

    def allowed(self, mutation=False):
        valid = {'127.0.0.1:' + str(self.server.server_port), 'localhost:' + str(self.server.server_port)}
        if self.headers.get('Host') not in valid:
            self.answer(dict(error='地址不受支持。'), 403)
            return False
        if mutation and self.headers.get('Origin') not in {'http://' + h for h in valid}:
            self.answer(dict(error='请从批注台页面保存。'), 403)
            return False
        return True

    def do_GET(self):
        if not self.allowed():
            return
        route = self.path.split('?')[0]
        if route == '/api/health':
            return self.answer(dict(app='local-manuscript-comments', version=1))
        if route == '/api/state':
            with LOCK:
                return self.answer(self.server.store.data)
        assets = {'/': ('index.html', 'text/html'), '/app.js': ('app.js', 'text/javascript'),
                  '/style.css': ('style.css', 'text/css'), '/icon.svg': ('icon.svg', 'image/svg+xml')}
        if route in assets:
            filename, mime = assets[route]
            return self.answer((ROOT / filename).read_bytes(), content=mime + '; charset=utf-8')
        self.answer(dict(error='没有这个页面。'), 404)

    def do_POST(self):
        if not self.allowed(mutation=True):
            return
        try:
            size = int(self.headers.get('Content-Length', 0))
            if not 0 < size <= LIMIT:
                return self.answer(dict(error='文件过大，请使用小于16 MB的文稿。'), 413)
            body = json.loads(self.rfile.read(size))
            with LOCK:
                store = self.server.store
                before = copy.deepcopy(store.data)
                try:
                    if self.path == '/api/import':
                        raw = base64.b64decode(body['data'], validate=True)
                        doc = make_document(Path(body['name']).name, raw)
                        store.data['documents'].insert(0, doc)
                        store.save()
                        return self.answer(doc)
                    if self.path == '/api/comments':
                        touched = set()
                        for change in body.get('changes', []):
                            doc = store.doc(change['docId'])
                            if not doc:
                                raise ValueError('找不到原文，批注暂存在浏览器中，请重新打开文稿。')
                            cid = change['id']
                            if change['action'] == 'delete':
                                doc['comments'] = [c for c in doc['comments'] if c['id'] != cid]
                            else:
                                comment = change['comment']
                                if comment['id'] != cid or not isinstance(comment['text'], str):
                                    raise ValueError('批注内容不完整。')
                                blockmap = {b['id']: b for b in doc['blocks']}
                                anchor = comment['anchor']
                                for edge in (anchor['start'], anchor['end']):
                                    if edge['blockId'] not in blockmap or not 0 <= edge['offset'] <= text_length(blockmap[edge['blockId']]['text']):
                                        raise ValueError('批注位置与原文不匹配，原批注没有被覆盖。')
                                old = next((i for i, c in enumerate(doc['comments']) if c['id'] == cid), None)
                                if old is None:
                                    doc['comments'].append(comment)
                                else:
                                    doc['comments'][old] = comment
                            touched.add(doc['id'])
                        store.save()
                        return self.answer(dict(revision=store.data['revision'], savedAt=now()))
                    if self.path == '/api/restore':
                        workspace = body['workspace']
                        if workspace.get('schema') != 1 or not isinstance(workspace.get('documents'), list):
                            raise ValueError('这不是批注台的备份文件。')
                        for incoming in workspace['documents']:
                            if not isinstance(incoming.get('id'), str) or not isinstance(incoming.get('title'), str):
                                raise ValueError('备份文稿名称或标识不完整。')
                            if not isinstance(incoming.get('blocks'), list) or not isinstance(incoming.get('comments'), list):
                                raise ValueError('备份文稿内容不完整。')
                            if not all(isinstance(b.get('id'), str) and isinstance(b.get('text'), str) for b in incoming['blocks']):
                                raise ValueError('备份正文格式不正确。')
                            bm = {b['id']: b for b in incoming['blocks']}
                            for c in incoming['comments']:
                                if not isinstance(c.get('id'), str) or not isinstance(c.get('text'), str):
                                    raise ValueError('备份批注内容不完整。')
                                for edge in (c['anchor']['start'], c['anchor']['end']):
                                    if edge['blockId'] not in bm or not 0 <= edge['offset'] <= text_length(bm[edge['blockId']]['text']):
                                        raise ValueError('备份批注位置与正文不匹配。')
                            existing = store.doc(incoming['id'])
                            if existing and existing['blocks'] == incoming['blocks']:
                                known = {c['id']: c for c in existing['comments']}
                                for c in incoming['comments']:
                                    if c['id'] not in known or c.get('updatedAt', '') > known[c['id']].get('updatedAt', ''):
                                        known[c['id']] = c
                                existing['comments'] = list(known.values())
                            else:
                                if existing:
                                    incoming['id'] = uuid.uuid4().hex
                                store.data['documents'].append(incoming)
                        store.save()
                        return self.answer(dict(restored=True))
                    return self.answer(dict(error='未知操作。'), 404)
                except Exception:
                    store.data = before
                    raise
        except (ValueError, KeyError, TypeError, zipfile.BadZipFile, ET.ParseError, UnicodeError) as e:
            self.answer(dict(error=str(e) or '无法读取文件，请确认格式。'), 400)
        except Exception:
            self.answer(dict(error='保存未成功，请保持页面打开后重试。'), 500)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=18132)
    ap.add_argument('--data-dir', type=Path, default=ROOT / '批注数据')
    ap.add_argument('--empty', action='store_true')
    ap.add_argument('--open-browser', action='store_true')
    args = ap.parse_args()
    args.data_dir.mkdir(parents=True, exist_ok=True)
    lock_file = open(args.data_dir / '.运行锁', 'a')
    try:
        fcntl.flock(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        if args.open_browser:
            for _ in range(20):
                address_file = args.data_dir / '.地址.json'
                if address_file.exists():
                    webbrowser.open(json.loads(address_file.read_text())['url'])
                    break
                time.sleep(.1)
        return
    store = Store(args.data_dir, not args.empty)
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    server.store = store
    address = 'http://127.0.0.1:' + str(server.server_port)
    (args.data_dir / '.地址.json').write_text(json.dumps(dict(url=address, pid=os.getpid())), 'utf-8')
    print('文稿批注台 ' + address, flush=True)
    if args.open_browser:
        threading.Timer(.4, lambda: webbrowser.open(address)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        lock_file.close()


if __name__ == '__main__':
    main()
