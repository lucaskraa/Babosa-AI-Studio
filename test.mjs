import assert from 'node:assert/strict';
import {plan,promptFor,total} from './plan.mjs';
import {handle} from './worker.mjs';
class Store{constructor(){this.map=new Map();}async put(k,v){this.map.set(k,v);}async get(k,opt){const v=this.map.get(k);return v===undefined?null:opt?.type==='json'?JSON.parse(v):v;}async delete(k){this.map.delete(k);}}
const env={STUDIO_ACCESS:'private-test',STUDIO_ORIGIN:'https://lucaskraa.github.io',AGNES_API_KEY:'mock-only-key',FREE_PROMOTION_CONFIRMED:'yes',STORE:new Store()};
const mk=(path,{method='GET',value,token='private-test',type='application/json'}={})=>new Request('https://example.workers.dev'+path,{method,headers:{authorization:'Bearer '+token,origin:env.STUDIO_ORIGIN,'content-type':type},body:value instanceof ArrayBuffer?value:value===undefined?undefined:JSON.stringify(value)});
let calls=0,fail=false;
const fake=async(url,opt)=>{
 if(url.endsWith('/v1/videos')){calls++;const b=JSON.parse(opt.body);assert.equal(b.model,'agnes-video-2.5-flash');assert.equal(b.size,'720P');assert.equal(b.seconds,'12');assert.equal(b.mode,'reference');assert.equal(b.images.length,1);assert(b.images[0].startsWith('https://example.workers.dev/ref/'));assert.equal(opt.headers.authorization,'Bearer mock-only-key');if(fail)return Response.json({error:{message:'video_queue_full'}},{status:503});return Response.json({video_id:'video_mock1'});}
 if(url.startsWith('https://apihub.agnes-ai.com/agnesapi?')){assert(url.includes('model_name=agnes-video-2.5-flash'));return Response.json({status:'completed',progress:100,url:'https://cdn.example.org/test.mp4'});}
 if(url==='https://cdn.example.org/test.mp4')return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'video/mp4'}});
 throw Error(url);
};
let r=await handle(mk('/api/health',{token:'bad'}),env,fake);assert.equal(r.status,401);
r=await handle(mk('/api/health'),{...env,FREE_PROMOTION_CONFIRMED:'no'},fake);assert.equal(r.status,503);assert.equal(calls,0);
r=await handle(mk('/api/health'),env,fake);assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),env.STUDIO_ORIGIN);
r=await handle(mk('/api/ref',{method:'POST',value:new Uint8Array([1,2,3]).buffer,type:'image/jpeg'}),env,fake);assert.equal(r.status,200);const {id}=await r.json();
r=await handle(mk('/ref/'+id,{token:'bad'}),env,fake);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');assert.equal((await r.arrayBuffer()).byteLength,3);
const payload={prompt:'teste',seconds:12,ratio:'9:16',refs:[id],requestId:'req-1'};
r=await handle(mk('/api/create',{method:'POST',value:{...payload,seconds:13}}),env,fake);assert.equal(r.status,400);
r=await handle(mk('/api/create',{method:'POST',value:payload}),env,fake);assert.equal(r.status,200);assert.equal((await r.json()).videoId,'video_mock1');assert.equal(calls,1);
r=await handle(mk('/api/create',{method:'POST',value:payload}),env,fake);assert.equal(r.status,200);assert.equal(calls,1);
r=await handle(mk('/api/create',{method:'POST',value:{...payload,requestId:'req-2'}}),env,fake);assert.equal(r.status,429);assert.equal(calls,1);
r=await handle(mk('/api/status?id=video_mock1'),env,fake);assert.equal((await r.json()).status,'completed');
r=await handle(mk('/api/file?id=video_mock1'),env,fake);assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,3);
await env.STORE.delete('last-create');fail=true;
r=await handle(mk('/api/create',{method:'POST',value:{...payload,requestId:'req-2'}}),env,fake);assert.equal(r.status,503);
assert.equal(await env.STORE.get('request:req-2'),null);
for(const target of [30,60,80,90,120,180,300]){const p=plan('Uma família de ratos conversa.',{target});assert(total(p)>=target);assert(p.every(s=>s.seconds>=4&&s.seconds<=12));assert.equal(new Set(p.map(s=>s.id)).size,p.length);}
assert.equal(plan('Uma família de ratos conversa.',{target:80}).length,7);
const text='Pai: '+Array.from({length:70},(_,i)=>'palavra'+i).join(' ')+'\nFilho: Valeu!';
const p=plan(text,{target:80});assert.equal(p.flatMap(s=>s.lines).filter(l=>l.speaker==='Pai').map(l=>l.text).join(' '),text.split('\n')[0].slice(5));
assert(promptFor(plan('Pai: oi',{target:30,references:2})[0]).includes('<Picture 2>'));
console.log('PASS: planejamento 30–300s, falas preservadas, referência, autenticação, bloqueio de gasto, API simulada, idempotência, fila, status e download.');
