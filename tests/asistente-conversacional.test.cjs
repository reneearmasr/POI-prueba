const {test}=require('node:test'), assert=require('node:assert/strict'), {JSDOM}=require('jsdom'), {readFileSync}=require('node:fs');
const fuente=readFileSync('asistente-poi.js','utf8');
test('consulta conversacional respeta periodo, fuente y seguimiento de solo lectura',async()=>{
 const dom=new JSDOM('<div id="tAsistente"></div>',{runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 w.eval(`const $=id=>document.getElementById(id), esc=String;
  const S={cc:'DFS',per:2027,token:'fixture',sesion:{rol:'UNIDAD'},data:{sm1_disponible:true}};
  const SM1={mes:0,seq:0}; window.SM1=SM1;
  const puedeVerAsistentePoi=()=>true;
  const calls=[]; window.calls=calls;
  const api=async(...args)=>{calls.push(args);return {ok:true,gestionado:true,habilitadoUnidad:true,abierto:true,
    baseCorte:{aos:[{aoi:'AOI00171700041',nombre_aoi:'Fiscalización de transporte'},{aoi:'AOI00171700042',nombre_aoi:'Atención de quejas'}]},
    fichas:[{aoi:'AOI00171700041',estado:'OBSERVADO',reportado:{1:{valor:0}}},
      {aoi:'AOI00171700042',estado:'VALIDADO'},{aoi:'AOI9999',estado:'OBSERVADO'}]};};
  const POIFisico={arboles:b=>b.aos.map(a=>({id:a.aoi,valores:[500],um:'resoluciones'})),
    ejecutar:(a,v)=>({ejecutado:v.valor??null})};
  function irTab(t){ window.tab=t; }
 `+fuente+`pintarAsistentePoi();`);
 const consulta=async q=>{d.querySelector('#asistentePregunta').value=q;d.querySelector('#asistenteConsulta').click();await new Promise(r=>setImmediate(r));};
 const texto=()=>d.querySelector('#tAsistente').textContent;
 await consulta('¿Qué fichas están observadas en enero?');
 assert.match(texto(),/Fiscalización de transporte/);
 assert.doesNotMatch(texto(),/Atención de quejas|AOI9999/);
 assert.equal(w.calls[0][0],'sm1Datos'); assert.equal(w.calls[0][1].mes,1);
 await consulta('Fiscalizacion'); assert.match(texto(),/Fiscalización de transporte/);
 await consulta('Avance físico de AOI00171700041 en enero');
 assert.match(texto(),/Meta: 500 resoluciones · Reportado: 0 · Validado: Sin dato validado/);
 d.querySelector('[aria-label="Abrir ficha AOI00171700041"]').click(); assert.equal(w.tab,'sgm');
 const n=w.calls.length;
 await consulta('¿Dónde veo mis solicitudes?'); assert.match(texto(),/Mis solicitudes/);
 await consulta('Fichas pendientes de 2028'); assert.match(texto(),/Selecciona el ejercicio 2028/);
 await consulta('PIM de enero'); assert.match(texto(),/Esta versión consulta datos de seguimiento físico/);
 assert.equal(w.calls.length,n);
 dom.window.close();
});
