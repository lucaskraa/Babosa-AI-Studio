const wait=ms=>new Promise(r=>setTimeout(r,ms));
const load=(el,blob)=>new Promise((resolve,reject)=>{
 const url=URL.createObjectURL(blob);let timeout;
 const done=(err)=>{clearTimeout(timeout);el.onloadeddata=null;el.onerror=null;if(err){URL.revokeObjectURL(url);reject(err);}else resolve(url);};
 el.onloadeddata=()=>done();el.onerror=()=>done(Error('Mídia incompatível na montagem.'));
 timeout=setTimeout(()=>done(Error('Carregamento da mídia demorou demais.')),20000);
 el.preload='auto';el.src=url;el.load();
});
export async function assemble(shots,getAsset,{size=360,format='vertical',signal,onProgress=()=>{},audioContext=null}={}){
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('Use Chrome ou Edge atualizado para montar o vídeo.');
 if(document.hidden)throw Error('Mantenha esta aba aberta para montar o episódio.');
 const check=()=>{if(signal?.aborted)throw Error('Montagem cancelada.');if(document.hidden)throw Error('A aba ficou oculta. Clique em Montar vídeo para continuar.');};
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 const vertical=format==='vertical';canvas.width=format==='square'?size:vertical?size:Math.round(size*16/9/2)*2;canvas.height=format==='square'?size:vertical?Math.round(size*16/9/2)*2:size;
 const v=document.createElement('video'),a=document.createElement('audio');v.playsInline=true;
 // Keep elements attached to prevent throttled off-screen playback; canvas is low resolution.
 const stage=document.createElement('div');stage.style.cssText='position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden';stage.append(v,a,canvas);document.body.append(stage);
 let ac=audioContext,stream,rec,recorded,vu,au,completed=0;
 const total=shots.reduce((n,s)=>n+Math.max(s.seconds,s.videoSeconds||0,s.audioSeconds||0),0);
 const mime=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 const clear=()=>{v.pause();a.pause();v.removeAttribute('src');a.removeAttribute('src');v.load();a.load();if(vu)URL.revokeObjectURL(vu);if(au)URL.revokeObjectURL(au);vu=au=null;};
 const draw=()=>{if(v.readyState<2||!v.videoWidth)return;const f=Math.min(canvas.width/v.videoWidth,canvas.height/v.videoHeight),w=v.videoWidth*f,h=v.videoHeight*f;ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(v,(canvas.width-w)/2,(canvas.height-h)/2,w,h);};
 try{
  if(!mime)throw Error('Formato de gravação não suportado.');
  ac=ac||new AudioContext();await ac.resume();
  const dest=ac.createMediaStreamDestination(),vg=ac.createGain(),ag=ac.createGain();
  ac.createMediaElementSource(v).connect(vg).connect(dest);ac.createMediaElementSource(a).connect(ag).connect(dest);
  stream=canvas.captureStream(size>=720?24:20);for(const t of dest.stream.getAudioTracks())stream.addTrack(t);
  rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:size===360?750000:size===480?1400000:3800000,audioBitsPerSecond:96000});
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorded=new Promise((res,rej)=>{rec.onstop=()=>res(new Blob(chunks,{type:rec.mimeType}));rec.onerror=e=>rej(e.error||Error('Falha de codificação.'));});recorded.catch(()=>{});
  for(let i=0;i<shots.length;i++){
   check();const s=shots[i],asset=await getAsset(s.id);if(!asset?.video)throw Error('Clipe '+(i+1)+' não está salvo.');
   vu=await load(v,asset.video);if(asset.audio)au=await load(a,asset.audio);
   check();draw();vg.gain.value=asset.audio?0:1;ag.gain.value=asset.audio?1:0;
   const duration=Math.max(s.seconds,v.duration||0,asset.audio?a.duration||0:0);
   if(!Number.isFinite(duration))throw Error('Duração incompatível no clipe '+(i+1)+'.');
   if(rec.state==='inactive')rec.start(1000);else if(rec.state==='paused')rec.resume();
   const start=performance.now();
   await Promise.all([v.play(),asset.audio?a.play():Promise.resolve()]);
   while(true){check();draw();const elapsed=(performance.now()-start)/1000;onProgress(Math.min(total,completed+elapsed),total,i+1,shots.length);
    if(elapsed>=duration && (v.ended||v.currentTime>=v.duration-.05) && (!asset.audio||a.ended||a.currentTime>=a.duration-.05))break;
    if(elapsed>duration+15)throw Error('Reprodução travou no clipe '+(i+1)+'. Tente 360p.');
    await wait(size>=720?41:50);
   }
   if(rec.state==='recording')rec.pause();completed+=duration;clear();
  }
  rec.stop();const blob=await recorded;if(!blob.size)throw Error('Arquivo final vazio.');return {blob,seconds:completed,extension:mime.startsWith('video/mp4')?'mp4':'webm'};
 }finally{
  if(rec&&rec.state!=='inactive')rec.stop();clear();stream?.getTracks().forEach(t=>t.stop());if(ac&&ac.state!=='closed')await ac.close().catch(()=>{});stage.remove();
 }
}
