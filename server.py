"""Loopback-only HTTP service; no API key or subscription."""
import base64, json, mimetypes, os, re, shutil, threading, uuid, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import engine

ROOT=Path(__file__).resolve().parent
JOBS=ROOT/'renders'
JOBS.mkdir(exist_ok=True)
STATE={}
LOCK=threading.Lock()
RENDER_LOCK=threading.Lock()
ASSETS={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css'}

def save_media(data, folder, name, kind):
    if not data: return None
    match=re.fullmatch(r'data:([^;,]+);base64,([A-Za-z0-9+/=]+)',data)
    if not match: raise ValueError('Arquivo inválido.')
    allowed={'image':{'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp'},'clip':{'video/mp4':'.mp4','video/webm':'.webm'}}[kind]
    ext=allowed.get(match[1])
    if not ext: raise ValueError('Formato de arquivo não aceito.')
    path=folder/(name+ext)
    path.write_bytes(base64.b64decode(match[2],validate=True))
    return str(path)

def validate(payload,folder):
    mode=payload.get('preset','light')
    if mode not in engine.PRESETS or payload.get('format') not in ('vertical','horizontal'): raise ValueError('Configuração inválida.')
    scenes=payload.get('scenes')
    if not isinstance(scenes,list) or not scenes: raise ValueError('Adicione pelo menos uma cena.')
    result=[]
    for i,s in enumerate(scenes):
        prompt=str(s.get('prompt','')).strip()
        clip=s.get('clip')
        if not prompt and not clip: raise ValueError(f'Cena {i+1}: descreva o vídeo ou importe um clipe.')
        seconds=float(s.get('seconds',5))
        if not 1<=seconds<=180: raise ValueError('Duração de cena deve estar entre 1 e 180 segundos. Adicione mais cenas para episódios longos.')
        speech=str(s.get('speech','')).strip()
        voice=str(s.get('voice',''))
        if speech and voice not in ['qwen',*engine.voice_models()]: raise ValueError(f'Cena {i+1}: selecione uma voz instalada.')
        result.append(dict(prompt=prompt,seconds=seconds,speech=speech,style=str(s.get('style','')),voice=voice,seed=int(s.get('seed',42))%(2**32),image=save_media(s.get('image'),folder,f'image_{i}','image'),clip=save_media(clip,folder,f'import_{i}','clip')))
    return dict(preset=mode,format=payload['format'],scenes=result)

def worker(job,project,path):
    def patch(**kw):
        with LOCK: STATE[job].update(kw)
    def canceled():
        with LOCK: return STATE[job]['cancel']
    def report(i,msg): patch(scene=i,message=msg)
    with RENDER_LOCK:
        try:
            if canceled(): raise RuntimeError('Renderização cancelada.')
            patch(status='running')
            engine.render(project,path,report,canceled)
            patch(status='done',message='Episódio finalizado.',url=f'/renders/{job}/episode.mp4')
        except Exception as ex:
            patch(status='canceled' if canceled() else 'error',message=str(ex))

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/api/status':
            self.json(200,{'online':True,'voices':engine.voice_models(),'ffmpeg':bool(shutil.which('ffmpeg')),'qwen':bool(os.environ.get('BABOSA_QWEN_PYTHON'))})
        elif path.startswith('/api/jobs/'):
            job=path.rsplit('/',1)[-1]
            with LOCK: state=dict(STATE.get(job,{}))
            self.json(200 if state else 404,state or {'error':'Job não encontrado.'})
        elif path in ASSETS:self.file(ROOT/ASSETS[path])
        elif re.fullmatch(r'/renders/[0-9a-f]{32}/episode\.mp4',path):self.file(ROOT/path.lstrip('/'))
        else:self.json(404,{'error':'Página não encontrada.'})
    def do_POST(self):
        # Reject requests initiated by unrelated websites.
        origin=self.headers.get('Origin')
        if origin and origin not in ('http://127.0.0.1:8765','http://localhost:8765'):
            return self.json(403,{'error':'Origem não autorizada.'})
        path=urlsplit(self.path).path
        if path=='/api/jobs':
            folder=None
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=200*1024*1024: raise ValueError('Envio vazio ou maior que 200 MB.')
                payload=json.loads(self.rfile.read(n))
                job=uuid.uuid4().hex
                folder=JOBS/job;folder.mkdir()
                project=validate(payload,folder)
                if not shutil.which('ffmpeg'):raise ValueError('FFmpeg não encontrado no PATH.')
                with LOCK: STATE[job]={'status':'queued','scene':0,'total':len(project['scenes']),'message':'Na fila local','cancel':False}
                threading.Thread(target=worker,args=(job,project,folder),daemon=True).start()
                self.json(202,{'id':job})
            except Exception as ex:
                if folder:shutil.rmtree(folder,ignore_errors=True)
                self.json(400,{'error':str(ex)})
        elif re.fullmatch(r'/api/jobs/[0-9a-f]{32}/cancel',path):
            job=path.split('/')[-2]
            with LOCK:
                if job not in STATE:return self.json(404,{'error':'Job não encontrado.'})
                STATE[job]['cancel']=True
            self.json(200,{'ok':True})
        else:self.json(404,{'error':'Não encontrado.'})
    def json(self,status,obj):
        data=json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def file(self,path):
        if not path.is_file():return self.json(404,{'error':'Arquivo não encontrado.'})
        self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(path)[0] or 'application/octet-stream');self.send_header('Content-Length',str(path.stat().st_size));self.end_headers()
        with path.open('rb') as f:shutil.copyfileobj(f,self.wfile)

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',8765),Handler)
    print('Babosa AI Studio: http://127.0.0.1:8765',flush=True)
    if '--no-browser' not in os.sys.argv: webbrowser.open('http://127.0.0.1:8765')
    server.serve_forever()
