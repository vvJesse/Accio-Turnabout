"""运行本机试演工作台，底稿只读，修改按版本原子保存。"""
import argparse
import copy
import subprocess
import shutil
import fcntl
import hashlib
import json
import mimetypes
import os
import re
import secrets
import tempfile
import threading
import webbrowser
from scene_export import export
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

UI = Path(__file__).resolve().parent
PUBLIC = {'index.html', 'style.css', 'stage.js', 'app.js', 'editor.js', 'sets.js', 'room-details.js', 'sound.js', 'script.js'}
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

def upgrade_reading(project, state):
    if state.get('cueFormat', 1) != 1:
        return
    sources = set(project.get('readingSources', ()))
    for scene in state['scenes']:
        for cue in scene['cues']:
            if cue['kind'] == 'speech' and cue['speaker'] in sources:
                cue['kind'] = 'reading'
    state['cueFormat'] = 2

def validate(project, state):
    if 'readingColor' in state and (not isinstance(state['readingColor'],str) or not re.fullmatch(r'#[0-9a-fA-F]{6}',state['readingColor'])):
        raise ValueError('阅读字色须为六位十六进制颜色')
    if 'charsPerSecond' in state:
        rate=state['charsPerSecond']
        if type(rate) not in (int,float) or not 1 <= rate <= 40:
            raise ValueError('每秒字数须在 1 到 40 之间')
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
            if cue['kind']=='animation' and project['assets'].get(cue.get('clip'),{}).get('role')!='animation':
                raise ValueError('请选择有效的动画素材')
            if cue['kind'] not in ('speech','thought','reading','action','record','choice','animation','title') or not all(isinstance(cue[k],str) for k in ('text','speaker')):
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
        self.render_lock = threading.Lock()
        self.token = secrets.token_urlsafe(24)
        self.media = {}
        self.pictures = folder/'图片'
        self.pictures.mkdir(exist_ok=True)
        for info in self.pictures.glob('*.json'):
            asset=json.loads(info.read_text())
            self.project['assets'][info.stem]=asset
            self.media[info.stem]=self.pictures/asset['file']
        for key,a in self.project['assets'].items():
            if 'file' in a and key not in self.media:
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
        upgrade_reading(self.project,self.state)

    def add_picture(self, data, name):
        if data.startswith(b'\x89PNG\r\n\x1a\n'): suffix='.png'
        elif data.startswith(b'\xff\xd8\xff'): suffix='.jpg'
        elif data.startswith(b'RIFF') and data[8:12]==b'WEBP': suffix='.webp'
        else: raise ValueError('请选择 PNG、JPEG 或 WebP 图片')
        key='pic-'+hashlib.sha256(data).hexdigest()
        with self.mutex:
            if key not in self.media:
                asset=dict(role='picture',file=key+suffix,label=Path(name).stem[:120] or '图片')
                path=self.pictures/asset['file']
                write_atomic(path,data)
                write_atomic(self.pictures/(key+'.json'),json.dumps(asset,ensure_ascii=False).encode())
                self.media[key]=path
                self.project['assets'][key]=asset
            return dict(id=key,asset=self.project['assets'][key])

    def render_scene(self, scene_id, revision):
        if not self.render_lock.acquire(blocking=False):
            raise ValueError('另一幕正在导出，请等它结束')
        try:
            with self.mutex:
                if not any(s['id']==scene_id for s in self.state['scenes']):
                    raise ValueError('未找到这幕')
                if self.state['revision']!=revision:
                    raise ValueError('本幕已在其他窗口修改，请重新载入后导出')
                snapshot=copy.copy(self)
                snapshot.state=copy.deepcopy(self.state)
                snapshot.project=copy.deepcopy(self.project)
                snapshot.media=self.media.copy()
                snapshot.token=secrets.token_urlsafe(24)
            node=shutil.which('node')
            if not node: raise ValueError('无法找到 Node 视频导出程序')
            with ThreadingHTTPServer(('127.0.0.1',0),Handler) as reader, tempfile.TemporaryDirectory() as folder:
                reader.authority='127.0.0.1:'+str(reader.server_port)
                reader.app=snapshot
                thread=threading.Thread(target=reader.serve_forever,daemon=True)
                thread.start()
                try:
                    out=Path(folder)/'scene.mp4'
                    result=subprocess.run([node,str(UI/'render.cjs'),'--url','http://'+reader.authority,
                        '--scene',scene_id,'--out',str(out)],capture_output=True,text=True)
                    if result.returncode: raise ValueError('视频导出失败：'+result.stderr.strip()[-300:])
                    return out.read_bytes()
                finally:
                    reader.shutdown()
                    thread.join()
        finally:
            self.render_lock.release()

    def save(self, new):
        with self.mutex:
            if new['revision'] != self.state['revision']:
                return None
            validate(self.project,new)
            upgrade_reading(self.project,new)
            updated = dict(revision=self.state['revision']+1,scenes=new['scenes'],notes=new['notes'],cueFormat=new['cueFormat'])
            for key in ('charsPerSecond','readingColor'):
                if key in new or key in self.state:
                    updated[key]=new.get(key,self.state.get(key))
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
        if self.path not in ('/api/save','/api/export/md','/api/export/docx','/api/export/video','/api/picture'): return self.obj({},404)
        if self.headers.get('Host')!=self.server.authority or self.headers.get('Origin')!='http://'+self.server.authority or self.headers.get('X-Workshop')!=app.token:
            return self.obj({},403)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=LIMIT: return self.obj(dict(error='修改数据超出大小限制'),413)
            if self.path=='/api/picture':
                return self.obj(app.add_picture(self.rfile.read(size),unquote(self.headers.get('X-Name',''))))
            data=json.loads(self.rfile.read(size))
            if self.path=='/api/export/video':
                return self.reply(app.render_scene(data['scene'],data['revision']),'video/mp4')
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
