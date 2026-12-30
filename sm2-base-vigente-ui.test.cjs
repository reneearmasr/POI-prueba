const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'), {JSDOM}=require('jsdom');
const {test}=require('node:test');
test('un nuevo SM2 desde PA2 envía solo diciembre aunque se vea 100 en un folio anterior',async()=>{
  const dom=new JSDOM('<main id="tSm2"></main>',{runScripts:'outside-only',url:'https://poi.test'});
  const w=dom.window,d=w.document;
  w.$=id=>d.getElementById(id);w.esc=String;w.fmt2=String;
  vm.runInContext(fs.readFileSync('poimat.js','utf8'),dom.getInternalVMContext());
  const act='AOI00171700041', serie=(n)=>Array(12).fill(n), montos=serie(400);montos[10]=401;
  const filas=[['2',serie(430),true],['2.1',montos,true],['2.2',serie(30),true]];
  w.YS=[2027];w.S={token:'fixture',cc:'DFS',per:2027,periodo:{estado:'ACTIVO'},sesion:{rol:'UNIDAD',cc:'DFS',usuario:'fixture'},
    data:{centros:['DFS'],roles_v2:true,sm2_lotes:true,aos:[{id_ao:'A',aoi:act,sec_func:'0023',pa_m:serie(430),pa_um:'Resolución',pa_acum:true,pa_repr:true}],
      aoi:[{codigo:act,nombre:'Fiscalización',unidad_medida:'Resolución'}],
      tareas:filas.map(([codigo,m,repr])=>({id_ao:'A',codigo,repr,um:'Resolución',acum:true,y:{2027:m}}))}};
  w.aoiDe=id=>w.S.data.aoi.find(x=>x.codigo===id);
  const folio={aoi:act,folio:9,estado:'CONFORME',creado:'2026-12-30T00:00:00Z',fecha_sim:'2027-01-21',sustento:'Prueba',cambios:[
    {nivel:'tar:A:2.1',mes:12,base:400,meta:100,codigo:'0023.2.1',um:'Resolución'},
    {nivel:'tar:A:2.2',mes:12,base:30,meta:10,codigo:'0023.2.2',um:'Resolución'},
    {nivel:'tar:A:2.2',mes:11,base:30,meta:5,codigo:'0023.2.2',um:'Resolución'}]};
  const envios=[]; let acepta=false, fecha='2027-12-21', abierto=true;
  w.confirm=()=>acepta;
  w.api=async(a,p)=>{
    if(p.op==='loteListar')return {ok:true,solicitudes:[folio]};
    if(p.op==='loteVer')return {ok:true,solicitud:folio,historial:[]};
    if(p.op==='loteEstado')return {ok:true,version_sm2:2,enviar:abierto,ventana:{abierta:abierto,fecha,proxima_apertura:'2027-12-20'}};
    if(p.op==='loteEnviar'){envios.push(p);return {ok:true,solicitud:{...folio,folio:10,estado:'EN_REVISION'}};}
    throw Error(p.op);
  };
  const wait=()=>new Promise(r=>setImmediate(r));
  const change=(id,v)=>{const x=w.$(id);x.value=v;x.dispatchEvent(new w.Event('change',{bubbles:true}));};
  const celda=(cod,i)=>d.querySelector('[data-sm2-key="tar:A:'+cod+'"][data-sm2-edit="'+i+'"]');
  const inp=(element,val)=>{element.value=val;element.dispatchEvent(new w.Event('input',{bubbles:true}));};
  try{
    w.pintarSm2();change('sm2-actividad',act);await wait();
    assert.equal(w.$('sm2-nueva-vigente'),null);
    assert.equal(w.$('sm2-fecha'),null);
    const hist=w.$('sm2-historial');assert.equal(hist.open,false);
    hist.open=true;hist.ontoggle();await wait();
    d.querySelector('[data-copiar-sm2]').click();
    assert.equal(celda('2.1',11).value,'100');assert.equal(celda('2.2',11).value,'10');
    assert.equal(celda('2.2',10),null);
    assert.match(w.$('sm2-detalle').textContent,/1 celda omitida/);
    w.confirm=()=>true;
    w.$('sm2-ver-remitidas').click();await wait();w.$('sm2-nueva').click();
    w.confirm=()=>acepta;
    assert.match(w.$('sm2-detalle').textContent,/Base: programación vigente/);
    assert.equal(w.$('sm2-sustento').value,'');
    assert.equal(celda('2.1',11).value,'400');
    assert.equal(celda('2.2',11).value,'30');
    assert.equal(celda('2.2',10),null);
    assert.equal(d.querySelector('.sm2-propuesta[data-sm2-nivel="0023"] [data-sm2-mes="10"]').textContent,'431');
    w.$('sm2-enviar').click();
    assert.match(w.$('sm2-mensaje').textContent,/respecto de la programación vigente/);
    inp(celda('2.1',11),'100');inp(w.$('sm2-sustento'),'Solo se modifica diciembre');
    w.$('sm2-preview').click();
    assert.match(w.$('sm2-mensaje').textContent,/1 celda modificada/);
    assert.equal(d.querySelector('.sm2-propuesta[data-sm2-nivel="0023"] [data-sm2-mes="11"]').textContent,'130');
    w.$('sm2-guardar').click();w.$('sm2-ver-remitidas').click();await wait();w.$('sm2-nueva').click();await wait();
    assert.equal(celda('2.1',11).value,'100');
    w.$('sm2-enviar').click();await wait();assert.equal(envios.length,0);
    acepta=true;w.$('sm2-enviar').click();await wait();
    assert.equal(envios.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(envios[0].cambios)),[{nivel:'tar:A:2.1',mes:12,base:400,meta:100}]);
    assert.match(d.body.textContent,/Solicitud SM2-2027-10 enviada/);
    assert.equal(montos[11],400);
    abierto=false;fecha='2027-12-26';
    w.pintarSm2();await wait();
    assert.equal(w.$('sm2-nueva').disabled,true);
    assert.equal(w.$('sm2-matriz'),null);
    assert.match(w.$('sm2-ventana').textContent,/No se puede reprogramar/);
    const historial=w.$('sm2-historial');historial.open=true;historial.ontoggle();await wait();
    assert.ok(w.$('sm2-folio-selector'));
    assert.equal(d.querySelector('[data-copiar-sm2]'),null);
  }finally{dom.window.close();}
});
