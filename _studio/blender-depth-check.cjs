const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'assets/studio.js'),'utf8').split('// Blender card: independent')[1];
function test(matches){
 const handlers={},values={},classes=new Set(),queue=new Map();let id=0,observer;
 const card={style:{setProperty:(k,v)=>values[k]=v,removeProperty:k=>delete values[k]},classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},addEventListener:(k,v)=>handlers[k]=v,removeEventListener:k=>delete handlers[k],getBoundingClientRect:()=>({left:0,top:0,width:1000,height:350})};
 const media={matches,addEventListener:(k,v)=>media.change=v};
 const bodyClasses=new Set();const doc={hidden:false,body:{classList:{contains:c=>bodyClasses.has(c)}},querySelectorAll:()=>[card],addEventListener:(k,v)=>doc[k]=v};
 vm.runInNewContext('// Blender card: independent'+source,{matchMedia:()=>media,document:doc,MutationObserver:class{constructor(cb){observer=cb}observe(){}},requestAnimationFrame:cb=>{queue.set(++id,cb);return id},cancelAnimationFrame:n=>queue.delete(n)});
 function settle(){let n=0;while(queue.size){if(++n>250)throw Error('RAF failed to settle');const batch=[...queue.values()];queue.clear();batch.forEach(cb=>cb());}return n;}
 if(!matches){assert.equal(handlers.pointermove,undefined);assert.equal(queue.size,0);return;}
 handlers.pointermove({pointerType:'touch',clientX:1000,clientY:350});assert.equal(queue.size,0);
 handlers.pointermove({pointerType:'mouse',clientX:1000,clientY:350});settle();
 assert.ok(parseFloat(values['--depth-x'])>15.9);assert.ok(parseFloat(values['--depth-bg-x'])< -7.9);assert.ok(parseFloat(values['--depth-scale'])<=1.025);
 handlers.pointerleave();settle();assert.ok(Math.abs(parseFloat(values['--depth-x']))<.02);assert.ok(!classes.has('depth-active'));
 bodyClasses.add('motion-paused');observer();assert.equal(handlers.pointermove,undefined);assert.equal(Object.keys(values).length,0);
 bodyClasses.clear();observer();media.matches=false;media.change();assert.equal(handlers.pointermove,undefined);assert.equal(queue.size,0);
}
test(true);test(false);
for(const file of ['index.html','portfolio/index.html']){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const before=execFileSync('git',['show',`origin/main:${file}`],{cwd:root,encoding:'utf8'});
 const card=s=>s.match(/<a class="collection-link blender-depth"[\s\S]*?<\/a>/)[0];
 const clean=s=>card(s).replace(/<span class="depth-scene"[\s\S]*?<span class="depth-character"><\/span><\/span>/,'');
 assert.equal(clean(html),clean(before),'Existing picture, text and link changed');
}
console.log('PASS: independent layer directions; bounded scale; touch/mobile/reduced-motion gate; pause and breakpoint cleanup; RAF stops; original mobile markup and destinations preserved on both pages.');
