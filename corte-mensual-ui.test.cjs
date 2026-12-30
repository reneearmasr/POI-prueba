const {JSDOM}=require('jsdom'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const {window:w}=new JSDOM('<div id="test"></div>',{url:'https://poi.test',runScripts:'outside-only'});
w.eval(`
  var esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  var S={token:'t',cc:'',per:2027,inicioMes:5,sesion:{rol:'ADMIN'},data:{roles_v2:true}};
  var d={ok:true,activo:false,unidades:[]}, calls=[], SM1={},
      api=async (accion,p)=>{ calls.push([accion,p]); if(p.op==='cerrarMeta')d={ok:true,activo:true,versionMeta:p.referencia,unidades:[{cc:'DAAS',esperadas:3,validadas:0}]}; return d; };
  window.confirm=()=>true;
`);
w.eval(readFileSync('corte-mensual.js','utf8')+';window.POICorte=POICorte;');
const root=w.document.querySelector('#test');
await w.POICorte.pintar(root);
assert.match(root.textContent,/junio 2027/i);
assert.match(root.textContent,/Cerrar y congelar meta/i);
root.querySelector('input').value='V1 aprobada';
root.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
await new Promise(r=>setImmediate(r));
assert.match(root.textContent,/V1 aprobada/);
assert.match(root.textContent,/0 \/ 3/);
assert.equal(w.calls[1][1].mes,6);
assert.equal(w.calls[1][1].institucional,true);
assert.equal(w.POICorte.accion(w.d,{rol:'SEC_UP',cc:'DAAS'})[0],'fijarSM3');
assert.equal(w.POICorte.accion(w.d,{rol:'JEFE_UPO',cc:'DAAS'}),null);
assert.equal(w.POICorte.accion(w.d,{rol:'ADMIN',cc:''})[0],'abrirSM1');
const abierto={...w.d,abiertoSM1:true};
assert.match(w.POICorte.render(abierto,{rol:'UNIDAD',cc:'DAAS',mes:6,periodo:2027}),/Abrir seguimiento de este mes/);
const sinSm3={...abierto,unidades:[{cc:'DAAS',esperadas:1,validadas:1,ceplan:{referencia:'CEPLAN-001'}}]};
assert.equal(w.POICorte.accion(sinSm3,{rol:'ADMIN',cc:''}),null);
const cerrado={...w.d,cerrado:true,informe:'INF-15',consolidado:[{cc:'DAAS'}]};
assert.match(w.POICorte.render(cerrado,{rol:'UNIDAD',cc:'DAAS',mes:6,periodo:2027}),/Descargar consolidado/);
assert.doesNotMatch(w.POICorte.render(cerrado,{rol:'ADMIN',cc:'',mes:6,periodo:2027}),/<form/);
w.close();
console.log('OK: interfaz del corte, selección de junio, transición y acciones por perfil');
})().catch(e=>{console.error(e);process.exitCode=1;});
