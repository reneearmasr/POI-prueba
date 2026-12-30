const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const Excel=require('exceljs'), {JSDOM}=require('jsdom');
const ctx=vm.createContext({esc:String,fmt2:String});
vm.runInContext(fs.readFileSync('poimat.js','utf8'),ctx);
const P=ctx.POIMat;
const a=Array(12).fill(400); a[10]=401;
const b=Array(12).fill(30);
const v=Array(12).fill(430); v[10]=432;v[11]=433;
const raw=[
  {codigo:'2',y:{2027:v},propio:true,contribuye:'SI'},
  {codigo:'2.1',y:{2027:a},contribuye:'SI'},
  {codigo:'2.2',y:{2027:b},contribuye:'SI'},
  {codigo:'2.3',y:{2027:Array(12).fill(900)},repr:true,contribuye:'NO'}
].map(t=>({...t,acum:true,id_ao:'A',um:'Resolución',nombre:t.codigo}));
const base=P.calcular(P.arbol({codigo:'AOI-FIX',nombre:'Caso de prueba',unidad_medida:'Resolución'},
  [{id_ao:'A',sec_func:'0023',pa_um:'Resolución',pa_acum:true,pa_m:v}],raw,'2027','2027'));
const tarea='tar:A:2', accion='tar:A:2.1';
const celdas=[{nivel:accion,mes:1,base:400,meta:100}];
const cambios=ctx.recrearAnexoLoteSm2(base,celdas);
const opciones={cambios,desde:0};
const datos=P.comparacion(base,null,null,cambios).raiz.hijos[0].hijos[0];
assert.equal(datos.n.propio,true);
assert.equal(datos.antes[0],430);
assert.equal(datos.despues[0],130);
assert.equal(datos.despues[10],432);
assert.equal(datos.despues[11],433);
assert.equal(P.anual(datos.despues,true),4865);
assert.equal(P.anual(datos.antes,true),5165);
const baseAntes=JSON.stringify(base);
const dom=new JSDOM(ctx.anexoSm2(base,'DFS',2027,opciones));
const d=dom.window.document, filas=[...d.querySelectorAll('tr[data-sm2-nivel="0023.2"]')];
assert.equal(filas[0].querySelector('[data-sm2-mes="0"]').textContent,'430');
const enero=filas[1].querySelector('[data-sm2-mes="0"]');
assert.equal(enero.textContent,'130');
assert.ok(enero.classList.contains('sm2-cambio'));
const ws=ctx.armarExcelAnexoSm2(Excel,base,'DFS',2027,opciones,[]).getWorksheet('Anexo SM2');
let r;
ws.eachRow((row,i)=>{if(!r&&String(row.getCell(1).value).includes('Tarea 0023.2'))r=i;});
assert.ok(r);
assert.equal(ws.getRow(r).getCell(6).value,430);
assert.equal(ws.getRow(r+1).getCell(6).value,130);
assert.equal(ws.getRow(r+1).getCell(18).value.result,4865);
const directo=[...v];directo[0]=440; cambios.set(tarea,directo);
const simultaneo=P.comparacion(base,null,null,cambios);
assert.equal(simultaneo.raiz.hijos[0].hijos[0].despues[0],130);
assert.match(simultaneo.avisos.join(' '),/prevalece la suma/);
const soloNo=P.comparacion(base,'tar:A:2.3',Array(12).fill(999)).raiz.hijos[0].hijos[0];
assert.equal(soloNo.despues[0],430);
assert.equal(JSON.stringify(base),baseAntes);
dom.window.close();
console.log('OK: 430 → 130 en enero y 5165 → 4865 en el año, correspondencia HTML/Excel y PA2 intacto.');
