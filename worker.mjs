// Cloudflare Worker: keys are server-side, never included in the public site.
const BASE='https://apihub.agnes-ai.com', MODEL='agnes-video-2.5-flash';
const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const idok=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(s);
const auth=(req,env)=>!!env.STUDIO_ACCESS&&req.headers.get('authorization')==='Bearer '+env.STUDIO_ACCESS;
const random=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
const key=(type,id)=>type+':'+id;
const fail=(msg,status)=>json({error:msg},status);
function cors(req,env,r){const origin=req.headers.get('origin');if(origin===env.STUDIO_ORIGIN){r=new Response(r.body,r);r.headers.set('access-control-allow-origin',origin);r.headers.set('vary','Origin');r.headers.set('access-control-allow-methods','GET, POST, OPTIONS');r.headers.set('access-control-allow-headers','Authorization, Content-Type');r.headers.set('access-control-expose-headers','Retry-After');}return r;}
async function upstream(fetcher,env,path,body){
 const res=await fetcher(BASE+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+env.AGNES_API_KEY,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 let data;try{data=await res.json();}catch{data={error:{message:'O provedor retornou uma resposta inválida.'}};}
 if(!res.ok){const msg=typeof data.detail==='string'?data.detail:typeof data.error==='string'?data.error:data.error?.message||data.message||('HTTP '+res.status);return {error:msg,status:res.status,retry:res.headers.get('retry-after')||'60'};}
 return {data};
}
async function route(req,env,fetcher){
 const u=new URL(req.url),p=u.pathname,method=req.method;
 if(method==='OPTIONS')return new Response(null,{status:204});
 // Unguessable, temporary URLs are needed by Agnes for reference assets.
 if(method==='GET'&&p.startsWith('/ref/')){
  const id=p.slice(5);if(!idok(id))return fail('Não encontrado',404);
  const data=await env.STORE.get(key('media',id),{type:'arrayBuffer'});if(!data)return fail('Referência expirou',404);
  const meta=await env.STORE.get(key('mime',id));if(!meta)return fail('Referência expirou',404);
  return new Response(data,{headers:{'content-type':meta,'cache-control':'private, max-age=60','x-content-type-options':'nosniff'}});
 }
 if(!auth(req,env))return fail('Acesso não autorizado. Configure o código privado do estúdio.',401);
 if(!env.AGNES_API_KEY||env.FREE_PROMOTION_CONFIRMED!=='yes')return fail('O motor está desativado até confirmar a elegibilidade gratuita. Nenhuma geração será cobrada.',503);
 if(method==='GET'&&p==='/api/health')return json({ready:true,model:MODEL,mode:'free-promotion-verified-by-owner'});
 if(method==='POST'&&p==='/api/ref'){
  const type=req.headers.get('content-type')?.split(';')[0];
  if(!['image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','audio/ogg','audio/mp4'].includes(type))return fail('Formato de referência inválido.',415);
  const data=await req.arrayBuffer();if(!data.byteLength||data.byteLength>10*1024*1024)return fail('Referência deve ter até 10 MB.',413);
  const id=random();await env.STORE.put(key('media',id),data,{expirationTtl:86400});await env.STORE.put(key('mime',id),type,{expirationTtl:86400});return json({id,expiresIn:86400});
 }
 if(method==='POST'&&p==='/api/create'){
  const supplied=await req.json(),{prompt,seconds,ratio,refs=[],audioRefs=[],requestId}=supplied;
  if(!idok(requestId)||typeof prompt!=='string'||!prompt.trim()||prompt.length>12000||!Number.isInteger(seconds)||seconds<4||seconds>12||!['9:16','16:9','1:1'].includes(ratio)||!Array.isArray(refs)||refs.length>5||!Array.isArray(audioRefs)||audioRefs.length>3||![...refs,...audioRefs].every(idok))return fail('Pedido inválido.',400);
  // Idempotency for retries. A timeout/ambiguous submission is held for manual inspection rather than duplicating a charge.
  const old=await env.STORE.get(key('request',requestId),{type:'json'});
  if(old)return json(old,old.uncertain?409:200);
  const all=[...refs,...audioRefs];for(const id of all)if(!await env.STORE.get(key('mime',id)))return fail('Referência expirou. Envie novamente.',400);
  const last=Number(await env.STORE.get('last-create')||0),remain=60000-(Date.now()-last);
  if(remain>0)return json({error:'Aguarde a janela gratuita de um pedido por minuto.'},429,{'retry-after':String(Math.ceil(remain/1000))});
  await env.STORE.put('last-create',String(Date.now()),{expirationTtl:120});
  await env.STORE.put(key('request',requestId),JSON.stringify({uncertain:true,error:'Pedido iniciado; estado ainda não confirmado.'}),{expirationTtl:86400});
  const body={model:MODEL,prompt,seconds:String(seconds),size:'720P',aspect_ratio:ratio,n:1,mode:all.length?'reference':'text'};
  if(refs.length)body.images=refs.map(x=>u.origin+'/ref/'+x);
  if(audioRefs.length)body.audios=audioRefs.map(x=>u.origin+'/ref/'+x);
  const r=await upstream(fetcher,env,'/v1/videos',body);
  if(r.error){if([400,401,402,403,429,503].includes(r.status))await env.STORE.delete(key('request',requestId));return json({error:r.error},r.status,{'retry-after':r.retry});}
  const id=r.data.video_id;if(!idok(id))return fail('API não retornou video_id. Não será reenviado automaticamente.',502);
  const record={videoId:id,status:'pending'};await env.STORE.put(key('job',id),JSON.stringify({id,status:'pending'}),{expirationTtl:604800});await env.STORE.put(key('request',requestId),JSON.stringify(record),{expirationTtl:604800});return json(record);
 }
 if(method==='GET'&&(p==='/api/status'||p==='/api/file')){
  const id=u.searchParams.get('id');if(!idok(id))return fail('ID inválido.',400);
  const job=await env.STORE.get(key('job',id),{type:'json'});if(!job)return fail('Job não encontrado.',404);
  if(p==='/api/file'){
   if(job.status!=='completed'||!job.url)return fail('O clipe ainda não está pronto.',409);
   const mediaUrl=new URL(job.url);if(mediaUrl.protocol!=='https:')return fail('URL de mídia inválida.',502);
   const response=await fetcher(mediaUrl.toString(),{redirect:'follow'});if(!response.ok)return fail('Falha ao recuperar vídeo.',502);
   return new Response(response.body,{headers:{'content-type':'video/mp4','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(job.status==='completed'||job.status==='failed')return json({status:job.status,progress:100,error:job.error});
  const r=await upstream(fetcher,env,'/agnesapi?video_id='+encodeURIComponent(id)+'&model_name='+MODEL);
  if(r.error)return json({error:r.error},r.status,{'retry-after':r.retry});
  const d=r.data,status=['completed','failed','pending','processing','queued'].includes(d.status)?d.status:'processing';
  if(status==='completed'){if(typeof d.url!=='string'||!d.url.startsWith('https://'))return fail('A API terminou sem URL de vídeo.',502);await env.STORE.put(key('job',id),JSON.stringify({id,status,url:d.url}),{expirationTtl:604800});}
  if(status==='failed')await env.STORE.put(key('job',id),JSON.stringify({id,status,error:d.error?.message||'Falha no motor de vídeo.'}),{expirationTtl:604800});
  return json({status,progress:Number(d.progress)||0,error:d.error?.message});
 }
 return fail('Rota não encontrada.',404);
}
export async function handle(req,env,fetcher=fetch){try{return cors(req,env,await route(req,env,fetcher));}catch{return cors(req,env,fail('Falha de comunicação. O pedido não será duplicado automaticamente.',502));}}
export default {fetch(req,env){return handle(req,env);}};
