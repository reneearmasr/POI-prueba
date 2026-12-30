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
let activos=0,maxActivos=0;
const c=vm.createContext({document:d,$:id=>d.getElementById(id),esc:escape,S:{cc:'DFS',token:'nominal',per:2027,sesion:{rol:'SEC_UPO'},data:{roles_v2:true,centros:['DFS']}},YS:[2027],
 api:async(a,p)=>{
  if(p.op==='loteListar')return {ok:true,solicitudes:folios};
  activos++;maxActivos=Math.max(maxActivos,activos);
  await new Promise(setImmediate);
  activos--;
  return {ok:true,solicitud:folios.find(f=>f.folio===+p.folio),historial:histories[p.folio]||[]};
 }});
vm.runInContext(fs.readFileSync('poimat.js','utf8'),c);
(async()=>{
  c.cargarBandejaSm2Prueba();
  await new Promise(setImmediate);
  const lista=[...d.querySelectorAll('.sm2-lista-folios li')];
  assert.deepEqual(lista.map(el=>el.querySelector('p').textContent.split(' · ')[1]),['Atendido','Observada por UPO','En revisión UPO']);
  lista[0].querySelector('button').click();await new Promise(setImmediate);await new Promise(setImmediate);
  assert.match(d.querySelector('[data-detalle-sm2] h3').textContent,/Conformidad técnica UPO/);
  assert.equal(folios[0].estado,'CONFORME');
  c.S.sesion={rol:'UNIDAD'};
  folios[0].creado='2026-12-30T02:00:00Z'; // Para Lima aún es el 29, no la fecha simulada.
  folios[1].creado='fecha sin formato';
  folios[1].celdas=4;
  c.cargarBandejaSm2Prueba();
  await new Promise(setImmediate);await new Promise(setImmediate);
  const propias=[...d.querySelectorAll('.sm2-lista-propia.lst > li.it')];
  assert.equal(propias.length,3);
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
  console.log('OK: estados y detalle intactos; tarjetas propias con fecha Lima, semáforo y acciones.');
})().catch(e=>{console.error(e);process.exitCode=1;});
