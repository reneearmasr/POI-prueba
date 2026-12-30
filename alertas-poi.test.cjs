const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');

function abrir(respuesta){
 const dom=new JSDOM('<main id="tInicio"></main>',{runScripts:'outside-only'}), w=dom.window;
 w.$=id=>w.document.getElementById(id);w.fmt=w.fmtS=String;w.YS=[2027];
 w.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 w.S={token:'t',data:{panel:[]},sesion:{rol:'UNIDAD',cc:'DFS'},cc:'DFS'};
 w.llamadas=[];w.api=a=>{w.llamadas.push(a);return Promise.resolve(respuesta);};
 w.idas=[];w.irTab=t=>w.idas.push(t);
 for(const f of ['alertas-poi.js','inicio-poi.js'])vm.runInContext(fs.readFileSync(f,'utf8'),dom.getInternalVMContext());
 return dom;
}
const espera=()=>new Promise(r=>setImmediate(r));

test('Inicio muestra las alertas por grupo, el detalle y su destino',async()=>{
 const dom=abrir({ok:true,hoy:'30/12/2026',corte:'31/03/2027',mes:3,simulado:true,alertas:[
  {k:'cert_derivar',cc:'DFS',id:'CERT-1',m:10,d:7,f:1},{k:'sin_meta',cc:'DFS',id:'0001',t:'<img src=x>'},
  {k:'dev_bajo',cc:'DFS',id:'0001',t:'Actividad',m:5,p:40,f:1},{k:'regla_desconocida',cc:'DFS'}]});
 try{
  const w=dom.window,d=w.document;
  w.pintarInicioPoi();await espera();
  assert.deepEqual([...d.querySelectorAll('.al-c h3 span')].map(x=>x.textContent),['1','1','1']);
  assert.match(d.getElementById('inicio-alertas').textContent,/3 alertas · 2 por atender primero/);
  assert.match(d.querySelector('[data-al-g=eje]').textContent,/simulado al 31\/03\/2027 · programado hasta marzo/);
  d.querySelector('[data-al=sin_meta]').click();
  assert.equal(d.querySelectorAll('#alDet tbody tr').length,1);
  assert.equal(d.querySelector('#alDet img'),null);
  assert.equal(d.querySelector('[data-al=sin_meta]').getAttribute('aria-expanded'),'true');
  d.querySelector('[data-al-ir]').click();assert.deepEqual([...w.idas],['prog']);
  w.pintarInicioPoi();await espera();
  assert.equal(w.llamadas.length,1,'No repite la consulta con los mismos datos');
 }finally{dom.window.close();}
});

test('Un error en las alertas no impide usar Inicio',async()=>{
 const dom=abrir({ok:false,error:'Sin permiso'});
 try{
  const d=dom.window.document;dom.window.pintarInicioPoi();await espera();
  assert.match(d.getElementById('inicio-alertas').textContent,/Sin permiso.*Reintentar/);
  assert.equal(d.querySelectorAll('.poi-inicio-kpi').length,6);
 }finally{dom.window.close();}
});
