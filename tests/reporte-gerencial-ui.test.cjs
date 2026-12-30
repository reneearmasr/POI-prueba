const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const vm=require('node:vm');
(async()=>{
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://poi.test/',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  for(const s of d.scripts){
    if(s.src){
      const f=new URL(s.src).pathname.slice(1);
      if(['reporte-gerencial.js','alta-usuarios-poi.js','inicio-poi.js','poimat.js','seguimiento-fisico.js','seguimiento.js'].includes(f))vm.runInContext(fs.readFileSync(f,'utf8'),dom.getInternalVMContext());
    }else if(!s.type||s.type==='text/javascript')w.eval(s.textContent);
  }
  const demo={
    ok:true,periodo:2027,mes:2,ambito:null,poi:{nombre:'POI 2027–2029',estado:'ACTIVO'},
    financiera:{estado:'disponible',simulado:true,fecha:'2027-02-28',finMes:true,soloPA3:1,unidades:[
      {cc:'DAAS',partidas:2,comparadas:2,solo_pa3:0,pim:800,dev:300,pendiente:60,dev_par:300,prg_par:400},
      {cc:'OTRA',partidas:1,comparadas:1,solo_pa3:0,pim:200,dev:100,pendiente:10,dev_par:100,prg_par:150},
      {cc:null,partidas:1,comparadas:0,pim:50,dev:20,pendiente:5,dev_par:null,prg_par:null}]},
    evolucion:{financiera:[{m:1,devengado:100,dev_par:60,prg_par:80,comparadas:2},{m:2,devengado:320,dev_par:310,prg_par:380,comparadas:3}],fisica:[{m:1,esperadas:5,validadas:0,evaluadas:0,cumplen:0},{m:2,esperadas:5,validadas:3,evaluadas:2,cumplen:1}]},
    fisica:[
      {cc:'DAAS',aoi:'A',nombre:'Mejoramiento',estado:'VALIDADO',meta:10,avance:0,metaAnterior:10,avanceAnterior:5,um:'Documento',
        sustento:'<img src=x onerror=alert(1)>',medidas:'Corregir'},
      {cc:'DAAS',aoi:'B',nombre:'Actividad B',estado:'VALIDADO',meta:4,avance:4},
      {cc:'DAAS',aoi:'C',estado:null,meta:0,avance:null},
      {cc:'OTRA',aoi:'D',estado:'REMITIDO',meta:12,avance:null},
      {cc:'OTRA',aoi:'E',estado:'VALIDADO',meta:7,avance:null}
    ]
  };
  const $=s=>d.querySelector(s), wait=()=>new Promise(resolve=>setImmediate(resolve));
  const calls=[];
  w.fetch=async(_url,o)=>{
    const {p}=JSON.parse(o.body);calls.push(p);
    return {ok:true,json:async()=>({...demo,mes:p.mes?+p.mes:2,ambito:p.institucional?null:'DAAS',
      financiera:p.mes==='1'?{estado:'otro_mes',unidades:[],fecha:'2027-02-28'}:demo.financiera})};
  };
  w.eval(`S.token='fixture';S.sesion={rol:'JEFE_OPP'};S.cc='DAAS';S.per=2027;S.periodo={anio_ini:2027};
  S.data={roles_v2:true,centros:['DAAS'],plan:[],accesos_poi:{plan_gestion:true}};CFG={url:'test',key:'fixture'};irTab('ger');pintarRep();`);
  await wait();
  assert.equal(calls[0].institucional,true);
  assert.equal(d.querySelectorAll('.rg-kpi').length,8);
  assert.match($('#rgPoi').textContent,/Unidades que requieren atención/);
  assert.match($('#rgPoi').textContent,/1 de 2 actividades/);
  assert.match($('#rgPoi').textContent,/3 de 5 fichas/);
  assert.match($('#rgPoi').textContent,/Sin centro inequívoco/i);
  assert.match($('#rgPoi').textContent,/Simulado/);
  assert.equal($('#rgPoi img'),null);
  assert.match($('#rgPoi').textContent,/<img src=x/);
  assert.match($('#tRep').textContent,/Plan de gestión/);
  assert.match($('#tRep').textContent,/Ejecución del POI con el SIAF/);
  assert.doesNotMatch($('#tRep').textContent,/Base completa del POI/);
  assert.equal($('#tRep #rgPoi'),null);
  assert.equal($('#tGer').classList.contains('hidden'),false);
  assert.equal(d.querySelectorAll('#rgPoi svg').length,2);
  assert.match($('#rgPoi').textContent,/Semáforo y alertas del corte/);
  assert.match($('#rgPoi').textContent,/Cobertura física menor a 80 %/);
  assert.equal(w.POIGerencial.semaforo(79.99).c,'rojo');
  assert.equal(w.POIGerencial.semaforo(80).c,'ambar');
  assert.equal(w.POIGerencial.semaforo(100).c,'verde');
  assert.equal(w.POIGerencial.semaforo(null).c,'gris');
  assert.match($('[data-rg-ranking]').textContent,/DAAS/);
  $('[data-rg-orden]').value='alto';$('[data-rg-orden]').dispatchEvent(new w.Event('change'));
  assert.equal($('[data-rg-ranking] tbody th').textContent,'OTRA');

  assert.equal(w.POIGerencial.financiera({...demo.financiera,unidades:[{...demo.financiera.unidades[0],pim:null}]}).pim,null);
  $('[data-rg-mes]').value='1';$('[data-rg-mes]').dispatchEvent(new w.Event('change'));await wait();
  assert.equal(calls[1].mes,'1');
  assert.match($('#rgPoi').textContent,/No hay extracto para el mes seleccionado/);
  assert.match($('#rgPoi').textContent,/Enero no tiene un mes previo/);
  $('[data-rg-scope]').value='U';$('[data-rg-scope]').dispatchEvent(new w.Event('change'));await wait();
  assert.equal(calls[2].institucional,false);
  assert.match($('#rgPoi').textContent,/Se evalúa en el consolidado/);
  w.eval("S.token='unidad';S.sesion={rol:'UNIDAD'};pintarGerencial();pintarRep();");
  await wait();assert.equal(calls[3].institucional,false);assert.equal($('[data-rg-scope]'),null);
  assert.doesNotMatch($('#tRep').textContent,/Plan de gestión|Base completa del POI/);
  dom.window.close();
  console.log('Ocho indicadores, lectura de corte, faltantes, filtros, alcance y descargas conservados.');
})().catch(e=>{console.error(e);process.exitCode=1});
