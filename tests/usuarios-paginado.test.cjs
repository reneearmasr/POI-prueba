const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
(async()=>{
  const dom=new JSDOM(readFileSync('index.html','utf8'),{url:'https://poi.test/',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  for(const s of d.scripts){
    if(s.src && new URL(s.src).pathname!=='/config.js'){
      vm.runInContext(readFileSync(new URL(s.src).pathname.slice(1),'utf8'),dom.getInternalVMContext());
    } else if(!s.src && (!s.type || s.type==='text/javascript')) w.eval(s.textContent);
  }
  w.eval("S.token='fixture';S.sesion={rol:'ADMIN',usuario:'admin',cc:''};S.data={roles_v2:true,restablecer_disponible:true,crear_usuario_disponible:true}");
  const by=id=>d.getElementById(id), tick=()=>new Promise(r=>setImmediate(r));
  const usuarios=Array.from({length:42},(_,i)=>({usuario:'cuenta.'+String(i+1).padStart(2,'0'),nombre:'Persona '+(i+1),centros:['DAAS'],rol:i%2?'SEC_UPO':'UNIDAD',activo:true}));
  w.api=async (accion)=>accion==='usuarios'?({ok:true,usuarios,centros:['DAAS']}):({ok:true});
  by('bUsr').onclick();await tick();
  const visibles=()=>Array.from(by('uList').querySelectorAll('td[data-label=Usuario]')).map(c=>c.textContent);
  const comprobar=(desde,hasta,total,paginas)=>{
    assert.equal(visibles().length,hasta-desde+1);
    assert.match(by('uRangoPoi').textContent,new RegExp(desde+'–'+hasta+' de '+total));
    assert.equal(by('uPaginaPoi').textContent,paginas);
  };
  comprobar(1,20,42,'Página 1 de 3');assert.equal(by('uAnteriorPoi').disabled,true);
  assert.equal(visibles()[0],'cuenta.01');
  by('uSiguientePoi').click();comprobar(21,40,42,'Página 2 de 3');
  assert.equal(visibles()[0],'cuenta.21');
  by('uList').querySelector('[data-rol-usuario]').click();
  assert.match(by('rolTituloPoi').textContent,/cuenta.21/);
  by('rolCancelarPoi').click();
  by('uSiguientePoi').click();comprobar(41,42,42,'Página 3 de 3');
  assert.equal(by('uSiguientePoi').disabled,true);
  by('uList').querySelector('[data-reset-usuario]').click();
  assert.match(by('rstTituloPoi').textContent,/cuenta.41/);
  by('rstCancelarPoi').click();
  by('uRolFiltro').value='SEC_UPO';by('uRolFiltro').dispatchEvent(new w.Event('change'));
  comprobar(1,20,21,'Página 1 de 2');
  by('uSiguientePoi').click();comprobar(21,21,21,'Página 2 de 2');
  by('uQ').value='cuenta.02';by('uQ').dispatchEvent(new w.Event('input'));
  comprobar(1,1,1,'Página 1 de 1');
  assert.deepEqual(visibles(),['cuenta.02']);
  by('uQ').value='sin resultados';by('uQ').dispatchEvent(new w.Event('input'));
  assert.deepEqual(visibles(),[]);
  assert.equal(by('uSiguientePoi').disabled,true);
  assert.equal(by('uAnteriorPoi').disabled,true);
  assert.match(by('uList').textContent,/Ningún usuario coincide/);
  dom.window.close();
  console.log('42 cuentas: 20/20/2; búsqueda, filtros, páginas vacías y acciones por usuario conformes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
