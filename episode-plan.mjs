export const EXAMPLE = `# A decepção da família
Cena 1 — A revelação
Uma família de ratos está almoçando. O pai veste a camisa do Corinthians. O filho está nervoso.
Filho: Pai, você me amaria independentemente das minhas escolhas?
Pai: Claro, filho. Você é meu maior orgulho.
Filho: Então, pai... eu sou Bambi.
Pai: Você é o quê?
O filho abre o moletom e revela uma camisa rosa do São Paulo.
Filho: Agora eu sou são-paulino.
Pai: PUTA QUE PARIU, CLEIDE!
Mãe: Nossa, mas a camisa é bonita.
Pai: BONITA É O CARALHO, CLEIDE!
Cena 2 — A decepção
O pai se levanta indignado. O filho continua comendo tranquilamente.
Pai: Eu paguei seu batizado, sua escola, sua escolinha de futebol... PRA ISSO?!
Filho: Pai, é só um time.
Pai: SÓ UM TIME?! Eu coloquei o hino do Corinthians pra tocar quando você nasceu!
Filho: E eu nem tinha como reclamar.
Pai: CLEIDE, FALA ALGUMA COISA PRA ESSE DESGRAÇADO!
Mãe: Ai, amor, deixa o menino ser feliz.
Pai: FELIZ?! AQUI NESSA CASA NINGUÉM É FELIZ! AQUI É CORINTHIANS!
Cena 3 — O segredo de Cleide
A mãe suspira, coloca os talheres na mesa e olha seriamente para o marido.
Mãe: Já que estamos falando de futebol... preciso te contar uma coisa também.
A mãe tira o avental e revela uma camisa do Palmeiras.
Pai: NÃO... VOCÊ NÃO, CLEIDE!
Mãe: Sou palmeirense, amor. Sempre fui.
Pai: VINTE ANOS DORMINDO COM UMA PALMEIRENSE?!
Mãe: Pelo menos meu time tem Mundial.
Filho: Mas não tem, mãe.
Mãe: Ah, não fode, meu!
O pai começa a chorar, olhando para o escudo do Corinthians na parede.
Pai: Onde foi que eu errei, meu Deus?
Zoom dramático no rosto do pai. Tela preta no final.`;
const voices=['Ryan','Vivian','Aiden','Serena','Eric','Sohee','Dylan'];
export const wordCount=s=>s.trim().split(/\s+/).filter(Boolean).length;
export function splitWords(text,max=11){
 const words=text.trim().split(/\s+/).filter(Boolean), result=[];
 while(words.length){let n=Math.min(max,words.length);if(words.length>max){for(let i=n;i>=Math.ceil(n*.6);i--){if(/[.!?;,…]$/.test(words[i-1])){n=i;break;}}}result.push(words.splice(0,n).join(' '));}
 return result;
}
export function voiceDefaults(name,i=0){
 const s=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 if(/mae|cleide|avo|mulher|mother/.test(s))return ['Vivian','Mulher brasileira adulta, natural, expressiva e irônica, pronúncia clara.'];
 if(/filho|menino|jovem|son/.test(s))return ['Aiden','Homem brasileiro jovem, natural, ligeiramente nervoso, fala coloquial.'];
 if(/pai|father|marido/.test(s))return ['Ryan','Homem brasileiro de meia idade, voz grave, dramática, indignação cômica.'];
 return [voices[i%voices.length],'Voz brasileira natural, expressiva, pronúncia clara.'];
}
export function planEpisode(script,target=80,format='vertical',direction=''){
 if(!script.trim())throw Error('Cole um roteiro ou prompt primeiro.');
 target=Math.max(80,Math.min(600,Number(target)||80));
 const shots=[],speakerMap=new Map();
 let setting='',heading='',pending=[],lastAction='';
 const add=(action,character='',speech='')=>{
  if(character&&!speakerMap.has(character))speakerMap.set(character,voiceDefaults(character,speakerMap.size));
  const [speaker,style]=speakerMap.get(character)||['Ryan','Som ambiente natural, sem fala.'];
  const seconds=speech?Math.min(5,Math.max(2,Math.ceil(wordCount(speech)/2.5+.35))):3;
  shots.push({id:'shot-'+shots.length,seconds,character,speech,speaker,style,format,model:'ltx',seed:42+shots.length,action,heading,context:setting,direction,video:null,audio:null});
 };
 const clean=s=>s.replace(/\*\*/g,'').replace(/^\s*\*|\*\s*$/g,'').trim();
 const flush=()=>{if(pending.length){const text=pending.join(' ');for(const part of splitWords(text,35))add(part);pending=[];}};
 for(const line of script.split(/\r?\n/)){
  const v=clean(line);if(!v||/^[-—]{3,}$/.test(v))continue;
  if(/^#/.test(v)||/^(?:cena|scene|parte|ato)\s*\d+/i.test(v)){flush();heading=v.replace(/^#+\s*/,'');lastAction='';continue;}
  if(/^(?:estilo|formato|duração estimada|título|episódio \d+)\s*:/i.test(v))continue;
  if(/^continua\.{0,3}$/i.test(v))continue;
  const match=v.match(/^([\p{L}][\p{L}\p{N} ._'’()-]{0,36}):\s*[—–-]?\s*(.+)$/u);
  if(match){if(pending.length){lastAction=pending.join(' ');if(!setting)setting=lastAction;flush();}
   const name=match[1].trim();for(const part of splitWords(match[2],11))add((lastAction?lastAction+' ':'')+'Enquadramento no personagem '+name+' enquanto fala. Outros personagens reagem sem falar.',name,part);lastAction='';continue;
  }
  const directionText=v.replace(/^[-–—]\s*/,'');if(!setting)setting=directionText;
  pending.push(directionText);
 }
 flush();if(!shots.length)throw Error('O roteiro não contém ações ou falas.');
 const sum=()=>shots.reduce((n,s)=>n+s.seconds,0);
 // Use longer takes first; add original-context reaction shots only when needed.
 for(let i=0;sum()<target&&shots.some(s=>s.seconds<5);i=(i+1)%shots.length){if(shots[i].seconds<5)shots[i].seconds++;}
 while(sum()<target){
  const last=shots.at(-1);add('Plano de reação ou transição natural, mantendo o cenário e personagens; movimento discreto de câmera, sem diálogo adicional.');
  shots.at(-1).seconds=Math.min(5,Math.max(2,target-sum()+3));
 }
 return shots;
}
export function visualPrompt(s){
 const context=s.context&&s.context!==s.action?'Contexto visual de continuidade: '+s.context.slice(0,350)+'. ':'';
 return [s.direction||'Animação cinematográfica 3D, atuação natural, expressões claras, iluminação consistente.',context,s.heading?'Sequência '+s.heading+'.':'',s.action,s.character?'Apenas '+s.character+' fala. Os demais mantêm a boca fechada.':'Plano visual sem diálogo escrito; sons coerentes com a ação.', 'Manter identidade, roupas e cenário da imagem de referência quando fornecida; sem legendas, marca d’água ou texto.'].filter(Boolean).join(' ');
}
export const shotDuration=s=>Math.max(s.seconds,Number(s.videoSeconds)||0,Number(s.audioSeconds)||0);
export function totals(shots){return shots.reduce((a,s)=>a+shotDuration(s),0)}
