const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');

test('Inicio no presenta la fecha SM2 y diferencia centros y metas completas',()=>{
 const dom=new JSDOM('<main id="tInicio"></main>',{runScripts:'outside-only'});
 try {
  const w=dom.window,d=w.document;
  // 35 centros más OPP = 36: UP y UPO van dentro de la OPP y PP aún no tiene programación cargada.
  const ccs=[...Array.from({length:35},(_,i)=>'CC'+(i+1)),'OPP','UP','UPO'];
  const panel=ccs.map((cc,i)=>({cc,cargadas:1,completas:i<30?1:0,aois_carg:1,falta_cmn:i<30?0:1,falta_fisica:i<35?0:1,falta_ficha:0,falta_cuadre:0}));
  panel.push({cc:'PP',cargadas:0,completas:0,aois_carg:0,falta_cmn:0,falta_fisica:0,falta_ficha:0,falta_cuadre:0});
  // Una fila adicional no debe contar como otro centro; tampoco genera una meta completa.
  panel.push({cc:'CC1',cargadas:0,completas:0,aois_carg:0,falta_cmn:0,falta_fisica:0,falta_ficha:0,falta_cuadre:0},{cc:'',cargadas:0,completas:0,aois_carg:0,falta_cmn:0,falta_fisica:0,falta_ficha:0,falta_cuadre:0});
  w.$=id=>d.getElementById(id);w.esc=w.fmt=w.fmtS=String;w.YS=[2027];
  w.S={data:{panel},sesion:{rol:'ADMIN'},cc:''};
  vm.runInContext(fs.readFileSync('inicio-poi.js','utf8'),dom.getInternalVMContext());
  w.pintarInicioPoi();
  const contexto=d.querySelector('.poi-inicio-contexto');
  assert.equal(contexto.children.length,2);
  assert.doesNotMatch(contexto.textContent,/Fecha de referencia SM2/);
  assert.match(contexto.textContent,/Panel general · 36 centros de costo.*UP y UPO se cuentan dentro de la OPP/);
  assert.equal(d.querySelectorAll('#inicio-periodo option').length,12);
  assert.match(d.querySelector('.poi-inicio-pasos li').textContent,/20–25 de cada mes/);
  const tarjeta=[...d.querySelectorAll('.poi-inicio-kpi')].find(el=>el.firstChild.textContent==='SEC.FUN por completar');
  assert.equal(tarjeta.querySelector('strong').textContent,'8');
  assert.equal(tarjeta.querySelector('small').textContent,'30 de los 38 SEC.FUN ya están completos. Falta: cuadre CMN (8), meta física (3).');
  // En una unidad se calcula con sus metas y no cuentan las ocultas por no tener presupuesto.
  w.estadoAo=a=>({ok:a.ok,ficha:a.ok,fisica:true,cuadra:true,cmn:true});w.sinPpto=a=>!!a.sin;
  const uni=(aos)=>w.inicioIndicadores({aos,partidas:[],recursos:[]},'UNIDAD','DFS',2027,0)[3];
  assert.deepEqual([...uni([{ok:true},{ok:false},{ok:false,sin:true}])].slice(0,3),['SEC.FUN por completar',1,'1 de los 2 SEC.FUN ya está completo. Falta: ficha (1).']);
  assert.deepEqual([...uni([{ok:true}])].slice(1,3),[0,'Todos los SEC.FUN tienen la programación completa.']);
  const con=w.centrosPoi(panel);
  assert.deepEqual([con.cargados,con.total,con.faltan.length,con.fuera.map(r=>r.cc).join()],[36,36,0,'PP']);
  // UPO sin presupuesto no figura como excluida si la OPP ya cuenta.
  assert.deepEqual([...w.centrosPoi([{cc:'OPP',cargadas:1},{cc:'UPO',cargadas:0}]).fuera],[]);
  // Con presupuesto y sin carga sí figura como faltante.
  const falta=w.centrosPoi([...panel,{cc:'NUEVO',cargadas:0,metas_ley:1}]);
  assert.deepEqual([falta.cargados,falta.total,falta.faltan[0].cc],[36,37,'NUEVO']);
  w.S.sesion={rol:'UNIDAD',cc:'DFS'};w.S.cc='DFS';w.pintarInicioPoi();
  assert.match(d.querySelector('.poi-inicio-contexto').textContent,/Ámbito consultadoDFS/);
  assert.doesNotMatch(d.querySelector('.poi-inicio-contexto').textContent,/36 centros/);
 } finally {dom.window.close();}
});
