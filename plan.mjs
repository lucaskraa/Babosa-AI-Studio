const words=s=>s.trim().split(/\s+/).filter(Boolean);
export const durationOf=s=>s.actual>0?Math.max(s.seconds,s.actual):s.seconds;
export const total=shots=>shots.reduce((n,s)=>n+durationOf(s),0);
export function plan(script,{target=80,ratio='9:16',style='',audio='Vozes naturais em português brasileiro, efeitos coerentes, diálogos nítidos.',references=0}={}){
 if(!script.trim())throw Error('Escreva um roteiro ou prompt.');
 if(![30,60,80,90,120,180,300].includes(+target))throw Error('Duração inválida.');
 const raw=[];let context='',heading='',group=[],count=0,scene=0;
 const flush=()=>{if(!group.length)return;raw.push({heading,scene,context,lines:group,words:count});group=[];count=0;};
 const push=(kind,text,speaker='')=>{
  const w=words(text);
  if(kind==='action'){if(group.length&&count>15)flush();group.push({kind,text});return;}
  while(w.length){let n=Math.min(w.length,24);if(w.length>24){for(let i=24;i>=14;i--)if(/[.!?,;…]$/.test(w[i-1])){n=i;break;}}if(count+n>24&&count>0)flush();group.push({kind,text:w.splice(0,n).join(' '),speaker});count+=n;if(w.length)flush();}
 };
 for(let l of script.split(/\r?\n/)){
  l=l.replace(/\*\*/g,'').replace(/^\s*\*|\*\s*$/g,'').trim();
  if(!l||/^[-—]{3,}$/.test(l))continue;
  if(/^#/.test(l)||/^(?:cena|scene|parte|ato)\s*\d+/i.test(l)){flush();heading=l.replace(/^#+\s*/,'');scene++;continue;}
  if(/^(?:título|duração estimada|formato)\s*:/i.test(l))continue;
  if(/^continua\.*$/i.test(l)){push('action','Final dramático, corte para preto.');continue;}
  const d=l.match(/^([\p{L}][\p{L}\p{N} ._'’()-]{0,36}):\s*[—–-]?\s*(.+)$/u);
  if(d){push('dialogue',d[2],d[1].trim());continue;}
  if(!context)context=l.slice(0,450);
  // Long prose is split into chronological passages rather than duplicated.
  const chunks=words(l);while(chunks.length){const part=chunks.splice(0,45).join(' ');if(chunks.length&&group.length)flush();push('action',part);if(chunks.length)flush();}
 }
 flush();if(!raw.length)throw Error('O texto não contém ações nem falas.');
 const shots=raw.map((r,i)=>({id:'s'+i,seconds:Math.max(4,Math.min(12,Math.ceil(r.words/2.45+1.5),r.words?12:6)),...r,ratio,style,audio,refs:references,status:'pending'}));
 // For pure video prompts, give each clip one distinct camera/action beat and distribute them along the final duration.
 const sum=()=>shots.reduce((n,s)=>n+s.seconds,0);
 while(sum()<target){
  let changed=false;for(const s of shots){if(s.seconds<12&&sum()<target){s.seconds++;changed=true;}}
  if(!changed){const idx=Math.max(0,shots.length-1),prev=shots[idx];const coverage=['Plano geral: estabelecer ambiente e atmosfera.','Plano médio: acompanhar o movimento natural dos personagens.','Close-up de reações, expressões e detalhes da ação.','Plano de continuidade em outro ângulo, sem repetir as falas.','Plano de transição com movimento de câmera discreto.'];shots.splice(idx,0,{...prev,id:'extra'+shots.length,seconds:Math.min(12,Math.max(4,target-sum())),lines:[{kind:'action',text:coverage[shots.length%coverage.length]}],words:0,status:'pending'});}
 }
 shots.forEach((s,i)=>s.id='s'+i);
 return shots;
}
export function promptFor(s){
 const actions=s.lines.map(x=>x.kind==='dialogue'?x.speaker+' diz, exatamente em português brasileiro: "'+x.text+'"':x.text).join('\n');
 return ['Cinematic audiovisual scene; act out the following sequence in chronological order.',s.style||'Cinematic lighting and natural movement.',s.context?'Contexto de continuidade: '+s.context:'',s.heading,s.refs?'Preserve visual identity, clothing, and proportions from '+Array.from({length:s.refs},(_,i)=>'<Picture '+(i+1)+'>').join(', ')+'.':'',actions,'Audio direction: '+s.audio,'Speak the written dialogue in Brazilian Portuguese, match each speaker, natural pauses, synchronized mouth movement, no added dialogue or subtitles. If no dialogue is written, use natural sound.'].filter(Boolean).join('\n');
}
