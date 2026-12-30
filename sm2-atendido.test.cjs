const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const d=new JSDOM('<div id="poiBandejaLotesSm2"></div>').window.document;
const folios=[{folio:7,estado:'CONFORME'},{folio:6,estado:'OBSERVADA'},{folio:5,estado:'EN_REVISION'}].map(f=>({...f,aoi:'AOI00171700041',celdas:1,fecha_sim:'2027-01-21',cambios:[],sustento:'Prueba'}));
const histories={
 7:[{evento:'ENVIADA',actor:'unidad.dfs'},{evento:'CONFORME',actor:'upo.revisor'}],
 6:[{evento:'ENVIADA',actor:'unidad.dfs'},{evento:'OBSERVADA',actor:'upo.primera',comentario:'Motivo anterior'},
    {evento:'REENVIADA',actor:'unidad.dfs'},{evento:'OBSERVADA',actor:'upo.segunda',comentario:'Revisar <meta> de junio'}],
 5:[{evento:'ENVIADA',actor:'unidad.dfs'},{evento:'OBSERVADA',actor:'upo.primera',comentario:'Corregir sustento'},
    {evento:'REENVIADA',actor:'unidad.dfs'}]
};
const escape=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let activos=0,maxActivos=0;const llamadas=[];
const c=vm.createContext({document:d,$:id=>d.getElementById(id),esc:escape,S:{cc:'DFS',token:'nominal',per:2027,sesion:{rol:'SEC_UPO'},data:{roles_v2:true,centros:['DFS']}},YS:[2027],
 api:async(a,p)=>{
  llamadas.push(p);
  if(p.op==='loteListar')return {ok:true,solicitudes:folios};
  activos++;maxActivos=Math.max(maxActivos,activos);
  await new Promise(setImmediate);
  activos--;
  return {ok:true,solicitud:folios.find(f=>f.folio===+p.folio),historial:histories[p.folio]||[],puede_atender:c.S.sesion.rol==='SEC_UPO' && +p.folio===5};
 }});
vm.runInContext(fs.readFileSync('poimat.js','utf8'),c);
(async()=>{
  folios[0].creado='2026-12-30T02:00:00Z'; // Para Lima aún es 29 de diciembre.
  folios[1].creado='fecha sin formato';
  folios[1].celdas=4;
  const tick=()=>new Promise(setImmediate);
  c.cargarBandejaSm2Prueba();
  await tick();await tick();
  assert.match(d.querySelector('h2').textContent,/Bandeja.*Reprogramación física/);
  const lista=[...d.querySelectorAll('.sm2-lista-propia.lst > li.it')];
  assert.deepEqual(lista.map(el=>el.querySelector('.chip').textContent),['Atendido','Observada por UPO','En revisión UPO']);
  assert.equal(lista[0].querySelector('time').textContent,'29/12/2026');
  assert.equal(lista[1].querySelector('.num').textContent,'4 cambios');
  assert.match(lista[1].querySelector('[data-sm2-traza]').textContent,/Observó: upo.segunda.*Motivo de observación: Revisar <meta> de junio/);
  const modelo=lista.map(el=>el.innerHTML);
  lista[0].querySelector('button').click();await tick();await tick();
  assert.match(d.querySelector('[data-detalle-sm2] h3').textContent,/Conformidad técnica UPO/);
  lista[2].querySelector('button').click();await tick();await tick();
  assert.ok(d.querySelector('[data-op-sm2=loteObservar]'));
  assert.ok(d.querySelector('[data-op-sm2=loteConformar]'));
  assert.equal(folios[0].estado,'CONFORME');
  assert.ok(llamadas.every(p=>p.cc==='DFS' && ['loteListar','loteVer'].includes(p.op)));
  c.S.sesion={rol:'UNIDAD'};
  c.cargarBandejaSm2Prueba();
  await tick();await tick();
  const propias=[...d.querySelectorAll('.sm2-lista-propia.lst > li.it')];
  assert.equal(propias.length,3);
  assert.deepEqual(propias.map(el=>el.innerHTML),modelo);
  assert.match(d.querySelector('h2').textContent,/Mis solicitudes de reprogramación física/);
  assert.equal(propias[0].querySelector('.top b').textContent,'SM2-2027-7');
  assert.equal(propias[0].querySelector('time').textContent,'29/12/2026');
  assert.equal(propias[1].querySelector('time'),null);
  assert.equal(propias[0].querySelector('.chip.ok').textContent,'Atendido');
  assert.equal(propias[1].querySelector('.chip.bad').textContent,'Observada por UPO');
  assert.equal(propias[2].querySelector('.chip.warn').textContent,'En revisión UPO');
  assert.equal(propias[1].querySelector('.num').textContent,'4 cambios');
  assert.equal(propias[1].querySelector('[data-sm2-actividad]').textContent,'AOI00171700041');
  const traza=propias.map(el=>el.querySelector('[data-sm2-traza]'));
  assert.match(traza[0].textContent,/Registró: unidad.dfs.*Revisó: upo.revisor/);
  assert.match(traza[1].textContent,/Observó: upo.segunda/);
  assert.match(traza[1].textContent,/Motivo de observación: Revisar <meta> de junio/);
  assert.equal(traza[1].querySelector('meta'),null);
  assert.doesNotMatch(traza[1].textContent,/Motivo anterior/);
  assert.match(traza[2].textContent,/Pendiente de nueva revisión/);
  assert.match(traza[2].textContent,/Motivo de la observación anterior: Corregir sustento/);
  assert.equal(maxActivos,3);
  propias[1].querySelector('.acc2 button').click();await new Promise(setImmediate);await new Promise(setImmediate);
  assert.match(d.querySelector('[data-detalle-sm2] h3').textContent,/SM2-2027-6 · Observada por UPO/);
  propias[1].querySelector('.acc2 button').click();
  assert.equal(d.querySelector('[data-detalle-sm2]').hidden,true);
  console.log('OK: Unidad y Sectorista comparten las mismas tarjetas; se conservan las acciones por rol y ámbito.');
})().catch(e=>{console.error(e);process.exitCode=1;});
