const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setTimeout(r,2));
function abrir(rol,notas=[]){
 const w=new JSDOM('<ul><li data-x="N1"></li><li data-x="N2"></li></ul>',{runScripts:'outside-only'}).window;
 w.esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 w.S={sesion:{rol},data:{roles_v2:true}};w.calls=[];
 w.api=async(a,b)=>{w.calls.push([a,b]);if(b.op==='guardar'){notas=[{ref:b.ref,sugerencia:b.sugerencia,comentario:b.comentario,por:'Demo',fecha:'31/12/2026 10:00'}];return {ok:true};}
  return {ok:true,puede:rol.startsWith('ASIS_'),notas};};
 w.eval(fs.readFileSync('revision-previa.js','utf8')+'\nwindow.POIRevision=POIRevision;');
 w.items=[...w.document.querySelectorAll('li')].map(el=>({el,ref:el.dataset.x}));
 return w;
}
test('el asistente prepara la revisión y no puede sugerir observar sin explicar',async()=>{
 const w=abrir('ASIS_UP'), li=w.items[0].el;
 await w.POIRevision.decorar('NMP',w.items,()=>true);
 li.querySelector('[data-previa-abrir]').click();
 const f=li.querySelector('form'), enviar=()=>f.onsubmit(new w.Event('submit',{cancelable:true}));
 enviar();assert.match(li.textContent,/Elige «Conforme»/);
 f.elements.s.value='OBSERVAR';f.elements.c.value='corto';enviar();assert.match(li.textContent,/mínimo 10/);
 assert.equal(w.calls.length,1);
 f.elements.c.value='Falta el sustento <b>';await enviar();await tick();
 assert.match(li.textContent,/Sugiere observar.*Falta el sustento <b>/);assert.equal(li.querySelector('b'),null);
 assert.equal(li.querySelectorAll('[data-previa]').length,1);
 assert.ok(w.items[1].el.querySelector('[data-previa-abrir]'));w.close();
});
test('el sectorista ve la sugerencia sin poder cambiarla; la unidad y el otro lado no la consultan',async()=>{
 const n=[{ref:'N1',sugerencia:'OBSERVAR',comentario:'Falta el sustento',por:'Demo',fecha:'x'},{ref:'N2',sugerencia:'CONFORME',comentario:'',por:'Demo',fecha:'x'}];
 const w=abrir('SEC_UP',n);await w.POIRevision.decorar('NMP',w.items,()=>true);
 assert.match(w.items[0].el.textContent,/Sugiere observar/);assert.equal(w.document.querySelector('button'),null);
 assert.equal(w.POIRevision.texto('NMP','N1'),'Falta el sustento');assert.equal(w.POIRevision.texto('NMP','N2'),'');w.close();
 for(const rol of ['UNIDAD','SEC_UPO','ASIS_UPO','JEFE_UO']){const z=abrir(rol,n);await z.POIRevision.decorar('NMP',z.items,()=>true);assert.equal(z.calls.length,0);z.close();}
});
