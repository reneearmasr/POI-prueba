const {JSDOM}=require('jsdom');
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
(async()=>{
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://poi.test/',runScripts:'outside-only'});
  const w=dom.window,d=w.document, calls=[];
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  for(const s of d.scripts){
    if(s.src){
      const file=new URL(s.src).pathname.slice(1);
      if(['poimat.js','alta-usuarios-poi.js','inicio-poi.js','seguimiento-fisico.js','seguimiento.js'].includes(file))vm.runInContext(fs.readFileSync(file,'utf8'),dom.getInternalVMContext());
    }else if(!s.type||s.type==='text/javascript')w.eval(s.textContent);
  }
  w.eval(`
    var xFixture={codigo:'X',nombre:'Actividad',unidad_medida:'Documento'};
    var aFixture={id_ao:'A1',aoi:'X',sec_func:'0089',unidad_medida:'Documento'};
    var slotFixture=document.body.appendChild(document.createElement('div'));
    S.token='demo';S.sesion={rol:'UNIDAD'};S.cc='DAAS';S.per=2027;S.periodo={estado:'ACTIVO'};
    S.data={roles_v2:true,pa2_lotes:true,centros:['DAAS'],registro:{estado:'VALIDADO'},aos:[aFixture],tareas:[{id_ao:'A1',codigo:'1',nombre:'Tarea actual',um:'Documento'}]};
    YS=['2027','2028','2029'];
    window.confirm=()=>true;
    CFG={url:'https://poi.test',key:'fixture'};
    pintarMatrizPa2(slotFixture,xFixture,[aFixture],2027);
  `);
  const $=sel=>w.slotFixture.querySelector(sel), wait=()=>new Promise(resolve=>setImmediate(resolve));
  w.fetch=async(_url,o)=>{
    const {p}=JSON.parse(o.body);calls.push(p);
    return {ok:true,json:async()=>p.accion==='pa2AltaLote'?{ok:true,filas:4,remitido:true,id:10}:
      p.accion==='pa2AltasRevision'?{ok:true,lotes:[{id:10,nivel:'secuencia',actor:'unidad',fecha:'2026-12-28T19:00:00Z',estado:calls.some(c=>c.accion==='pa2ResolverLote')?'OBSERVADO':'PENDIENTE',filas:calls[0].filas}]}:{ok:true}};
  };
  $('[data-alta-modo="secuencia"]').click();
  $('fieldset[data-nivel="secuencia"] [data-nombre]').value='Secuencia 1';
  $('[data-agrega-hijo]').click();
  const tarea=$('fieldset[data-nivel="tarea"]');
  tarea.querySelector('[data-nombre]').value='Tarea 1';
  tarea.querySelector('[data-agrega-hijo]').click();
  const accion=$('fieldset[data-nivel="accion"]');
  accion.querySelector('[data-nombre]').value='Acción nueva';
  accion.querySelector('[aria-label="Acción Ene 2027"]').value='1,25';
  $('[data-sumar]').click();
  const seqs=w.slotFixture.querySelectorAll('fieldset[data-nivel="secuencia"]');
  seqs[1].querySelector('[data-nombre]').value='Secuencia 2 sin hijos';
  $('form button[type=submit]').click();await wait();
  assert.equal(calls.length,1);
  assert.equal(calls[0].destino,'REVISION');
  assert.equal(calls[0].filas.length,2);
  assert.equal(calls[0].filas[0].hijos[0].hijos[0].y['2027'][0],1.25);
  assert.match($('[role=status]').textContent,/enviada a UPO/);
  assert.equal($('.mat-tabla input'),null);
  w.eval("S.sesion={rol:'SEC_UPO'};pintarMatrizPa2(slotFixture,xFixture,[aFixture],2027)");
  assert.equal($('[data-alta-modo]'),null);
  $('[data-ver-altas]').click();await wait();
  assert.equal(calls[1].accion,'pa2AltasRevision');
  assert.match($('.mat-lote-revision').textContent,/Acción nueva/);
  $('.mat-lote-revision').open=true;
  $('button[value=OBSERVADO]').click();await wait();
  assert.equal(calls.length,2);
  $('[name=comentario]').value='Indicar sustento';
  $('button[value=OBSERVADO]').click();await wait();
  assert.equal(calls[2].accion,'pa2ResolverLote');
  assert.equal(calls[2].comentario,'Indicar sustento');
  assert.match($('.mat-lote-revision summary').textContent,/Observado/);
  w.eval("S.periodo={estado:'CERRADO'};S.sesion={rol:'UNIDAD'};pintarMatrizPa2(slotFixture,xFixture,[aFixture],2027)");
  assert.equal($('[data-alta-modo]'),null);
  dom.window.close();
  console.log('PA2: altas múltiples, remisión, observación UPO y periodo cerrado probados en el formulario.');
})().catch(e=>{console.error(e);process.exitCode=1});
