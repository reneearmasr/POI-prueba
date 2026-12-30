const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const d=new JSDOM('<div id="poiBandejaLotesSm2"></div>').window.document;
const folios=[{folio:7,estado:'CONFORME'},{folio:6,estado:'OBSERVADA'},{folio:5,estado:'EN_REVISION'}].map(f=>({...f,aoi:'AOI00171700041',celdas:1,fecha_sim:'2027-01-21',cambios:[],sustento:'Prueba'}));
const c=vm.createContext({document:d,$:id=>d.getElementById(id),esc:String,S:{cc:'DFS',token:'nominal',per:2027,sesion:{rol:'SEC_UPO'},data:{roles_v2:true,centros:['DFS']}},YS:[2027],
 api:async(a,p)=>p.op==='loteListar'?{ok:true,solicitudes:folios}:{ok:true,solicitud:folios.find(f=>f.folio===+p.folio),historial:[]}});
vm.runInContext(fs.readFileSync('poimat.js','utf8'),c);
(async()=>{
  c.cargarBandejaSm2Prueba();
  await new Promise(setImmediate);
  const lista=[...d.querySelectorAll('.sm2-lista-folios li')];
  assert.deepEqual(lista.map(el=>el.querySelector('p').textContent.split(' · ')[1]),['Atendido','Observada por UPO','En revisión UPO']);
  lista[0].querySelector('button').click();await new Promise(setImmediate);
  assert.match(d.querySelector('[data-detalle-sm2] h3').textContent,/Conformidad técnica UPO/);
  assert.equal(folios[0].estado,'CONFORME');
  console.log('OK: Atendido solo en la lista SM2; estados, detalle y folio intactos.');
})().catch(e=>{console.error(e);process.exitCode=1;});
