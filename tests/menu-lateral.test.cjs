const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const vm=require('node:vm'), assert=require('node:assert/strict');
const dom=new JSDOM(readFileSync('index.html','utf8'),{url:'https://poi.test',runScripts:'outside-only'});
const w=dom.window,d=w.document;
for(const s of d.scripts){
  if(s.src){
    const f=new URL(s.src).pathname.slice(1);
    if(['inicio-poi.js','poimat.js','seguimiento-fisico.js','seguimiento.js','asistente-poi.js','alta-usuarios-poi.js'].includes(f))
      vm.runInContext(readFileSync(f,'utf8'),dom.getInternalVMContext());
  }else if(!s.type||s.type==='text/javascript')w.eval(s.textContent);
}
const $=sel=>d.querySelector(sel);
d.getElementById('app').classList.remove('hidden');
const botones=[...d.querySelectorAll('#poiMenu button')].map(b=>b.textContent.trim());
assert.deepEqual(botones,['Inicio','Bandeja','Programación','Reprogramación','Ejecución financiera','Seguimiento físico','CNM',
  'Plan de Gestión','Articulación al PEI','Reporte Gerencial','Reportes y descargas','Asistente POI','Descargar Excel','Historial','Cambiar mi contraseña','Gestión de usuarios y roles']);
assert.deepEqual([...d.querySelectorAll('#poiMenu [role=group]')].map(g=>d.getElementById(g.getAttribute('aria-labelledby')).textContent),
  ['Principal','Gestión del POI','Análisis y reportes','Soporte y administración']);
assert($('#bUsr').classList.contains('hidden'));
assert($('[data-t=plan]').classList.contains('hidden'));
$('#bMenuModulos').getClientRects=()=>[{}];
$('#bMenuModulos').click();assert.equal($('#bMenuModulos').getAttribute('aria-expanded'),'true');
$('[data-t=ger]').click();
assert.equal($('#bMenuModulos').getAttribute('aria-expanded'),'false');
assert.equal($('#tGer').classList.contains('hidden'),false);
assert.equal($('[aria-current=page]').dataset.t,'ger');
assert.equal($('#tRep').classList.contains('hidden'),true);
assert.equal(d.activeElement,$('#poiContenido'));
$('#bMenuModulos').click();$('#poiMenu').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
assert.equal($('#bMenuModulos').getAttribute('aria-expanded'),'false');
assert.equal(d.activeElement,$('#bMenuModulos'));
$('[data-t=rep]').click();assert.equal($('#tRep').classList.contains('hidden'),false);
assert.equal($('#tGer').classList.contains('hidden'),true);
assert.equal($('#bPanel'),null);
assert.equal($('#app header button')?.id,'bOut');
assert.equal($('#app header button:nth-of-type(2)'),null);
assert($('#bExp').classList.contains('hidden'));
assert(!$('#bHist').classList.contains('hidden'));
assert(!$('#bClave').classList.contains('hidden'));
w.eval("S.sesion={usuario:'fixture',rol:'UNIDAD',cc:'DAAS'}; window.api=async(a)=>{window.ultimaAccion=a; return {ok:true,lotes:[]};};");
$('#bExp').click();
assert.equal(w.ultimaAccion,undefined);
$('#bMenuModulos').click();
$('#bHist').click();
assert.equal(w.ultimaAccion,'historial');
assert.equal($('#bMenuModulos').getAttribute('aria-expanded'),'false');
assert(!$('#tHist').classList.contains('hidden'));
assert.equal($('#bHist').getAttribute('aria-pressed'),'true');
$('[data-t=rep]').click();
assert($('#tHist').classList.contains('hidden'));
assert.equal($('#bHist').getAttribute('aria-pressed'),'false');
$('#bMenuModulos').click();
$('#bClave').click();
assert(!$('#dlgClave').classList.contains('hidden'));
assert.equal($('#bMenuModulos').getAttribute('aria-expanded'),'false');
assert.equal(d.activeElement,$('#cA'));
$('#bClX').click();
assert($('#dlgClave').classList.contains('hidden'));
assert.equal(d.activeElement,$('#bMenuModulos'));
dom.window.close();
console.log('Orden, grupos, destinos, roles iniciales y foco del menú lateral conformes.');
