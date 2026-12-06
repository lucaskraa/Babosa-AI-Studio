import {videoRequest,voiceRequest,requestCloud} from './cloud.js?v=4';
const $=id=>document.getElementById(id);
const fresh=()=>({id:crypto.randomUUID(),model:'ltx',format:'vertical',seconds:3,prompt:'',speech:'',speaker:'design',style:'Natural Brazilian Portuguese, expressive comedic acting, clear pronunciation.',seed:42,image:null,video:null,audio:null,videoSeconds:null,audioSeconds:null,message:'Sem geração.'});
let project={name:'Meu episódio',scenes:[fresh()]},selected=0,active=null,exporting=false,stopExport=false,token='',urls=[],finalUrl=null,db=null,saveChain=Promise.resolve();
const fieldIds=['model','format','seconds','prompt','speech','speaker','style','seed'];
function status(t){$('globalStatus').textContent=t;}
function error(e){status('Atenção: '+(e?.message||e));}
function selectedScene(){return project.scenes[selected];}
function busy(){return !!active||exporting;}
function openDB(){return new Promise((res,rej)=>{const request=indexedDB.open('babosa-cloud',1);request.onupgradeneeded=()=>request.result.createObjectStore('projects');request.onsuccess=()=>res(request.result);request.onerror=()=>rej(request.error);});}
function getStored(){return new Promise((res,rej)=>{const r=db.transaction('projects').objectStore('projects').get('current');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function save(){if(!db)return;const snapshot=structuredClone(project);saveChain=saveChain.catch(()=>{}).then(()=>new Promise((res,rej)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(snapshot,'current');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);})).catch(()=>status('Não foi possível salvar no navegador. Baixe os clipes e o roteiro.'));}
function resetUrls(){for(const url of urls)URL.revokeObjectURL(url);urls=[];}
function urlFor(blob){const u=URL.createObjectURL(blob);urls.push(u);return u;}
function sec(s){return Math.max(Number(s.seconds)||0,s.videoSeconds||0,s.audioSeconds||0);}
function time(n){return n>=60?Math.floor(n/60)+'m '+Math.floor(n%60)+'s':Math.round(n)+'s';}
function ready(s){return !!s.video;}
function renderList(){
  $('sceneList').replaceChildren();
  project.scenes.forEach((s,i)=>{const b=document.createElement('button');b.className='scene-item'+(i===selected?' selected':'');b.disabled=busy();const text=document.createElement('span');text.textContent='Cena '+String(i+1).padStart(2,'0');const small=document.createElement('small');small.textContent=(s.speech||s.prompt||'Sem descrição').slice(0,40);text.append(small);const tag=document.createElement('span');tag.className='tag';tag.textContent=(ready(s)?'✓ ':'')+time(sec(s));b.append(text,tag);b.onclick=()=>{selected=i;render();};$('sceneList').append(b);});
  $('total').textContent=time(project.scenes.reduce((a,s)=>a+sec(s),0));
  $('ready').textContent=project.scenes.filter(ready).length+' de '+project.scenes.length+' cenas prontas.';
}
function setMedia(el,blob){el.pause();el.removeAttribute('src');el.load();el.hidden=!blob;if(blob)el.src=urlFor(blob);}
function render(){
  const s=selectedScene();if(!s)return;
  resetUrls();$('projectName').value=project.name;$('sceneTitle').textContent='Cena '+String(selected+1).padStart(2,'0');
  for(const id of fieldIds)$(id).value=s[id];
  const ref=$('reference');ref.replaceChildren();if(s.image){const im=document.createElement('img');im.src=urlFor(s.image);im.alt='Referência visual';ref.append(im);}else ref.textContent='Nenhuma imagem';
  setMedia($('preview'),s.video);setMedia($('voicePreview'),s.audio);$('emptyPreview').hidden=!!s.video;
  $('downloadVideo').disabled=!s.video;$('downloadVoice').disabled=!s.audio;
  $('sceneStatus').textContent=s.message||'Sem geração.';
  const locked=busy();
  for(const id of ['projectName','add','new','example','restore','up','down','duplicate','remove','image','clearImage','videoImport','audioImport','clearAssets','generateVideo','generateVoice','all','export','exportSize',...fieldIds])$(id).disabled=locked;
  $('cancel').hidden=!active;$('stopExport').hidden=!exporting;
  if(!locked){$('up').disabled=selected===0;$('down').disabled=selected===project.scenes.length-1;}
  renderList();
}
for(const id of fieldIds)$(id).addEventListener('input',()=>{const s=selectedScene();s[id]=['seconds','seed'].includes(id)?Number($(id).value):$(id).value;renderList();save();});
$('projectName').oninput=()=>{project.name=$('projectName').value;save();};
function change(fn){if(busy())return;fn();render();save();}
$('add').onclick=()=>change(()=>{project.scenes.push(fresh());selected=project.scenes.length-1;});
$('new').onclick=()=>{if(!busy()&&confirm('Começar novo projeto? Baixe antes os clipes que deseja manter.'))change(()=>{project={name:'Meu episódio',scenes:[fresh()]};selected=0;});};
$('example').onclick=()=>{if(!busy()&&confirm('Carregar roteiro de exemplo no lugar do atual?'))change(()=>{const data=[
['The father, an anthropomorphic gray rat with a black-and-white football shirt, sits at a Brazilian family dinner, looking suspiciously at his son. Cinematic 3D animated comedy.','Você tá muito quieto, moleque. O que foi?','Middle-aged Brazilian male, suspicious, funny.'],
['A young anthropomorphic rat in a hoodie hesitates nervously at a Brazilian dinner table, looking at his father. Dramatic close-up.','Pai... eu comecei a torcer pro São Paulo.','Young Brazilian male, nervous and hesitant.'],
['An angry father rat drops his fork, eyes wide, comically dramatic reaction.','CLEIDE! O NOSSO FILHO TÁ COM PROBLEMA!','Middle-aged Brazilian male, outraged, comedic.'],
['A mother rat in a kitchen apron calmly continues eating at the dinner table.','Calma, bonito. Eu sou palmeirense.','Brazilian female, dry sarcasm, calm.']];
project={name:'A decepção da família',scenes:data.map(([prompt,speech,style])=>({...fresh(),prompt,speech,style,seconds:5}))};selected=0;});};
$('up').onclick=()=>change(()=>{if(selected>0){[project.scenes[selected-1],project.scenes[selected]]=[project.scenes[selected],project.scenes[selected-1]];selected--;}});
$('down').onclick=()=>change(()=>{if(selected<project.scenes.length-1){[project.scenes[selected+1],project.scenes[selected]]=[project.scenes[selected],project.scenes[selected+1]];selected++;}});
$('duplicate').onclick=()=>change(()=>{const s=selectedScene();project.scenes.splice(selected+1,0,{...s,id:crypto.randomUUID(),video:null,audio:null,videoSeconds:null,audioSeconds:null,message:'Sem geração.'});selected++;});
$('remove').onclick=()=>{if(!busy()&&confirm('Excluir esta cena e seus resultados?'))change(()=>{project.scenes.splice(selected,1);if(!project.scenes.length)project.scenes.push(fresh());selected=Math.min(selected,project.scenes.length-1);});};
$('clearImage').onclick=()=>change(()=>selectedScene().image=null);
$('clearAssets').onclick=()=>{if(!busy()&&confirm('Remover vídeo e áudio desta cena?'))change(()=>Object.assign(selectedScene(),{video:null,audio:null,videoSeconds:null,audioSeconds:null,message:'Sem geração.'}));};
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function extension(blob,kind){const t=blob.type;return kind==='video'?(t.includes('webm')?'webm':t.includes('quicktime')?'mov':'mp4'):(t.includes('mpeg')?'mp3':t.includes('ogg')?'ogg':t.includes('mp4')?'m4a':t.includes('webm')?'webm':'wav');}
$('downloadVideo').onclick=()=>{const b=selectedScene().video;if(b)download(b,'cena-'+(selected+1)+'.'+extension(b,'video'));};
$('downloadVoice').onclick=()=>{const b=selectedScene().audio;if(b)download(b,'voz-'+(selected+1)+'.'+extension(b,'audio'));};
$('backup').onclick=()=>download(new Blob([JSON.stringify({version:2,name:project.name,scenes:project.scenes.map(({image,video,audio,videoSeconds,audioSeconds,...s})=>s)},null,2)],{type:'application/json'}),'babosa-roteiro.json');
$('restore').onchange=async e=>{try{if(busy()||!e.target.files[0])return;const p=JSON.parse(await e.target.files[0].text());if(!Array.isArray(p.scenes)||!p.scenes.length)throw Error('Roteiro inválido.');if(!confirm('Substituir projeto atual pelo roteiro?'))return;const scenes=p.scenes.map(x=>{const s=fresh();for(const id of fieldIds){if(typeof x[id]==='string'||typeof x[id]==='number')s[id]=x[id];}s.model=['ltx','wan'].includes(s.model)?s.model:'ltx';s.format=s.format==='horizontal'?'horizontal':'vertical';s.seconds=Math.max(2,Math.min(5,Number(s.seconds)||3));return s;});change(()=>{project={name:String(p.name||'Meu episódio'),scenes};selected=0;});}catch(e){error(e);}finally{$('restore').value='';}};
function metadata(blob,kind){return new Promise((res,rej)=>{const el=document.createElement(kind==='video'?'video':'audio');const u=URL.createObjectURL(blob);let timer;const cleanup=()=>{clearTimeout(timer);el.removeAttribute('src');el.load();URL.revokeObjectURL(u);};el.preload='metadata';el.onloadedmetadata=()=>{const n=el.duration;cleanup();Number.isFinite(n)&&n>0?res(n):rej(Error('Duração de mídia inválida.'));};el.onerror=()=>{cleanup();rej(Error('Arquivo de mídia incompatível.'));};timer=setTimeout(()=>{cleanup();rej(Error('Não foi possível ler o arquivo.'));},15000);el.src=u;});}
async function onImport(id,kind){const input=$(id),file=input.files[0];if(!file||busy())return;try{if(file.size>60*1024*1024)throw Error('Arquivo maior que 60 MB; selecione um trecho menor para evitar travamentos.');const scene=selectedScene();if(kind==='image'){if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use PNG, JPG ou WebP.');scene.image=file;}else{const n=await metadata(file,kind);scene[kind]=file;scene[kind+'Seconds']=n;scene.message='Arquivo importado.';}save();render();}catch(e){error(e);}finally{input.value='';}}
$('image').onchange=()=>onImport('image','image');$('videoImport').onchange=()=>onImport('videoImport','video');$('audioImport').onchange=()=>onImport('audioImport','audio');
$('settings').onclick=()=>$('config').showModal();$('applyToken').onclick=()=>{if(busy())return error(Error('Aguarde a tarefa atual.'));const t=$('token').value.trim();if(t&&!t.startsWith('hf_'))return error(Error('Formato de token incorreto.'));token=t;$('token').value='';$('config').close();$('settings').textContent=token?'Conta conectada (token informado)':'Conectar conta';status(token?'Token definido para as próximas tarefas; será validado pelo serviço.':'Modo anônimo.');};
async function generate(s,kind,ctx){
  if(kind==='video'&&!s.prompt.trim())throw Error('Descreva a cena antes de gerar.');
  if(kind==='audio'&&!s.speech.trim())throw Error('Escreva a fala antes de gerar.');
  if(kind==='video'&&s.model==='wan'&&!s.image)throw Error('Envie uma imagem de referência para usar Wan.');
  if(kind==='video'&&s.seconds>5)s.seconds=5;
  if(kind==='video'&&s.model==='ltx'&&s.speech.trim().split(/\s+/).length>s.seconds*3.2)throw Error('A fala está muito longa para esta cena. Divida em mais cenas para manter a qualidade.');
  const req=kind==='video'?videoRequest(s,s.image):voiceRequest(s);
  const report=m=>{s.message=m;status('Cena '+(project.scenes.indexOf(s)+1)+' · '+m);$('sceneStatus').textContent=m;};
  const blob=await requestCloud(req,token,kind,ctx,report);
  const duration=await metadata(blob,kind);
  s[kind]=blob;s[kind+'Seconds']=duration;s.message=kind==='video'?'Vídeo pronto · '+time(duration):'Voz pronta · '+time(duration);
  save();render();
}
async function run(tasks){
  if(busy())return;
  const ctx={cancelled:false,timedOut:false,controller:new AbortController(),job:null};active=ctx;render();
  try{for(const {scene,kind} of tasks){if(ctx.cancelled)throw Error('Tarefa cancelada.');selected=project.scenes.indexOf(scene);render();await generate(scene,kind,ctx);}status('Tarefa concluída. Resultados salvos.');}
  catch(e){selectedScene().message=e.message||String(e);save();error(e);}
  finally{active=null;render();}
}
$('generateVideo').onclick=()=>run([{scene:selectedScene(),kind:'video'}]);$('generateVoice').onclick=()=>run([{scene:selectedScene(),kind:'audio'}]);
$('all').onclick=()=>{const pending=project.scenes.filter(s=>!s.video);if(!pending.length)return status('Todos os vídeos já estão prontos.');if(!confirm('Gerar '+pending.length+' cena(s) na nuvem? As cotas podem interromper a fila. Os resultados concluídos ficam salvos.'))return;run(pending.map(scene=>({scene,kind:'video'})));};
$('cancel').onclick=()=>{if(active){active.cancelled=true;active.controller.abort();try{active.job?.cancel?.();}catch{}status('Cancelamento solicitado; o serviço remoto pode levar alguns instantes.');}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function loadMedia(el,blob){return new Promise((res,rej)=>{const url=URL.createObjectURL(blob);let timer;const cleanup=()=>{clearTimeout(timer);el.onloadedmetadata=null;el.onerror=null;};el.onloadedmetadata=()=>{cleanup();res(url);};el.onerror=()=>{cleanup();URL.revokeObjectURL(url);rej(Error('Não foi possível abrir a mídia.'));};timer=setTimeout(()=>{cleanup();URL.revokeObjectURL(url);rej(Error('Mídia demorou demais.'));},15000);el.src=url;el.load();});}
function drawFrame(ctx,video,w,h){if(video.readyState<2||!video.videoWidth)return;const scale=Math.min(w/video.videoWidth,h/video.videoHeight);const dw=video.videoWidth*scale,dh=video.videoHeight*scale;ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(video,(w-dw)/2,(h-dh)/2,dw,dh);}
async function exportEpisode(){
  if(busy())return;
  if(!project.scenes.every(ready))return status('Gere ou importe o vídeo de todas as cenas antes de exportar.');
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return status('Seu navegador não oferece exportação. Use Chrome ou Edge atualizado.');
  if(document.hidden)return status('Abra esta aba para exportar.');
  const scenes=project.scenes.slice(),canvas=$('canvas'),v=$('renderVideo'),a=$('renderAudio');
  const size=Number($('exportSize').value),vertical=scenes[0].format==='vertical';
  canvas.width=vertical?size:Math.round(size*16/9/2)*2;canvas.height=vertical?Math.round(size*16/9/2)*2:size;
  const total=scenes.reduce((n,s)=>n+Math.max(s.videoSeconds||s.seconds,s.audioSeconds||0),0);
  const mime=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  if(!mime)return status('Não há um formato de exportação compatível.');
  exporting=true;stopExport=false;render();$('canvas').hidden=false;$('progress').hidden=false;$('progress').max=total;$('progress').value=0;$('finalDownload').hidden=true;
  let ac,stream,rec,vs,as,vg,ag,recorded,completed=0,videoUrl,audioUrl;
  // Create a new media element per export, because WebAudio source nodes cannot be reattached.
  const rv=v.cloneNode(),ra=a.cloneNode();v.replaceWith(rv);a.replaceWith(ra);
  // Mark elements with stable IDs for subsequent exports.
  rv.id='renderVideo';ra.id='renderAudio';rv.hidden=true;ra.hidden=true;
  try{
    ac=new AudioContext();await ac.resume();
    const dest=ac.createMediaStreamDestination();
    vs=ac.createMediaElementSource(rv);as=ac.createMediaElementSource(ra);
    vg=ac.createGain();ag=ac.createGain();vs.connect(vg).connect(dest);as.connect(ag).connect(dest);
    stream=canvas.captureStream(20);for(const t of dest.stream.getAudioTracks())stream.addTrack(t);
    rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:size===480?1200000:2200000,audioBitsPerSecond:128000});
    const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorded=new Promise((res,rej)=>{rec.onstop=()=>res(new Blob(chunks,{type:rec.mimeType}));rec.onerror=e=>rej(e.error||Error('Erro na gravação.'));});
    const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
    rec.start(1000);
    for(let i=0;i<scenes.length;i++){
      if(stopExport||document.hidden)throw Error('Exportação interrompida. Mantenha a aba aberta.');
      const s=scenes[i];status('Montando cena '+(i+1)+'/'+scenes.length+' · sem IA local');
      if(rec.state==='recording')rec.pause();
      videoUrl=await loadMedia(rv,s.video);
      if(s.audio)audioUrl=await loadMedia(ra,s.audio);
      vg.gain.value=s.audio?0:1;ag.gain.value=s.audio?1:0;
      rv.currentTime=0;if(s.audio)ra.currentTime=0;
      await rv.play();if(s.audio)await ra.play();
      if(rec.state==='paused')rec.resume();
      const duration=Math.max(rv.duration,s.audio?ra.duration:0),start=performance.now();
      while(true){
        if(stopExport||document.hidden)throw Error('Exportação interrompida.');
        drawFrame(ctx,rv,canvas.width,canvas.height);
        const elapsed=(performance.now()-start)/1000;$('progress').value=Math.min(total,completed+elapsed);
        if((rv.ended||!rv.paused&&rv.currentTime>=rv.duration-.05)&&(!s.audio||ra.ended||!ra.paused&&ra.currentTime>=ra.duration-.05))break;
        if(elapsed>duration+45)throw Error('A reprodução travou. Tente exportar em menor resolução.');
        await wait(50);
      }
      completed+=duration;rv.pause();ra.pause();rv.removeAttribute('src');rv.load();ra.removeAttribute('src');ra.load();URL.revokeObjectURL(videoUrl);videoUrl=null;if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}
    }
    rec.stop();const blob=await recorded;if(!blob.size)throw Error('Exportação vazia.');
    if(finalUrl)URL.revokeObjectURL(finalUrl);finalUrl=URL.createObjectURL(blob);
    $('finalDownload').href=finalUrl;$('finalDownload').download='babosa-episodio.'+(mime.startsWith('video/mp4')?'mp4':'webm');$('finalDownload').hidden=false;status('Episódio pronto. Clique em Baixar episódio.');$('progress').value=total;
  }catch(e){error(e);if(rec&&rec.state!=='inactive')rec.stop();}
  finally{rv.pause();ra.pause();rv.removeAttribute('src');rv.load();ra.removeAttribute('src');ra.load();if(videoUrl)URL.revokeObjectURL(videoUrl);if(audioUrl)URL.revokeObjectURL(audioUrl);stream?.getTracks().forEach(t=>t.stop());if(ac)await ac.close();exporting=false;render();}
}
$('export').onclick=exportEpisode;$('stopExport').onclick=()=>{stopExport=true;status('Cancelamento solicitado.');};
(async()=>{try{db=await openDB();const p=await getStored();if(p&&Array.isArray(p.scenes)&&p.scenes.length){project=p;for(const s of project.scenes)s.seconds=Math.max(2,Math.min(5,Number(s.seconds)||3));}}catch(e){status('Salvamento automático indisponível neste navegador. Baixe os resultados manualmente.');}render();})();
