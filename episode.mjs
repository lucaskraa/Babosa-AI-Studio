import {planEpisode,visualPrompt,totals,EXAMPLE} from './episode-plan.mjs?v=4';
import {assemble} from './episode-export.mjs?v=4';
import {videoRequest,voiceRequest,requestCloud} from './cloud.js?v=4';
const $=id=>document.getElementById(id), fields=['script','duration','format','audioMode','direction','quality'];
let db,project={settings:{},signature:'',shots:[],imageVersion:0},image=null,token='',active=null,selected=-1,previewUrls=[],imageUrl,finalUrl,saveTimer,storeWarning='',memoryAssets=new Map();
const status=t=>{$('status').textContent=t;};
const asTime=n=>Math.floor(n/60)+'m '+Math.round(n%60)+'s';
const settings=()=>Object.fromEntries(fields.map(k=>[k,$(k).value]));
const signature=()=>JSON.stringify([$('script').value.trim(),$('duration').value,$('format').value,$('direction').value.trim(),$('audioMode').value,project.imageVersion]);
const ready=s=>s.videoReady&&($('audioMode').value!=='exact'||!s.speech||s.audioReady);
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('babosa-episode-v4',1);r.onupgradeneeded=()=>{r.result.createObjectStore('project');r.result.createObjectStore('assets');};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function dbOp(store,mode,fn){return new Promise((res,rej)=>{const tx=db.transaction(store,mode);let result;const r=fn(tx.objectStore(store));r.onsuccess=()=>result=r.result;tx.oncomplete=()=>res(result);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});}
async function save(){project.settings=settings();if(db){try{await dbOp('project','readwrite',s=>s.put({project,image},'current'));}catch{storeWarning=' · Falha ao salvar automaticamente';}}}
async function getAsset(id){return memoryAssets.get(id)||(db?await dbOp('assets','readonly',s=>s.get(id)):null)||{};}
async function putAsset(id,asset){if(db){try{await dbOp('assets','readwrite',s=>s.put(asset,id));memoryAssets.delete(id);return;}catch{storeWarning=' · Armazenamento cheio; não feche a aba.';}}memoryAssets.set(id,asset);}
async function clearAssets(){memoryAssets.clear();if(db){try{await dbOp('assets','readwrite',s=>s.clear());}catch{storeWarning=' · Falha ao limpar armazenamento.';}}}
function hideFinal(){if(finalUrl)URL.revokeObjectURL(finalUrl);finalUrl=null;$('finalPreview').pause();$('finalPreview').removeAttribute('src');$('finalPreview').load();$('finalPreview').hidden=true;$('download').hidden=true;}
function renderImage(){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=image?URL.createObjectURL(image):null;$('imagePreview').hidden=!image;$('dropText').hidden=!!image;$('removeImage').hidden=!image;if(image)$('imagePreview').src=imageUrl;else $('imagePreview').removeAttribute('src');}
function renderVoices(){
 const container=$('voices');container.replaceChildren();const names=[...new Set(project.shots.map(s=>s.character).filter(Boolean))];
 for(const name of names){const s=project.shots.find(x=>x.character===name),row=document.createElement('div'),label=document.createElement('strong'),voice=document.createElement('select'),style=document.createElement('input');
  row.className='voice-row';label.textContent=name;voice.setAttribute('aria-label','Voz de '+name);style.setAttribute('aria-label','Estilo de voz de '+name);
  for(const v of ['Ryan','Aiden','Eric','Vivian','Serena','Sohee','Dylan','design']){const o=document.createElement('option');o.value=v;o.textContent=v==='design'?'Voz personalizada':v;voice.append(o);}
  voice.value=s.speaker;style.value=s.style;voice.disabled=style.disabled=!!active;
  const change=async()=>{if(active)return;for(const x of project.shots.filter(x=>x.character===name)){if(x.style===style.value&&x.speaker===voice.value)continue;x.speaker=voice.value;x.style=style.value;x.audioReady=false;delete x.audioSeconds;if($('audioMode').value==='native'){x.videoReady=false;delete x.videoSeconds;}}
   hideFinal();await save();render();status('Voz alterada. Os clipes afetados serão gerados novamente.');};
  voice.onchange=change;style.onchange=change;row.append(label,voice,style);container.append(row);
 }
 if(!names.length)container.textContent='Os personagens são identificados pelo formato Nome: fala ao criar o plano.';
}
function render(){
 const n=project.shots.length,done=project.shots.filter(ready).length,stale=!!n&&project.signature!==signature();
 $('count').textContent=n?done+'/'+n+' clipes · '+asTime(totals(project.shots)):'Nenhum clipe';
 if(!active){$('progress').max=Math.max(n,1);$('progress').value=done;}
 for(const id of [...fields,'example','plan','image','upload','removeImage','reset','settings','importVideo','importAudio','retry'])$(id).disabled=!!active;
 $('generate').disabled=!!active;$('generate').innerHTML=done&&done<n&&!stale?'Continuar episódio <span>→</span>':'Gerar episódio completo <span>→</span>';
 $('stop').hidden=!active;$('export').disabled=!!active||!n||done!==n||stale;
 $('shots').replaceChildren();
 project.shots.forEach((s,i)=>{const b=document.createElement('button');b.className='shot';b.disabled=!!active;const label=document.createElement('span'),sub=document.createElement('small'),mark=document.createElement('b');label.textContent=(i+1)+'. '+(s.character?s.character+': ':'')+(s.speech||s.action).slice(0,160);sub.textContent=' · '+s.seconds+'s';label.append(sub);mark.textContent=ready(s)?'✓ Pronto':s.videoReady?'Voz pendente':'Pendente';b.append(label,mark);b.onclick=()=>showShot(i);$('shots').append(b);});
 renderVoices();
 if(stale&&!active&&done)status('Roteiro ou ajustes alterados. Gere um novo plano antes de montar.');
}
async function showShot(i){
 selected=i;for(const u of previewUrls)URL.revokeObjectURL(u);previewUrls=[];const s=project.shots[i];if(!s)return;
 $('shotPreview').hidden=false;$('shotName').textContent='Clipe '+(i+1)+' · '+(s.character||'Ação');const asset=await getAsset(s.id);if(selected!==i)return;
 for(const [id,key,valid] of [['clip','video',s.videoReady],['voice','audio',s.audioReady]]){const el=$(id);el.pause();el.removeAttribute('src');el.load();el.hidden=!asset[key]||!valid;if(!el.hidden){const u=URL.createObjectURL(asset[key]);previewUrls.push(u);el.src=u;}}
}
function duration(blob,kind){return new Promise((res,rej)=>{const el=document.createElement(kind==='video'?'video':'audio'),u=URL.createObjectURL(blob);let t;const done=e=>{clearTimeout(t);const d=el.duration;el.removeAttribute('src');el.load();URL.revokeObjectURL(u);if(e||!Number.isFinite(d)||d<=0)rej(Error('Arquivo de '+kind+' inválido.'));else res(d);};el.preload='metadata';el.onloadedmetadata=()=>done();el.onerror=()=>done(true);t=setTimeout(()=>done(true),15000);el.src=u;});}
async function setImage(file){
 if(active||!file)return;
 if(!file.type.startsWith('image/'))return status('Selecione uma imagem JPG, PNG ou WebP.');
 if(file.size>35*1024*1024)return status('Imagem muito grande. Use um arquivo de até 35 MB.');
 try{const bm=await createImageBitmap(file);const scale=Math.min(1,1280/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bm.width*scale));c.height=Math.max(1,Math.round(bm.height*scale));const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bm,0,0,c.width,c.height);bm.close();const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.88));if(!blob)throw Error('Falha ao converter imagem.');image=blob;project.imageVersion++;renderImage();hideFinal();await save();render();status('Imagem adicionada e otimizada em JPG.');}catch(e){status('Não foi possível abrir a imagem: '+e.message);}
}
$('upload').onclick=e=>{e.stopPropagation();$('image').click();};$('drop').onclick=e=>{if(e.target!==$('image')&&!active)$('image').click();};$('drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!active)$('image').click();}};$('image').onchange=e=>{setImage(e.target.files[0]);e.target.value='';};
document.addEventListener('paste',e=>{const item=[...e.clipboardData?.items||[]].find(x=>x.type.startsWith('image/'));if(item&&!active){e.preventDefault();setImage(item.getAsFile());}});
$('drop').ondragover=e=>{e.preventDefault();if(!active)$('drop').classList.add('drag');};$('drop').ondragleave=()=>$('drop').classList.remove('drag');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');if(!active)setImage(e.dataTransfer.files[0]);};
$('removeImage').onclick=async()=>{if(active)return;image=null;project.imageVersion++;renderImage();hideFinal();await save();render();};
for(const id of fields)$(id).addEventListener('input',()=>{clearTimeout(saveTimer);saveTimer=setTimeout(save,250);if(id!=='quality'){hideFinal();render();}});
$('example').onclick=()=>{$('script').value=EXAMPLE;$('direction').value='Animação 3D semirrealista, novela brasileira de humor absurdo, zooms dramáticos, vozes naturais em português brasileiro.';hideFinal();save();render();status('Exemplo carregado. Clique em Gerar episódio.');};
$('settings').onclick=()=>$('config').showModal();$('connect').onclick=()=>{const t=$('token').value.trim();if(t&&!t.startsWith('hf_'))return status('Token Hugging Face inválido.');token=t;$('token').value='';$('config').close();$('settings').textContent=t?'Token informado':'Conectar conta';status(t?'Token definido para as próximas gerações.':'Modo anônimo selecionado.');};
async function ensurePlan(){
 const sig=signature();if(project.shots.length&&project.signature===sig)return true;
 const shots=planEpisode($('script').value,Number($('duration').value),$('format').value,$('direction').value);
 if(project.shots.some(s=>s.videoReady||s.audioReady)&&!confirm('O roteiro mudou. Criar um novo plano substituirá os clipes anteriores. Continuar?'))return false;
 await clearAssets();project.shots=shots;project.signature=sig;selected=-1;$('shotPreview').hidden=true;hideFinal();await save();render();return true;
}
$('plan').onclick=async()=>{try{if(await ensurePlan()){$('shotsDetails').open=true;status('Plano pronto: '+project.shots.length+' clipes · '+asTime(totals(project.shots))+'. Nenhuma geração iniciada.');}}catch(e){status(e.message);}};
function context(){return {cancelled:false,timedOut:false,controller:new AbortController(),job:null};}
function check(c){if(c.cancelled||c.controller.signal.aborted)throw Error('Tarefa cancelada.');}
async function generateShot(s,i,c,force=false){
 const report=m=>status('Clipe '+(i+1)+'/'+project.shots.length+' · '+m+storeWarning);
 const exact=$('audioMode').value==='exact';
 let asset=await getAsset(s.id);const params={...s,prompt:visualPrompt(s),speech:s.speech,style:s.style};
 if(exact&&s.speech&&(!s.audioReady||force)){
  check(c);c.timedOut=false;const blob=await requestCloud(voiceRequest(params),token,'audio',c,report);const len=await duration(blob,'audio');asset={...asset,audio:blob};await putAsset(s.id,asset);s.audioSeconds=len;s.audioReady=true;await save();render();
 }
 if(!s.videoReady||force){
  check(c);c.timedOut=false;const blob=await requestCloud(videoRequest(params,image),token,'video',c,report);const len=await duration(blob,'video');asset={...asset,video:blob};if(!exact){delete asset.audio;s.audioReady=false;delete s.audioSeconds;}await putAsset(s.id,asset);s.videoSeconds=len;s.videoReady=true;await save();render();
 }
}
async function mount(c,ac=null){
 check(c);if(!project.shots.every(ready))throw Error('Ainda faltam clipes ou vozes.');
 $('finalPreview').pause();$('clip').pause();$('voice').pause();$('progress').max=totals(project.shots);$('progress').value=0;status('Montando episódio… mantenha a aba aberta.');
 const result=await assemble(project.shots,getAsset,{size:Number($('quality').value),format:$('format').value,signal:c.controller.signal,audioContext:ac,onProgress:(n,total,i,count)=>{$('progress').max=total;$('progress').value=n;status('Montando '+i+'/'+count+' · '+asTime(n)+' de '+asTime(total));}});
 hideFinal();finalUrl=URL.createObjectURL(result.blob);$('download').href=finalUrl;$('download').download='babosa-episodio.'+result.extension;$('download').hidden=false;$('finalPreview').src=finalUrl;$('finalPreview').hidden=false;status('Episódio pronto · '+asTime(result.seconds)+' · baixe o arquivo final.');
}
async function runEpisode(){
 if(active)return;let ac;const c=context();active=c;render();try{
  // Unlock Web Audio inside the user gesture; it is only used for the final encode.
  if(window.AudioContext){ac=new AudioContext();await ac.resume();}
  if(!await ensurePlan())return;
  check(c);render();hideFinal();
  $('progress').max=project.shots.length;
  for(let i=0;i<project.shots.length;i++){check(c);const s=project.shots[i];if(!ready(s))await generateShot(s,i,c);$('progress').value=project.shots.filter(ready).length;}
  await mount(c,ac);
 }catch(e){status((e?.message||String(e))+' · Resultados concluídos guardados. Clique em Continuar episódio ou Montar vídeo.'+storeWarning);}
 finally{if(ac&&ac.state!=='closed')await ac.close().catch(()=>{});active=null;render();}
}
$('generate').onclick=runEpisode;
$('export').onclick=async()=>{if(active||project.signature!==signature())return;const c=context();active=c;render();try{await mount(c);}catch(e){status(e.message);}finally{active=null;render();}};
$('stop').onclick=()=>{if(!active)return;active.cancelled=true;active.controller.abort();try{active.job?.cancel?.();}catch{}status('Cancelamento solicitado. Os clipes concluídos ficam salvos.');};
$('retry').onclick=async()=>{if(active||selected<0)return;const s=project.shots[selected];if(!s||project.signature!==signature())return status('Atualize o plano antes de gerar.');const c=context();active=c;render();hideFinal();try{await generateShot(s,selected,c,true);status('Clipe atualizado.');}catch(e){status(e.message);}finally{active=null;render();await showShot(selected);}};
async function importAsset(e,kind){const file=e.target.files[0];e.target.value='';if(!file||active||selected<0)return;try{if(file.size>60*1024*1024)throw Error('Arquivo maior que 60 MB.');const s=project.shots[selected],asset=await getAsset(s.id),d=await duration(file,kind);asset[kind]=file;s[kind+'Seconds']=d;s[kind+'Ready']=true;await putAsset(s.id,asset);hideFinal();await save();render();await showShot(selected);status('Arquivo importado.');}catch(err){status(err.message);}}
$('importVideo').onchange=e=>importAsset(e,'video');$('importAudio').onchange=e=>importAsset(e,'audio');
$('reset').onclick=async()=>{if(active||!confirm('Criar novo episódio? Os clipes deste projeto serão removidos.'))return;try{await clearAssets();project={settings:{},signature:'',shots:[],imageVersion:0};image=null;selected=-1;$('script').value=$('direction').value='';$('shotPreview').hidden=true;hideFinal();renderImage();await save();render();status('Novo episódio.');}catch(e){status(e.message);}};
(async()=>{try{db=await openDB();const record=await dbOp('project','readonly',s=>s.get('current'));if(record?.project){project=record.project;image=record.image;for(const id of fields)if(project.settings[id]!=null)$(id).value=project.settings[id];}}catch{storeWarning=' · Armazenamento indisponível; mantenha a aba aberta.';status('O navegador não permitiu salvar automaticamente.');}renderImage();render();})();
