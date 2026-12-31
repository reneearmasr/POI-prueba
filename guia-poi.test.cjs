const {test}=require('node:test'), assert=require('node:assert/strict'), {JSDOM}=require('jsdom'), {readFileSync}=require('node:fs');
const guia=readFileSync('guia-poi.js','utf8'), asis=readFileSync('asistente-poi.js','utf8');
function abrir(rol='UNIDAD', data={}){
 const dom=new JSDOM('<nav><button data-t="prog">Programación</button><button data-t="nmp">Mis Solicitudes</button></nav><button id="bActN">x</button><div id="tAsistente"></div>',{runScripts:'outside-only'}), w=dom.window;
 w.matchMedia=()=>({matches:true}); w.Element.prototype.scrollIntoView=()=>{}; w.Element.prototype.getClientRects=()=>[{}];
 w.eval(`window.$=id=>document.getElementById(id); window.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  window.S={cc:'DFS',per:2027,token:'t',sesion:{rol:${JSON.stringify(rol)}},data:Object.assign({sm1_disponible:true},${JSON.stringify(data)})};
  window.puedeVerAsistentePoi=()=>true; window.calls=[]; window.api=async(...a)=>{calls.push(a);return {ok:false};}; window.irTab=t=>{window.tab=t;};`);
 w.eval(guia+';window.GuiaPOI=GuiaPOI;'); w.eval(asis+';pintarAsistentePoi();');
 const d=w.document;
 return {w,d,g:w.GuiaPOI,escribe:q=>{const i=d.querySelector('#gpQ');i.value=q;i.dispatchEvent(new w.Event('input'));},toca:s=>d.querySelector(s).click()};
}
test('encuentra la respuesta con otras palabras y con errores de escritura',()=>{
 const {g,w}=abrir();
 for(const [q,id] of [['borrar actividad','eliminar'],['como elimino una actividad','eliminar'],['no puedo editar','noeditar'],['pedir certificacion','certificar'],['subir excel de locadores','locadores'],
  ['clasificadores restringidos','restringidos'],['actividad incompleta','incompleta'],['certificasion','certificar'],['nota observada','notaobs'],['crear tarea','tarea'],['cambiar contraseña','clave'],['registrar avance del mes','avance'],['reprogramar meta','reprogramar'],['nuevo recurso','recurso']])
  assert.ok(g.buscar(q).slice(0,3).includes(id),q+' → '+g.buscar(q));
 assert.equal(g.buscar('receta de ceviche').length,0);
 assert.ok(g.esDato('folio 11')); assert.ok(g.esDato('fichas observadas en enero')); assert.ok(!g.esDato('¿Cómo subsano una ficha observada?'));
 w.close();
});
test('cada pregunta es válida y no consulta la API',()=>{
 const {g,w}=abrir(); const temas=new Set(g.TEMAS.map(t=>t[0]));
 for(const [id,it] of Object.entries(g.ITEMS)){
  assert.ok(temas.has(it.t)&&it.q&&it.r,id); (it.rel||[]).forEach(r=>assert.ok(g.ITEMS[r],id+' → '+r));
  (it.p||[]).forEach(p=>{assert.ok(p[0]); if(p[1]) w.document.querySelector(p[1]);});
 }
 assert.equal(w.calls.length,0); w.close();
});
test('la unidad no ve los temas de revisión y recibe avisos según su registro',()=>{
 let x=abrir('UNIDAD',{registro:{estado:'OBSERVADO'},nmp:[{estado:'OBSERVADO'}]});
 assert.ok(!x.d.querySelector('[data-gp-tema="rev"]')); assert.ok(!x.g.lista().includes('rsf'));
 assert.match(x.d.querySelector('.gp-ti').textContent,/OPP observó tu programación.*Tienes 1 nota observada/); x.w.close();
 x=abrir('SEC_UPO'); assert.equal(x.d.querySelector('[data-gp-tema]').dataset.gpTema,'rev'); assert.ok(!x.g.lista().includes('enviar')); x.w.close();
});
test('acompaña paso a paso, señala el control y se cierra al terminar o cambiar de sesión',()=>{
 const x=abrir(); x.escribe('crear actividad'); x.toca('[data-gp-item="actividad"]'); x.toca('[data-gp-guiar]');
 assert.equal(x.w.tab,'prog'); assert.match(x.d.querySelector('.gp-pasos').textContent,/Paso 1 de 5/); assert.ok(x.d.querySelector('#bActN').classList.contains('gp-luz'));
 for(let i=0;i<5;i++) x.toca('[data-pa="sig"]');
 assert.equal(x.d.querySelector('.gp-pasos'),null); assert.equal(x.d.querySelector('.gp-luz'),null); x.w.close();
});
test('deriva los datos a la búsqueda de fichas y escapa lo escrito',()=>{
 const x=abrir(); x.escribe('<img src=x> folio 11'); assert.equal(x.d.querySelector('#gpCuerpo img'),null);
 x.escribe('folio 11'); x.toca('[data-gp-dato]');
 assert.ok(x.d.querySelector('#gpGuia').classList.contains('hidden')); assert.equal(x.d.querySelector('#asistentePregunta').value,'folio 11');
 x.w.close();
});
