"""运行本机试演工作台，底稿只读，修改按版本原子保存。"""
import argparse
import fcntl
import hashlib
import json
import mimetypes
import os
import secrets
import tempfile
import threading
import webbrowser
from scene_export import export
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

UI = Path(__file__).resolve().parent
PUBLIC = {'index.html', 'style.css', 'stage.js', 'app.js', 'editor.js', 'sets.js', 'sound.js'}
LIMIT = 8 * 1024 * 1024

def write_atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        except BaseException:
            temp.unlink(missing_ok=True)
            raise
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)

def validate(project, state):
    scenes = state['scenes']
    if not isinstance(scenes, list) or [s['id'] for s in scenes] != [s['id'] for s in project['scenes']]:
        raise ValueError('场次与底稿不匹配')
    ids = set()
    for scene in scenes:
        if not isinstance(scene['cues'], list) or not scene['cues']:
            raise ValueError('每幕至少需要一条台词')
        for cue in scene['cues']:
            if not isinstance(cue['id'], str) or not cue['id'] or cue['id'] in ids:
                raise ValueError('台词编号重复或无效')
            ids.add(cue['id'])
            if cue['kind'] not in ('speech','thought','action','record','choice') or not all(isinstance(cue[k],str) for k in ('text','speaker')):
                raise ValueError('台词格式有误')
    for scene in scenes:
        for cue in scene['cues']:
            if cue['kind']=='choice':
                routes=cue.get('choices',[])
                if not 2 <= len(routes) <= 3 or any(not isinstance(a.get('label'),str) or a.get('target') not in ids for a in routes):
                    raise ValueError('判断需有两到三个选项并指向有效镜头')
    if not isinstance(state['notes'], list):
        raise ValueError('批注格式有误')
    for note in state['notes']:
        if not isinstance(note['text'],str) or note['scene'] not in {s['id'] for s in scenes}:
            raise ValueError('批注缺少正文或场次')

class Workshop:
    def __init__(self, base, folder, media):
        self.project = json.loads(base.read_text())
        self.identity = hashlib.sha256(str(base.resolve()).encode()).hexdigest()[:20]
        self.state_path = folder/'工作台.json'
        self.backup = folder/'工作台.上次保存.json'
        self.mutex = threading.Lock()
        self.token = secrets.token_urlsafe(24)
        self.media = {}
        for key,a in self.project['assets'].items():
            if 'file' in a:
                path = (base.parent/a['file']).resolve()
                allowed = {'.wav'} if a.get('role')=='bgm' else {'.png','.jpg','.jpeg','.webp'}
                if not path.is_relative_to(media) or path.suffix.lower() not in allowed:
                    raise ValueError('素材路径或格式不正确')
                self.media[key] = path
        self.state = json.loads(self.state_path.read_text()) if self.state_path.exists() else dict(revision=0,scenes=self.project['scenes'],notes=[])
        for scene, seed_scene in zip(self.state['scenes'],self.project['scenes']):
            scene.setdefault('pov',seed_scene.get('pov',''))
            for cue in scene['cues']:
                cue['kind']={'narration':'action','still':'action','inspect':'record'}.get(cue['kind'],cue['kind'])
        validate(self.project,self.state)

    def save(self, new):
        with self.mutex:
            if new['revision'] != self.state['revision']:
                return None
            validate(self.project,new)
            updated = dict(revision=self.state['revision']+1,scenes=new['scenes'],notes=new['notes'])
            data = json.dumps(updated,ensure_ascii=False,indent=2).encode()
            if self.state_path.exists():
                write_atomic(self.backup,self.state_path.read_bytes())
            write_atomic(self.state_path,data)
            self.state=updated
            return updated['revision']

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self, data, mime, code=200):
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        try: self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError): pass
    def obj(self, data, code=200):
        self.reply(json.dumps(data,ensure_ascii=False).encode(),'application/json; charset=utf-8',code)
    def do_GET(self):
        app=self.server.app
        route=unquote(urlsplit(self.path).path)
        if self.headers.get('Host')!=self.server.authority: return self.obj({},403)
        if route=='/api/health': return self.obj(dict(project=app.identity))
        if route=='/api/project':
            with app.mutex:
                return self.obj(dict(project={k:v for k,v in app.project.items() if k!='scenes'},state=app.state,token=app.token))
        if route in ('/','/index.html'): route='/index.html'
        if route[1:] in PUBLIC: path=UI/route[1:]
        elif route.startswith('/art/') and route[5:] in app.media: path=app.media[route[5:]]
        else: return self.obj({},404)
        if not path.is_file(): return self.obj({},404)
        self.reply(path.read_bytes(),mimetypes.guess_type(path)[0] or 'application/octet-stream')
    def do_POST(self):
        app=self.server.app
        if self.path not in ('/api/save','/api/export/md','/api/export/docx'): return self.obj({},404)
        if self.headers.get('Host')!=self.server.authority or self.headers.get('Origin')!='http://'+self.server.authority or self.headers.get('X-Workshop')!=app.token:
            return self.obj({},403)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=LIMIT: return self.obj(dict(error='修改数据超出大小限制'),413)
            data=json.loads(self.rfile.read(size))
            if self.path.startswith('/api/export/'):
                fmt=self.path.rsplit('/',1)[1]
                mime='text/markdown; charset=utf-8' if fmt=='md' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                return self.reply(export(data['scene'],data['notes'],fmt,data.get('settings')),mime)
            revision=app.save(data)
            if revision is None: return self.obj(dict(error='另一个窗口保存了修改，请先导出本页副本，然后重新载入'),409)
            self.obj(dict(revision=revision))
        except (ValueError,TypeError,KeyError) as e: self.obj(dict(error=str(e)),400)
        except OSError: self.obj(dict(error='未能写入本地文件，请重试或导出副本'),500)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('seed',type=Path)
    ap.add_argument('--data',type=Path,required=True)
    ap.add_argument('--media',type=Path,required=True)
    ap.add_argument('--port',type=int,default=18765)
    ap.add_argument('--open',action='store_true')
    ns=ap.parse_args()
    ns.data.mkdir(parents=True,exist_ok=True)
    lock=(ns.data/'.lock').open('a')
    addr=ns.data/'.地址'
    try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        import time
        from urllib.request import urlopen
        identity=hashlib.sha256(str(ns.seed.resolve()).encode()).hexdigest()[:20]
        for _ in range(30):
            try:
                url=addr.read_text().strip()
                if urlsplit(url).hostname=='127.0.0.1' and json.load(urlopen(url+'/api/health',timeout=.3)).get('project')==identity:
                    if ns.open: webbrowser.open(url)
                    print(url);return
            except (OSError, ValueError): pass
            time.sleep(.1)
        raise SystemExit('已有工作台正在启动，请稍后再打开。')
    app=Workshop(ns.seed,ns.data,ns.media.resolve())
    try: server=ThreadingHTTPServer(('127.0.0.1',ns.port),Handler)
    except OSError as err:
        import errno
        if err.errno!=errno.EADDRINUSE: raise
        server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.app=app
    server.authority='127.0.0.1:'+str(server.server_port)
    url='http://'+server.authority
    write_atomic(addr,url.encode())
    print(url,flush=True)
    if ns.open: webbrowser.open(url)
    try: server.serve_forever()
    finally: server.server_close();lock.close()
if __name__=='__main__': main()
