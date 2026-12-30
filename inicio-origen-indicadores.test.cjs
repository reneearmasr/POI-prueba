const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');

test('Inicio no presenta la fecha SM2 y diferencia centros y metas completas',()=>{
 const dom=new JSDOM('<main id="tInicio"></main>',{runScripts:'outside-only'});
 try {
  const w=dom.window,d=w.document;
  const panel=Array.from({length:39},(_,i)=>({cc:'CC'+(i+1),cargadas:1,completas:i<36?1:0,aois_carg:1}));
  // Una fila adicional no debe contar como otro centro; tampoco genera una meta completa.
  panel.push({cc:'CC1',cargadas:0,completas:0,aois_carg:0},{cc:'',cargadas:0,completas:0,aois_carg:0});
  w.$=id=>d.getElementById(id);w.esc=w.fmt=w.fmtS=String;w.YS=[2027];
  w.S={data:{panel},sesion:{rol:'ADMIN'},cc:''};
  vm.runInContext(fs.readFileSync('inicio-poi.js','utf8'),dom.getInternalVMContext());
  w.pintarInicioPoi();
  const contexto=d.querySelector('.poi-inicio-contexto');
  assert.equal(contexto.children.length,2);
  assert.doesNotMatch(contexto.textContent,/Fecha de referencia SM2/);
  assert.match(contexto.textContent,/Panel general · 39 centros de costo.*Centros de costo distintos/);
  assert.equal(d.querySelectorAll('#inicio-periodo option').length,12);
  assert.match(d.querySelector('.poi-inicio-pasos li').textContent,/20–25 de cada mes/);
  const tarjeta=[...d.querySelectorAll('.poi-inicio-kpi')].find(el=>el.firstChild.textContent==='Metas con programación completa');
  assert.equal(tarjeta.querySelector('strong').textContent,'36');
  assert.match(tarjeta.querySelector('small').textContent,/Secuencias.*No equivale a fichas de seguimiento validadas/);
  w.S.sesion={rol:'UNIDAD',cc:'DFS'};w.S.cc='DFS';w.pintarInicioPoi();
  assert.match(d.querySelector('.poi-inicio-contexto').textContent,/Ámbito consultadoDFS/);
  assert.doesNotMatch(d.querySelector('.poi-inicio-contexto').textContent,/39 centros/);
 } finally {dom.window.close();}
});
