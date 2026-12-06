// The actual inference occurs in public Hugging Face Spaces, not in the browser.
export const PROVIDERS = Object.freeze({
  ltx: 'Lightricks/LTX-2.5',
  wanImage: 'zerogpu-aoti/wan2-2-fp8da-aoti-faster',
  voice: 'Qwen/Qwen3-TTS'
});
export const negative='Blurry, jitter, inconsistent characters, distorted hands and face, subtitles, text, watermark.';
export function videoRequest(scene, file=null){
  const seed=Math.max(0,Math.min(2147483647,Number(scene.seed)||0));
  const seconds=Math.max(1,Math.min(5,Number(scene.seconds)||3));
  const prompt=scene.prompt.trim();
  if(scene.model==='wan'){if(!file)throw Error('Envie uma imagem de referência para usar Wan.');return {provider:PROVIDERS.wanImage, endpoint:'/generate_video',args:[file,prompt,4,negative,seconds,1,1,seed,false]};}
  const speech=scene.speech.trim();
  const full=prompt+(speech?'\nThe speaking character says exactly this dialogue in Brazilian Portuguese (pt-BR): "'+speech+'". Voice and delivery: '+scene.style+'. Natural lip movements synchronized with speech, clear dialogue, subtle environmental sound. No subtitles.':'\nNatural ambient audio, no speech unless specified.');
  const vertical=scene.format==='vertical';
  return {provider:PROVIDERS.ltx,endpoint:'/run',args:[full,file,vertical?896:512,vertical?512:896,seconds,seed,'conv',false,false,false]};
}
export function voiceRequest(scene){
  const text=scene.speech.trim(),style=scene.style.trim()||'Natural Brazilian Portuguese conversation, expressive and clear.';
  return scene.speaker==='design'?{provider:PROVIDERS.voice,endpoint:'/generate_voice_design',args:[text,'Portuguese',style]}:{provider:PROVIDERS.voice,endpoint:'/generate_custom_voice',args:[text,'Portuguese',scene.speaker,style,'1.7B']};
}
export function outputFile(value,kind){
  if(!value||typeof value!=='object')return null;
  if(Array.isArray(value)){for(const v of value){const f=outputFile(v,kind);if(f)return f;}return null;}
  const url=value.url, mime=value.mime_type||'';
  if(typeof url==='string'&&(mime.startsWith(kind+'/')||(kind==='video'?/\.(mp4|webm|mov)(?:[?#]|$)/i:/\.(wav|mp3|flac|ogg|m4a)(?:[?#]|$)/i).test(url)))return url;
  for(const v of Object.values(value)){const f=outputFile(v,kind);if(f)return f;}return null;
}
let apiModule;
export async function moduleAPI(){if(!apiModule)apiModule=import('https://cdn.jsdelivr.net/npm/@gradio/client@2.8.0/dist/index.min.js').catch(e=>{apiModule=null;throw e;});return apiModule;}
export async function requestCloud(req,token,kind,ctx,report){
  let client,job,timer;
  const check=()=>{if(ctx.cancelled)throw Error('Tarefa cancelada.');};
  try{
    report('Conectando ao serviço de IA...');
    const mod=await moduleAPI();check();
    const destination=req.provider===PROVIDERS.ltx?"https://lightricks-ltx-2-5.hf.space":req.provider;
    client=await mod.Client.connect(destination,token?{token}:{});
    check();
    const args=req.args.map(x=>x instanceof Blob?mod.handle_file(x):x);
    job=client.submit(req.endpoint,args);ctx.job=job;
    timer=setTimeout(()=>{ctx.timedOut=true;ctx.cancelled=true;try{job.cancel();}catch{}},12*60*1000);
    let data=null;
    for await(const msg of job){
      check();
      if(msg.type==='status'){
        if(msg.stage==='error'||msg.success===false)throw Error(msg.message||'Erro no serviço remoto.');
        report(msg.stage==='pending'?'Na fila da GPU'+(Number.isFinite(msg.position)?' · posição '+msg.position:''):'GPU remota processando...'+(msg.message?' '+msg.message:''));
      }else if(msg.type==='data')data=msg.data;
    }
    check();
    const url=outputFile(data,kind);
    if(!url)throw Error('O serviço não retornou um arquivo de '+kind+'. '+(Array.isArray(data)&&typeof data[1]==='string'?data[1]:'Verifique o Space.'));
    const parsed=new URL(url);
    const expectedHost=req.provider.toLowerCase().replaceAll('/','-').replaceAll('_','-').replaceAll('.','-')+'.hf.space';
    if(parsed.protocol!=='https:'||parsed.hostname!==expectedHost)throw Error('Endereço de mídia inesperado.');
    report('Baixando resultado da nuvem...');
    const r=await fetch(url,{signal:ctx.controller.signal,headers:token?{Authorization:'Bearer '+token}:{}});
    if(!r.ok)throw Error('Não foi possível baixar o arquivo remoto (HTTP '+r.status+').');
    const blob=await r.blob();check();
    if(!blob.size)throw Error('O serviço retornou um arquivo vazio.');
    return blob;
  }catch(e){
    if(ctx.timedOut)throw Error('O serviço demorou demais. Tente novamente mais tarde.');
    if(ctx.cancelled)throw Error('Tarefa cancelada.');
    const msg=e?.message||String(e);
    if(/503|502|504|unavailable/i.test(msg))throw Error('O motor remoto está indisponível. Tente outra opção ou mais tarde. ('+msg+')');
    if(/quota|gpu time|exceeded|429/i.test(msg))throw Error('Cota ou fila do serviço remoto: '+msg+' · Você pode conectar sua conta gratuita ou tentar novamente mais tarde.');
    throw e;
  }finally{clearTimeout(timer);ctx.job=null;try{client?.close?.();}catch{}}
}
