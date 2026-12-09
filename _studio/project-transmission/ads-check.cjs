const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('assets/analytics.js','utf8');
const token='12345678-1234-4234-8234-123456789012';
const saved=new Map();
function boot(choice='accepted',blocked=false){
 const window={};const context={window,localStorage:{getItem:()=>choice},sessionStorage:{getItem:k=>{if(blocked)throw Error('blocked');return saved.get(k)},setItem:(k,v)=>saved.set(k,v)}};
 vm.runInNewContext(source,context);return window;
}
const events=w=>w.dataLayer.filter(a=>a[0]==='event'&&a[1]==='conversion');
let w=boot();assert.equal(events(w).length,0,'Page load has no conversion');
for(const result of [undefined,{}, {saved:false},{error:'network'}, {errors:{email:'invalid'}}])assert.equal(w.takecutLeadConversion(result,token),false);
assert.equal(events(w).length,0,'Errors and incomplete results do not convert');
assert.equal(w.takecutLeadConversion({saved:true},token),true);
assert.equal(w.takecutLeadConversion({saved:true},token),false);
assert.equal(events(w).length,1,'Duplicate click is deduplicated');
assert.deepEqual(Object.keys(events(w)[0][2]).sort(),['currency','send_to','transaction_id','value']);
assert.equal(events(w)[0][2].send_to,'AW-17039172373/Vt2JCM3DmsgdEJXG9Lw_');
w=boot();assert.equal(events(w).length,0,'Reload does not convert');
assert.equal(w.takecutLeadConversion({saved:true},token),false,'Same token after reload');
assert.equal(w.takecutLeadConversion({saved:true},'22345678-1234-4234-8234-123456789012'),true,'New legitimate request');
for(const choice of [null,'rejected'])assert.equal(boot(choice).takecutLeadConversion({saved:true},token),false);
assert.equal(boot('accepted',true).takecutLeadConversion({saved:true},token),false,'Blocked storage fails safely');
w=boot();w.gtag=()=>{throw Error('blocked')};assert.equal(w.takecutLeadConversion({saved:true},'32345678-1234-4234-8234-123456789012'),false);
const form=fs.readFileSync('assets/transmission.js','utf8');
assert.equal((form.match(/takecutLeadConversion/g)||[]).length,1);
assert.ok(form.indexOf('takecutLeadConversion')>form.indexOf('if(result.saved!==true)'));
assert.ok(form.indexOf('takecutLeadConversion')<form.indexOf('form.reset()'));
console.log('PASS: conversion unit tests, consent, exact destination, no PII fields, duplicates, reload, new request and blocked tracking. Form hook only after saved=true.');
