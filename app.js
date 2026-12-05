'use strict';
const $=id=>document.getElementById(id);
let scenes=[],voices=[],online=false,active=null;
const newScene=()=>({prompt:'',speech:'',style:'Natural Brazilian Portuguese voice, expressive conversational acting.',seconds:5,seed:42,voice:'',image:null,clip:null});
const fileData=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
const status=t=>$('status').textContent=t;
function duration(){let sum=scenes.reduce((a,s)=>a+(Number(s.seconds)||0),0);$('duration').textContent=sum>=60?Math.floor(sum/60)+'m '+Math.round(sum%60)+'s':sum+'s';}
function refresh(){
  $('scenes').replaceChildren();
  scenes.forEach((s,i)=>{
    const fragment=$('scene-template').content.cloneNode(true);
    const root=fragment.querySelector('article');
    root.querySelector('.number').textContent='CENA '+String(i+1).padStart(2,'0');
    const select=root.querySelector('[data-field=voice]');
    select.add(new Option('Selecione uma voz',''));
    voices.forEach(v=>select.add(new Option(v,v)));
    if(!voices.includes('qwen'))select.add(new Option('Qwen · instalar opcionalmente','qwen'));
    if(s.voice&&!Array.from(select.options).some(o=>o.value===s.voice))select.add(new Option(s.voice+' · indisponível',s.voice));
    root.querySelectorAll('[data-field]').forEach(el=>{let k=el.dataset.field;el.value=s[k]??'';el.addEventListener('input',()=>{s[k]=el.type==='number'?Number(el.value):el.value;duration();});});
    const thumb=root.querySelector('.thumb');
    if(s.image||s.clip){const media=document.createElement(s.clip?'video':'img');media.src=s.clip||s.image;media.alt='Referência da cena';if(s.clip){media.muted=true;media.controls=true;}thumb.replaceChildren(media);}
    root.querySelectorAll('[data-media]').forEach(el=>el.addEventListener('change',async()=>{if(!el.files[0])return;try {const f=el.files[0];if(f.size>30*1024*1024)throw Error('Arquivo acima de 30 MB.');s[el.dataset.media]=await fileData(f);if(el.dataset.media==='image')s.clip=null;else s.image=null;refresh();}catch(e){status(e.message);}}));
    root.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>{const a=b.dataset.action;if(a==='clear'){s.image=s.clip=null;}else if(a==='remove'){scenes.splice(i,1);if(!scenes.length)scenes.push(newScene());}else{const j=i+(a==='up'?-1:1);if(j>=0&&j<scenes.length)[scenes[i],scenes[j]]=[scenes[j],scenes[i]];}refresh();}));
    $('scenes').append(fragment);
  });
  duration();
}
function project(){return {preset:$('preset').value,format:$('format').value,scenes};}
async function api(path,options){const r=await fetch(path,options);const b=await r.json();if(!r.ok)throw Error(b.error||'Falha de comunicação');return b;}
async function connect(){try{const s=await api('/api/status');online=true;voices=s.voices||[];if(s.qwen)voices.unshift('qwen');$('connection').textContent=s.ffmpeg?'Motor conectado':'Motor conectado · falta FFmpeg';$('offline').hidden=true;}catch{online=false;$('connection').textContent='Motor offline';$('offline').hidden=false;}refresh();}
$('add').onclick=()=>{scenes.push(newScene());refresh();};
$('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(project(),null,2)],{type:'application/json'}));a.download='babosa-projeto.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
$('load').onchange=async e=>{try{const p=JSON.parse(await e.target.files[0].text());if(!Array.isArray(p.scenes)||!p.scenes.length||!['light','balanced','detail'].includes(p.preset)||!['vertical','horizontal'].includes(p.format))throw Error('Projeto inválido');scenes=p.scenes.map(s=>({...newScene(),...s}));$('preset').value=p.preset;$('format').value=p.format;refresh();status('Projeto aberto.');}catch(e){status(e.message);}};
$('render').onclick=async()=>{if(active)return;if(!online){await connect();if(!online){status('Abra o servidor local antes de gerar.');return;}}$('render').disabled=true;$('progress').hidden=false;$('progress').value=0;try{let data=await api('/api/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(project())});active=data.id;$('cancel').hidden=false;await poll();}catch(e){status(e.message);finish();}};
function finish(){active=null;$('render').disabled=false;$('cancel').hidden=true;}
async function poll(){while(active){try{const j=await api('/api/jobs/'+active);status('Cena '+Math.min(j.scene+1,j.total)+'/'+j.total+' · '+j.message);$('progress').max=j.total;$('progress').value=j.scene;if(j.status==='done'){const v=$('output');v.src=j.url;v.hidden=false;$('placeholder').hidden=true;$('download').href=j.url;$('download').hidden=false;$('progress').value=j.total;finish();break;}if(['error','canceled'].includes(j.status)){finish();break;}}catch(e){status(e.message);finish();break;}await new Promise(r=>setTimeout(r,1000));}}
$('cancel').onclick=async()=>{if(active)try{await api('/api/jobs/'+active+'/cancel',{method:'POST'});status('Cancelamento solicitado. Aguarde o trecho atual.');}catch(e){status(e.message);}};
scenes=[newScene()];refresh();connect();
