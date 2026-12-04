// Supabase Edge Function. Only SUPABASE_SERVICE_ROLE_KEY is privileged;
// it is supplied by the server environment and must never reach the client.
const publicKey = 'sb_publishable_GojZWUMuPRTeuyDLxuzgVQ_-IyJsfbj';
const base = Deno.env.get('SUPABASE_URL')!;
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const origins = ['https://www.takecut.com.br', 'https://takecut.com.br'];
const choices: Record<string,string[]> = {
  business_type: ['Empresa','Infoprodutor','Negócio local','Criador de conteúdo','Outro'],
  video_objective: ['Vender produto/serviço','Anúncios (tráfego pago)','Conteúdo para redes sociais','Fortalecer marca','Outro'],
  recorded_material: ['Sim, já tenho tudo','Tenho parcialmente','Não tenho nada'],
  estimated_budget: ['Até R$300','R$300 - R$800','R$800 - R$2.000','Acima de R$2.000'],
  deadline: ['Urgente (até 3 dias)','Essa semana','Sem pressa']
};
const statuses = ['Novo','Em análise','Contato realizado','Em negociação','Orçamento enviado','Fechado','Perdido'];
const columns = 'id,created_at,updated_at,email,name,whatsapp,instagram_or_website,business_type,business_type_other,video_objective,video_objective_other,recorded_material,video_idea,estimated_budget,deadline,status,admin_notes,source_page,cta_location';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function digest(value:string) {
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function db(path:string, method='GET', body?:unknown, token=secret) {
  return fetch(base+'/rest/v1/'+path,{method,headers:{apikey:token===secret?secret:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)});
}
async function limit(subject:string,max:number,seconds:number) {
  const r = await db('rpc/consume_request_limit','POST',{subject:await digest(subject),max_attempts:max,window_seconds:seconds});
  return r.ok && await r.json() === true;
}
async function readJSON(req:Request) {
  if (!req.headers.get('content-type')?.includes('application/json')) throw Error('invalid');
  const reader=req.body?.getReader(); if(!reader) throw Error('invalid');
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>24576){await reader.cancel();throw Error('invalid');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  const data=JSON.parse(new TextDecoder().decode(bytes));
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid');return data;
}
function validate(input:Record<string,unknown>) {
  const data:Record<string,string|null>={}, errors:Record<string,string>={};
  const sizes:Record<string,number>={email:254,name:150,whatsapp:30,instagram_or_website:500,business_type:80,business_type_other:500,video_objective:80,video_objective_other:500,recorded_material:80,video_idea:10000,estimated_budget:80,deadline:80,source_page:200,cta_location:60};
  const optional=['instagram_or_website','business_type_other','video_objective_other','estimated_budget','source_page','cta_location'];
  for(const [k,max] of Object.entries(sizes)){
    const v=input[k];if(v!==undefined&&v!==null&&typeof v!=='string'){errors[k]='Valor inválido.';continue;}
    data[k]=typeof v==='string'?v.trim()||null:null;
    if(!data[k]&&!optional.includes(k))errors[k]='Este campo é obrigatório.';
    if(data[k] && (data[k]!.length>max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(data[k]!)))errors[k]='Texto inválido ou muito longo.';
  }
  if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))errors.email='Informe um e-mail válido.';
  if(data.email)data.email=data.email.toLowerCase();
  if(data.whatsapp){const original=data.whatsapp;let digits=original.replace(/\D/g,'');if(!original.startsWith('+')&&[10,11].includes(digits.length))digits='55'+digits;data.whatsapp='+'+digits;if(!/^\+[1-9][0-9]{7,14}$/.test(data.whatsapp))errors.whatsapp='Informe um número de WhatsApp válido, com DDI.';}
  for(const [k,values] of Object.entries(choices))if(data[k]&&!values.includes(data[k]!))errors[k]='Selecione uma opção válida.';
  for(const k of ['business_type','video_objective']){if(data[k]==='Outro'&&!data[k+'_other'])errors[k]='Descreva a opção Outro.';if(data[k]!=='Outro')data[k+'_other']=null;}
  if(data.source_page && !/^\/[a-zA-Z0-9/_-]*$/.test(data.source_page))data.source_page=null;
  if(data.cta_location && !/^[a-z_-]{1,60}$/.test(data.cta_location))data.cta_location=null;
  if(!uuid.test(String(input.submission_token)))errors.submission_token='Recarregue a página e tente novamente.';
  return {data,errors};
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get('origin')||'';
  const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'private, no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Vary':'Origin','Access-Control-Allow-Headers':'apikey, authorization, content-type','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'};
  if(origins.includes(origin))headers['Access-Control-Allow-Origin']=origin;
  const out=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!origins.includes(origin))return out({error:'Origem não autorizada.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.headers.get('apikey')!==publicKey)return out({error:'Acesso não autorizado.'},401);
  const action=new URL(req.url).searchParams.get('action')||'submit';
  try {
    if(action==='challenge'&&req.method==='GET'){
      const issued=Date.now(),nonce=crypto.randomUUID();return out({issued,nonce,signature:await digest(issued+':'+nonce)});
    }
    if(action==='submit'&&req.method==='POST'){
      const input=await readJSON(req),{data,errors}=validate(input);
      if(Object.keys(errors).length)return out({errors},422);
      if(input.company_fax)return out({error:'Não foi possível enviar.'},422);
      const c=input.challenge;
      if(!c||!Number.isInteger(c.issued)||!uuid.test(String(c.nonce))||Date.now()-c.issued<1500||Date.now()-c.issued>7200000||c.signature!==await digest(c.issued+':'+c.nonce))return out({error:'Validação expirada. Tente novamente.'},409);
      const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',').at(-1)!.trim();
      if(!await limit('ip:'+ip,20,3600)||!await limit('email:'+data.email,5,3600)||!await limit('global',300,3600))return out({error:'Muitas tentativas. Aguarde um pouco antes de tentar novamente.'},429);
      const hash=await digest(JSON.stringify(data));
      const old=await db('project_requests?submission_token=eq.'+input.submission_token+'&select=payload_hash');
      if(!old.ok)throw Error('db');const previous=await old.json();
      if(previous.length)return previous[0].payload_hash===hash?out({saved:true}):out({error:'Reenvio incompatível. Atualize a página.'},409);
      const r=await db('project_requests','POST',{...data,submission_token:input.submission_token,payload_hash:hash});
      if(r.status===409){const retry=await db('project_requests?submission_token=eq.'+input.submission_token+'&select=payload_hash');const rows=retry.ok?await retry.json():[];if(rows[0]?.payload_hash===hash)return out({saved:true});}
      if(!r.ok)throw Error('db');return out({saved:true},201);
    }
    // Private operations: validate identity with Auth, then apply database RLS
    // using the user's token (never the privileged key).
    const token=req.headers.get('authorization')?.replace(/^Bearer /,'');
    if(!token)return out({error:'Entre na sua conta.'},401);
    const userResponse=await fetch(base+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:'Bearer '+token}});
    if(!userResponse.ok)return out({error:'Sessão expirada.'},401);
    const user=await userResponse.json();
    if(user.id!=='b3d900a2-fb35-4982-b7b1-0b250a47bc0b'||user.email?.toLowerCase()!=='takecutedit@gmail.com'||!user.email_confirmed_at)return out({error:'Acesso restrito.'},403);
    const permitted=await db('rpc/takecut_owner_access','POST',{},token);
    if(!permitted.ok||await permitted.json()!==true)return out({error:'Sessão não autorizada.'},403);
    if(action==='list'&&req.method==='GET'){
      const page=Math.max(0,Number(new URL(req.url).searchParams.get('page'))||0);
      const r=await db('project_requests?select='+columns+'&order=created_at.desc&limit=100&offset='+Math.min(page,10000)*100,'GET',undefined,token);
      if(!r.ok)throw Error('db');return out({rows:await r.json()});
    }
    if(action==='update'&&req.method==='PATCH'){
      const input=await readJSON(req);if(!uuid.test(input.id)||!statuses.includes(input.status)||typeof input.admin_notes!=='string'||input.admin_notes.length>10000)return out({error:'Dados inválidos.'},422);
      const r=await db('project_requests?id=eq.'+input.id+'&select='+columns,'PATCH',{status:input.status,admin_notes:input.admin_notes||null},token);
      if(!r.ok)throw Error('db');const rows=await r.json();return rows.length?out({row:rows[0]}):out({error:'Solicitação não encontrada.'},404);
    }
    if(action==='delete'&&req.method==='DELETE'){
      const input=await readJSON(req);if(!uuid.test(input.id))return out({error:'Dados inválidos.'},422);
      // Minimal response avoids accidentally requesting private idempotency columns.
      const r=await fetch(base+'/rest/v1/project_requests?id=eq.'+input.id,{method:'DELETE',headers:{apikey:publicKey,Authorization:'Bearer '+token,Prefer:'return=minimal'}});
      if(!r.ok)throw Error('db');return out({deleted:true});
    }
    return out({error:'Operação não disponível.'},405);
  } catch {return out({error:'Não conseguimos transmitir sua solicitação. Tente novamente.'},503);}
});
