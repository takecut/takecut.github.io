import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {parse} from '../../_security/node_modules/parse5/dist/index.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const nodes=n=>[n,...(n.childNodes||[]).flatMap(nodes)];
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;
const text=n=>(n.value||'')+(n.childNodes||[]).map(text).join('');
const all=nodes(parse(read('solicitar-video/index.html')));
const fields=JSON.parse(read('_studio/project-transmission/fields.json')).flatMap(s=>s.fields);
assert.equal(fields.length,10);assert.equal(fields.filter(f=>f.required).length,8);
for(const field of fields){
 const group=all.find(n=>attr(n,'data-field')===field.id);assert.ok(group,field.id);
 const label=nodes(group).find(n=>['legend','label'].includes(n.tagName));
 assert.ok(text(label).startsWith(field.label),field.id+' exact question');
 const inputs=nodes(group).filter(n=>attr(n,'name')===field.id);
 assert.equal(inputs.length,field.options?.length||1,field.id+' controls');
 for(const input of inputs)assert.equal(attr(input,'required')!==undefined,field.required,field.id+' required state');
 if(field.options)assert.deepEqual(inputs.map(n=>attr(n,'value')),field.options);
}
assert.equal(all.filter(n=>n.tagName==='h1').length,1);
assert.equal(all.filter(n=>n.tagName==='form').length,1);
const trap=all.find(n=>attr(n,'name')==='request_check');
assert.equal(trap?.tagName,'textarea');assert.equal(attr(trap,'autocomplete'),'off');
assert.equal(attr(trap,'tabindex'),'-1');
assert.ok(!all.some(n=>attr(n,'name')==='company_fax'),'No contact-like autofill target');
assert.ok(!read('solicitar-video/index.html').includes('transmission-admin.js'));
for(const route of ['admin/login/index.html','admin/solicitacoes/index.html']){
 const html=read(route);assert.match(html,/content="noindex,nofollow"/);
 assert.match(html,/transmission-admin\.js/);assert.ok(!html.includes('src="/assets/transmission.js'));
 assert.ok(!html.includes('TESTE VISUAL'));assert.ok(!html.includes('googletagmanager'));
}
assert.match(read('sitemap.xml'),/\/solicitar-video\//);assert.ok(!read('sitemap.xml').includes('/admin/'));
const home=read('index.html');
assert.ok(home.includes('data-request-cta="hero"'));
for(const place of ['header','mobile_menu','final'])assert.ok(home.includes('data-request-cta="'+place+'"'));
for(const place of ['after_portfolio','after_cases','services','footer','floating'])assert.ok(!home.includes('data-request-cta="'+place+'"'),place+' removed from home');
assert.ok(!home.includes('class="contact-meta"'));
assert.match(home,/<section class="final-cta shell" id="contact">[\s\S]*?href="\/solicitar-video\/"[^>]*>Começar um projeto<\/a><\/section>/);
assert.ok(!home.match(/<div class="hero-actions">[\s\S]*?<\/div>/)[0].includes('wa.me'));
assert.ok(!home.match(/<div class="menu-bottom">[\s\S]*?<\/div>/)[0].includes('wa.me'));
for(const route of ['planos/index.html','portfolio/index.html']){
 const ctas=[...read(route).matchAll(/data-request-cta="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ctas,['header','mobile_menu',route.startsWith('portfolio/')?'final':'plans_closing']);
 if(route.startsWith('planos/')) assert.match(read(route),/data-request-cta="plans_closing" href="\/solicitar-video\/">Começar um projeto/);
}
const pub=read('assets/transmission.js'),admin=read('assets/transmission-admin.js');
assert.match(pub,/body\.company_fax=body\.request_check\|\|'';delete body\.request_check/);
assert.match(read('_studio/project-transmission/api.ts'),/if\(input\.company_fax\)/,'Server honeypot remains enforced');
assert.ok(!pub.includes('loginForm'));assert.doesNotMatch(admin,/\blocalStorage\s*(?:\.\s*(?:getItem|setItem)|\[)/);
assert.match(admin,/addEventListener\('pagehide',lock\)/);
assert.ok(pub.indexOf('result.saved!==true')<pub.indexOf("track('project_form_submitted'"));
assert.ok(!pub.includes('innerHTML'));assert.ok(!admin.includes('innerHTML'));
assert.match(read('termos.html'),/Privacidade das solicitações de vídeo/);
console.log('PASS: exact 10 questions, 8 required fields, original options, CTA placements, private route isolation, safe rendering and retention notice.');
