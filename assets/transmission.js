/* Personal answers and admin tokens remain in memory, never localStorage. */
(() => {
 'use strict';
 const base='https://onezlzixbvotmfiybben.supabase.co',key='sb_publishable_GojZWUMuPRTeuyDLxuzgVQ_-IyJsfbj';
 const endpoint=base+'/functions/v1/project-requests';
 const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
 const text=(tag,value,className)=>{const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el;};
 const track=(event,props={})=>{try{if(localStorage.getItem('takecut_cookie_consent_v2')==='accepted'&&typeof window.gtag==='function')window.gtag('event',event,{...props,device_type:matchMedia('(max-width:700px)').matches?'mobile':'desktop'});}catch{}};
 async function api(action,{method='GET',body,token}={}){
   const r=await fetch(endpoint+'?action='+action,{method,cache:'no-store',headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(25000)});
   let data;try{data=await r.json();}catch{data={error:'Serviço temporariamente indisponível.'};}
   if(!r.ok){const e=Error(data.error||'Verifique os campos informados.');e.status=r.status;e.fields=data.errors;throw e;}return data;
 }
 const source={source_page:'/',cta_location:'direct'};
 try{const value=JSON.parse(sessionStorage.getItem('takecut_request_source')||'null');if(value&&/^\/[a-zA-Z0-9/_-]*$/.test(value.source_page)&&/^[a-z_-]+$/.test(value.cta_location))Object.assign(source,value);}catch{}
 $$('[data-request-cta]').forEach(a=>a.addEventListener('click',()=>{const v={source_page:location.pathname,cta_location:a.dataset.requestCta};try{sessionStorage.setItem('takecut_request_source',JSON.stringify(v));}catch{}track('project_request_click',v);}));
 const floating=$('.request-floating');
 if(floating){
  const visible=el=>{const r=el.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.width>0;};
  const update=()=>{const hero=$('.hero'),keyboard=window.visualViewport&&visualViewport.height<innerHeight*.75;floating.hidden=innerWidth>700||scrollY<250||(hero&&visible(hero))||!!$('dialog[open]')||!!$('.cookie-consent.is-visible')||keyboard||$$('[data-request-cta]').some(el=>!floating.contains(el)&&!el.closest('.mobile-menu')&&visible(el));};
  const observer=new IntersectionObserver(update);$$('.hero,[data-request-cta]').filter(el=>!floating.contains(el)).forEach(el=>observer.observe(el));
  new MutationObserver(update).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','class']});addEventListener('scroll',update,{passive:true});addEventListener('resize',update);visualViewport?.addEventListener('resize',update);update();
 }
 const form=$('#projectRequest');
 if(form){
  let step=0,busy=false,started=false,challenge=null;
  const steps=$$('.request-step',form),next=$('#requestNext'),back=$('#requestBack'),message=$('#requestMessage');
  let token=crypto.randomUUID();
  const loadChallenge=()=>api('challenge').then(v=>challenge=v).catch(()=>challenge=null);
  loadChallenge();track('project_form_view',source);
  const move=i=>{step=i;steps.forEach((s,j)=>s.hidden=j!==i);$$('.request-progress li').forEach((li,j)=>{li.classList.toggle('complete',j<i);if(j===i)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});back.hidden=i===0;next.textContent=i===2?'Enviar projeto':'Continuar';$('h2',steps[i]).focus();};
  function validate(index){
   let first=null;
   $$('.request-field',steps[index]).forEach(group=>{
    const inputs=$$('input,textarea',group),field=inputs[0],error=$('.request-error',group);let msg='';
    if(field.type==='radio'){
     const checked=$('input:checked',group);if(field.required&&!checked)msg='Este campo é obrigatório.';
     const other=$('.request-other input',group);if(checked?.value==='Outro'&&!other?.value.trim())msg='Descreva a opção Outro.';
    }else if(field.required&&!field.value.trim())msg='Este campo é obrigatório.';
    else if(field.type==='email'&&field.value&&!field.validity.valid)msg='Informe um e-mail válido.';
    else if(field.name==='whatsapp'&&field.value){const n=field.value.replace(/\D/g,'');if(!/^[1-9][0-9]{7,14}$/.test(n))msg='Informe um número de WhatsApp válido, incluindo o DDI para números internacionais.';}
    error.textContent=msg;inputs.forEach(i=>i.setAttribute('aria-invalid',String(!!msg)));if(msg&&!first)first=field;
   });if(first){first.focus();return false;}return true;
  }
  form.addEventListener('input',e=>{if(!started){track('project_form_started',source);started=true;}if(e.target.tagName==='TEXTAREA'){e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,500)+'px';}});
  form.addEventListener('change',e=>{if(e.target.type==='radio'){const g=e.target.closest('.request-field'),other=$('.request-other',g);if(other){other.hidden=e.target.value!=='Outro';$('input',other).required=!other.hidden;}}});
  $$('[data-clear]',form).forEach(b=>b.addEventListener('click',()=>{$$('input',b.closest('.request-field')).forEach(i=>i.checked=false);}));
  back.addEventListener('click',()=>{if(!busy)move(step-1);});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(busy||!validate(step))return;
   if(step<2){track('project_form_step_completed',{...source,step_number:step+1});move(step+1);return;}
   for(let i=0;i<3;i++)if(!validate(i)){move(i);validate(i);return;}
   busy=true;next.disabled=back.disabled=true;next.textContent='Transmitindo seu projeto...';message.textContent='';
   try{
    if(!challenge)await loadChallenge();if(!challenge)throw Error('Não conseguimos transmitir sua solicitação. Tente novamente.');
    const body=Object.fromEntries(new FormData(form));
    // Neutral textarea avoids contact autofill populating the anti-spam trap.
    // Keep the API's existing honeypot contract and all server protections.
    body.company_fax=body.request_check||'';delete body.request_check;
    Object.assign(body,source,{submission_token:token,challenge});
    const result=await api('submit',{method:'POST',body});if(result.saved!==true)throw Error('Não foi possível confirmar o envio.');
    try {window.takecutLeadConversion?.(result,token);} catch (_) {}
    track('project_form_step_completed',{...source,step_number:3});track('project_form_submitted',source);form.reset();challenge=null;
    const card=$('#requestCard');card.replaceChildren();const success=text('div','','request-success');success.setAttribute('role','status');
    const animation=text('div','','abduction');animation.setAttribute('aria-hidden','true');animation.append(text('div','','ufo'),text('div','','signal'));success.append(animation,text('p','TRANSMISSÃO CONCLUÍDA','request-kicker'),text('h2','Sinal recebido.'),text('p','Sua ideia acaba de entrar no universo Take Cut. Em breve, nossa equipe entrará em contato.'));
    const portfolio=text('a','Explorar nossos trabalhos','button button-accent');portfolio.href='/portfolio/';const home=text('a','Voltar para o início','request-clear');home.href='/';success.append(portfolio,document.createElement('br'),home);card.append(success);card.tabIndex=-1;card.focus();
   }catch(error){message.textContent=error.status?error.message:'Não conseguimos transmitir sua solicitação. Tente novamente.';track('project_form_error',{...source,step_number:step+1});if(error.status===409)await loadChallenge();if(error.fields){for(const [name,msg] of Object.entries(error.fields)){const el=$('#error-'+name);if(el)el.textContent=msg;}const group=steps.findIndex(s=>Object.keys(error.fields).some(k=>$('[name="'+k+'"]',s)));if(group>=0)move(group);}next.textContent='Enviar projeto';next.disabled=back.disabled=false;busy=false;}
  });
 }
})();
