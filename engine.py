"""Local inference and rendering. AI dependencies are imported only on demand."""
import gc, math, os, subprocess, sys, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VOICES = ROOT / 'voices'
FPS = 16
MODEL = os.environ.get('BABOSA_VIDEO_MODEL', 'Lightricks/LTX-Video')
PRESETS = {'light': (288, 512, 49, 18), 'balanced': (384, 672, 81, 25), 'detail': (480, 864, 97, 35)}

def run(args):
    result = subprocess.run([str(x) for x in args], capture_output=True, text=True, encoding='utf-8', errors='replace')
    if result.returncode:
        raise RuntimeError(result.stderr[-2500:] or result.stdout[-2500:] or 'Falha no processamento.')

def ff(*args):
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args])

def wav_seconds(path):
    with wave.open(str(path), 'rb') as f:
        return f.getnframes()/f.getframerate()

def voice_models():
    return sorted(p.stem for p in VOICES.glob('*.onnx') if p.with_suffix('.onnx.json').is_file())

def synthesize(text, voice, style, out):
    if not text.strip():
        ff('-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.1', out)
        return
    if voice == 'qwen':
        python = os.environ.get('BABOSA_QWEN_PYTHON', sys.executable)
        run([python, ROOT/'voice_qwen.py', '--text', text, '--style', style or 'Natural Brazilian Portuguese voice, realistic acting.', '--output', out])
    elif voice in voice_models():
        run([sys.executable, '-m', 'piper', '-m', VOICES/(voice+'.onnx'), '-f', out, '--', text])
    else:
        raise RuntimeError('Escolha uma voz instalada. Consulte o README para baixar vozes Piper ou instalar Qwen.')

def release():
    gc.collect()
    try:
        import torch
        if torch.cuda.is_available(): torch.cuda.empty_cache()
    except ImportError:
        pass

class VideoEngine:
    def __init__(self):
        self.pipe = None
        self.mode = None

    def close(self):
        self.pipe = None
        self.mode = None
        release()

    def get(self, image_mode):
        import torch
        from diffusers import LTXPipeline, LTXImageToVideoPipeline
        if not torch.cuda.is_available():
            raise RuntimeError('CUDA não detectada. Para gerar vídeo IA, instale o PyTorch CUDA e use uma GPU NVIDIA compatível. A montagem de clipes e as vozes Piper funcionam na CPU.')
        if self.mode != image_mode:
            self.close()
            cls = LTXImageToVideoPipeline if image_mode else LTXPipeline
            dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
            self.pipe = cls.from_pretrained(MODEL, torch_dtype=dtype)
            if os.environ.get('BABOSA_OFFLOAD', 'sequential') == 'sequential':
                self.pipe.enable_sequential_cpu_offload()
            else:
                self.pipe.enable_model_cpu_offload()
            self.pipe.vae.enable_tiling()
            self.mode = image_mode
        return self.pipe

    def generate(self, prompt, image, path, preset, vertical, seed, seconds, report, canceled):
        import torch
        from PIL import Image, ImageOps
        from diffusers.utils import export_to_video
        h,w,n,steps = PRESETS[preset]
        if vertical: h,w=w,h
        frame_count = min(n, max(9, math.ceil(seconds*FPS/8)*8+1))
        pipe = self.get(bool(image))
        def callback(p, i, t, kwargs):
            if canceled(): raise RuntimeError('Renderização cancelada.')
            report(f'IA: passo {i+1}/{steps}')
            return kwargs
        args = dict(prompt=prompt, negative_prompt='blurry, flicker, deformed face, inconsistent anatomy, text, subtitles, watermark', height=h, width=w, num_frames=frame_count, num_inference_steps=steps, frame_rate=FPS, guidance_scale=3.0, generator=torch.Generator(device='cpu').manual_seed(seed), callback_on_step_end=callback)
        if image:
            with Image.open(image) as im:
                args['image'] = ImageOps.fit(im.convert('RGB'), (w,h))
        with torch.inference_mode():
            frames = pipe(**args).frames[0]
        export_to_video(frames,str(path),fps=FPS)
        # The next generated shot starts from the previous final frame.
        last = path.with_suffix('.png')
        frames[-1].save(last)
        return last

def normalize_clip(raw, out, duration, size):
    w,h=size
    ff('-i', raw, '-vf', f'scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=24,tpad=stop_mode=clone:stop_duration=1', '-t', f'{duration:.3f}', '-an', '-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf','19', out)

def concat(paths, out):
    listing=out.with_suffix('.txt')
    # Paths are generated internally, relative to the list directory.
    listing.write_text(''.join(f"file '{p.name}'\n" for p in paths),encoding='utf-8')
    ff('-f','concat','-safe','1','-i',listing,'-c','copy',out)

def render(project, folder, update, canceled, engine_factory=VideoEngine):
    mode=project['preset']; vertical=project['format']=='vertical'
    size=(720,1280) if vertical else (1280,720)
    engine=engine_factory()
    scenes=[]
    try:
        for i, scene in enumerate(project['scenes']):
            if canceled(): raise RuntimeError('Renderização cancelada.')
            def report(msg): update(i,msg)
            report('Gerando voz')
            engine.close()  # Avoid holding a video model in GPU while Qwen runs.
            audio=folder/f'audio_{i}.wav'
            synthesize(scene['speech'],scene['voice'],scene['style'],audio)
            duration=max(float(scene['seconds']), wav_seconds(audio)+0.25)
            source=scene.get('image')
            imported=scene.get('clip')
            shots=[]
            if imported:
                report('Preparando vídeo importado')
                normalized=folder/f'shot_{i}_0.mp4'
                # Imported footage can be extended by replaying; AI mode never loops.
                w,h=size
                ff('-stream_loop','-1','-i',imported,'-t',f'{duration:.3f}','-vf',f'scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=24','-an','-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf','19',normalized)
                shots.append(normalized)
            else:
                remaining=duration; k=0
                max_seconds=(PRESETS[mode][2]-1)/FPS
                while remaining>0.01:
                    if canceled(): raise RuntimeError('Renderização cancelada.')
                    length=min(remaining,max_seconds)
                    report(f'Gerando trecho {k+1} · {remaining:.1f}s restantes')
                    raw=folder/f'raw_{i}_{k}.mp4'
                    source=str(engine.generate(scene['prompt'],source,raw,mode,vertical,scene['seed']+k,length,report,canceled))
                    normalized=folder/f'shot_{i}_{k}.mp4'
                    normalize_clip(raw,normalized,length,size)
                    shots.append(normalized)
                    remaining-=length; k+=1
            report('Montando áudio e vídeo')
            silent=folder/f'silent_{i}.mp4'
            concat(shots,silent)
            final=folder/f'scene_{i}.mp4'
            ff('-i',silent,'-i',audio,'-map','0:v:0','-map','1:a:0','-af','apad','-t',f'{duration:.3f}','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-movflags','+faststart',final)
            scenes.append(final)
        update(len(scenes),'Exportando episódio')
        output=folder/'episode.mp4'
        concat(scenes,output)
        return output
    finally:
        engine.close()
