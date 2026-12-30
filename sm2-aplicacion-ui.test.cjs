const {readFileSync}=require('node:fs'), {JSDOM}=require('jsdom'), assert=require('node:assert/strict');
(async()=>{
const w=new JSDOM('<main></main>',{runScripts:'outside-only'}).window;
const doc=w.document, host=doc.querySelector('main'), tick=()=>new Promise(setImmediate);
w.eval(readFileSync('poimat.js','utf8'));
w.eval(`
  var esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  var llamadas=[], bloquear=true, recargas=0;
  var S={sesion:{rol:'ADMIN'}};
  var cargar=()=>recargas++;
  var confirm=()=>true;
  var api=async(accion,p)=>{
    llamadas.push({accion,...p});
    if(p.op==='aplicar')return {ok:true,estado:'APLICADO'};
    return bloquear?{ok:true,estado:'BLOQUEADO',version:2,diferencias:[{tipo:'CONTRIBUCION',mes:12,codigo:'0023.2',mensaje:'No cuadra.',propuesto:410,calculado:130}],plan:[]}:
      {ok:true,estado:'LISTO',version:2,plan:[{codigo:'0023.2',nivel:'tar:S1:2',mes:12,antes:430,despues:130,derivada:true}]};
  };
`);
const render=(rol,flags={})=>{w.S.sesion.rol=rol;return w.formularioAplicacionSm2({estado:'CONFORME'},flags);};
assert.equal(render('UNIDAD',{puede_preparar_aplicacion:true}),'');
assert.equal(render('ADMIN'),'');
host.innerHTML=render('ADMIN',{puede_preparar_aplicacion:true});
const area=host.querySelector('section');let vigente=true;
w.enlazarAplicacionSm2(area,'9','DFS',2027,()=>vigente);
const fecha=area.querySelector('input[type=date]'),boton=area.querySelector('[data-prevalidar]');
fecha.value='2027-01-21';boton.click();await tick();
assert.match(area.textContent,/Aplicación bloqueada/);
assert.match(area.textContent,/410; cálculo: 130/);
assert.equal(area.querySelector('form'),null);
w.bloquear=false;boton.click();await tick();
assert.match(area.textContent,/Prevalidación conforme/);
assert.ok(area.querySelector('form'));
fecha.value='2027-01-22';fecha.dispatchEvent(new w.Event('input'));
assert.equal(area.querySelector('form'),null);
boton.click();await tick();
w.confirm=()=>false;
let f=area.querySelector('form');f.elements.referencia.value='VERSION-SIM';
f.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
assert.equal(w.llamadas.filter(p=>p.op==='aplicar').length,0);
w.confirm=()=>true;
f.dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
const aplicar=w.llamadas.find(p=>p.op==='aplicar');
assert.equal(aplicar.cc,'DFS');assert.equal(aplicar.folio,'9');assert.equal(aplicar.vigencia,'2027-01-22');assert.equal(aplicar.version,2);
assert.equal(aplicar.plan[0].despues,130);
assert.match(area.textContent,/Aplicado al PA2 de prueba/);assert.equal(w.recargas,1);
w.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
