const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const Excel=require('exceljs'), {JSDOM}=require('jsdom');
const c=vm.createContext({esc:String,fmt2:String});
vm.runInContext(fs.readFileSync('poimat.js','utf8'),c);
const P=c.POIMat, a=Array(12).fill(400), b=Array(12).fill(30), v=Array(12).fill(430);
const filas=[{codigo:'2',y:{2027:v},propio:true},{codigo:'2.1',y:{2027:a}},{codigo:'2.2',y:{2027:b}}].map(t=>({...t,acum:true,id_ao:'A',um:'Resolución',nombre:t.codigo,contribuye:true}));
const base=P.calcular(P.arbol({codigo:'AOI-FIX',nombre:'Caso',unidad_medida:'Resolución'},
  [{id_ao:'A',sec_func:'0023',pa_um:'Resolución',pa_acum:true,pa_m:v}],filas,'2027','2027'));
const k1='tar:A:2.1',k2='tar:A:2.2';
const f=(folio,estado,cambios)=>({folio,aoi:'AOI-FIX',estado,cambios});
const meta=(nivel,mes,base,meta)=>({nivel,mes,base,meta});
const h=[
  f(24,'OBSERVADA',[meta(k1,1,400,600)]),
  f(23,'EN_REVISION',[meta(k1,1,400,100)]),
  f(22,'CONFORME',[meta(k1,1,400,150),meta(k2,3,30,40),meta(k1,4,999,999)]),
  ...Array.from({length:18},(_,i)=>f(21-i,'OBSERVADA',[])),
  f(3,'CONFORME',[meta(k1,2,400,200),meta(k1,4,400,241)])
];
const pedir=async(op,p)=>op==='loteListar'?{ok:true,solicitudes:h.filter(x=>!p.antes||x.folio<Number(p.antes)).slice(0,21)}:
  {ok:true,solicitud:h.find(x=>x.folio===+p.folio)};
(async()=>{
  const inicial=JSON.stringify(base);
  const res=await c.leerArrastreSm2(base,pedir,()=>true);
  assert.equal(res.cambios.get(k1)[0],100);
  assert.equal(res.cambios.get(k1)[1],200);
  assert.equal(res.cambios.get(k1)[3],400);
  assert.equal(res.cambios.get(k2)[2],40);
  assert.equal(res.descartados,1);
  assert.equal(res.origen.get(JSON.stringify([k1,0])).folio,'23');
  assert.equal(res.origen.get(JSON.stringify([k2,2])).estado,'CONFORME');
  const previos=c.indicePropuestaSm2(P.comparacion(base,null,null,res.cambios));
  assert.equal(previos.get('tar:A:2')[0],130);
  const cambio=new Map(res.cambios);
  cambio.set(k2,[31,...res.cambios.get(k2).slice(1)]);
  const opts={desde:1,cambios:cambio,previos};
  const dom=new JSDOM(c.anexoSm2(base,'DFS',2027,opts));
  const t=(id,i)=>dom.window.document.querySelector('.sm2-propuesta[data-sm2-nivel="'+id+'"] [data-sm2-mes="'+i+'"]');
  assert.ok(t('0023.2.1',0).classList.contains('sm2-anterior'));
  assert.ok(t('0023.2.1',0).classList.contains('sm2-fijo'));
  assert.equal(t('0023.2.1',0).textContent,'100');
  assert.ok(t('0023.2.2',0).classList.contains('sm2-cambio'));
  assert.equal(t('0023.2',0).textContent,'131');
  assert.ok(t('0023.2',0).classList.contains('sm2-cambio'));
  const ws=c.armarExcelAnexoSm2(Excel,base,'DFS',2027,opts,[]).worksheets[0];
  let r;ws.eachRow((row,i)=>{if(!r&&String(row.getCell(1).value).includes('Acción 0023.2.1'))r=i;});
  assert.equal(ws.getCell(r,6).value,400);
  assert.equal(ws.getCell(r+1,6).value,100);
  assert.equal(ws.getCell(r+1,6).fill.fgColor.argb,'FFCDEEE7');
  assert.equal(inicial,JSON.stringify(base));
  await assert.rejects(c.leerArrastreSm2(base,async()=>({ok:false}),()=>true),/historial/);
  dom.window.close();
  console.log('OK: recupera por folio y celda, excluye observadas, preserva PA2, distingue colores en vista y Excel.');
})().catch(e=>{console.error(e);process.exitCode=1;});
