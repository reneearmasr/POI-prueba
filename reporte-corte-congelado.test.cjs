const {JSDOM}=require('jsdom'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const w=new JSDOM('<main id="ger"></main>',{runScripts:'outside-only'}).window;
w.eval(`
  var esc=v=>String(v), S={token:'t',cc:'DFS',per:2027,periodo:{anio_ini:2027},inicioMes:5,sesion:{rol:'JEFE_OPP'},data:{roles_v2:true}};
  var calls=[], version='PA2-V06', fin={estado:'disponible',finMes:true,simulado:false,fecha:'2027-06-30',unidades:[
    {cc:'DFS',dev:60,pim:100,pendiente:0,partidas:2,comparadas:2,dev_par:60,prg_par:75,solo_pa3:0}]};
  var datos=(m)=>({ok:true,activo:true,cerrado:true,versionMeta:version,informe:'INF-06',financieraInstitucional:fin,
    unidades:[{cc:'DFS',sm3:{financiera:fin}}],
    consolidado:[{cc:'DFS',ceplan:{referencia:'CEPLAN-1'},sm3:{referencia:'SIAF-6',financiera:fin},fisica:[
      {aoi:'A1',um:'Informe',meta:10,ejecutado:5,fichaVersion:2}]},...(m===6?[{cc:'OTRO',fisica:[]}]:[])]});
  var api=async(a,p)=>{calls.push([a,p]);return a==='reporteGerencial'?{ok:false,gestionado:true,mes:6}:
    p.mes===6||p.mes===5?datos(p.mes):{ok:true,activo:false};};
`);
w.eval(readFileSync('reporte-gerencial.js','utf8')+';window.POIGerencial=POIGerencial');
w.eval(readFileSync('corte-mensual.js','utf8')+';window.POICorte=POICorte');
const ger=w.document.getElementById('ger');
w.POIGerencial.pintar(ger);
await new Promise(r=>setImmediate(r));
assert.equal(ger.querySelectorAll('.rg-kpi').length,8);
assert.equal(ger.querySelectorAll('svg').length,2);
for(const t of ['PA2-V06','INF-06','60 %','80 %','Corte mensual'])assert.ok(ger.textContent.includes(t)||ger.textContent.toLowerCase().includes(t.toLowerCase()),t);
assert.ok(ger.textContent.includes('Rezago persistente'));
assert.deepEqual(Array.from(w.calls.map(r=>r[0])),['reporteGerencial',...Array(6).fill('corteMensual')]);
assert.ok(w.calls.every(r=>r[1].institucional));
const c=w.datos(6), r=w.POIGerencial.reporteCongelado(c,[{ok:false,mes:4},{...w.datos(5),mes:5}],6,2027,'DFS');
assert.equal(r.ambito,'DFS');
assert.equal(r.fisica.length,1);
assert.equal(r.fisica[0].metaAnterior,10);
assert.deepEqual(Array.from(r.evolucion.fisica.map(x=>x.m)),[5,6]);
const abierto=w.POIGerencial.reporteCongelado({...c,cerrado:false,consolidado:null},[],6,2027,'DFS');
assert.equal(abierto.fisica.length,0);
assert.equal(abierto.financiera.estado,'sin_datos');
const fake={utils:{book_new:()=>({}),aoa_to_sheet:a=>a,book_append_sheet:(w,s,n)=>{w[n]=s;}}};
const libro=w.POICorte.libroCorte(fake,c,{periodo:2027,mes:6,cc:''});
assert.equal(libro['Ejecución física'][1][4],5);
assert.equal(libro['Ejecución financiera'][1][5],60);
assert.equal(libro['Constancias CEPLAN'][1][1],'CEPLAN-1');
w.close();console.log('OK: corte congelado conserva dashboard, serie con meses disponibles, ámbito y Excel de la misma fuente');
})().catch(e=>{console.error(e);process.exitCode=1;});
