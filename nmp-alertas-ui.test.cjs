const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const {window:w}=new JSDOM(readFileSync('index.html','utf8'),{url:'https://poi.test',runScripts:'outside-only'});
const d=w.document, $=id=>d.getElementById(id);
for(const s of d.scripts) if(s.src && new URL(s.src).pathname.endsWith('/alta-usuarios-poi.js')) w.eval(readFileSync('alta-usuarios-poi.js','utf8')); else if(!s.src && (!s.type||s.type==='text/javascript')) w.eval(s.textContent);
w.eval(`
  var nmpTestParts=[
    ['p1','2.1.1.13.1.1',true],['p2','2.1.1.13.1.1',true],
    ['p3','2.1.1.13.1.2',true],['p4','2.1.1.9.1.1',true],
    ['p5','2.1.1.9.1.4',true],['p6','2.1.3.1.1.15',true],
    ['p7','2.3.1.1.1.1',false]
  ];
  var fixtureAo='ao-test';
  S.sesion={usuario:'test',rol:'UNIDAD',cc:'DAAS'};
  S.cc='DAAS'; S.per=2027; S.periodo={estado:'ACTIVO'};
  S.data={aos:[{id_ao:fixtureAo,aoi:'AOI-PRUEBA',nombre_ao:'Actividad de prueba',sec_func:'0010'}],tareas:[],nmp:[],
    partidas:nmpTestParts.map(([llave,clasificador,restringida])=>({id_ao:fixtureAo,llave,clasificador,restringida,ff:'1',concepto:'Prueba'})),
    recursos:['p1','p4','p6','p7'].map((llave,i)=>({id:'rec-'+i,tarea:'1',llave,id_ao:fixtureAo,y:{2027:[10,...Array(11).fill(0)]},cant:{2027:1},nombre:'Recurso '+i}))
  };
  api=async()=>{throw Error('No se esperaba una llamada al servidor');};
  pintarNmp();
`);
$('nSelAct').value='AOI-PRUEBA'; $('nSelAct').dispatchEvent(new w.Event('change'));
$('bAddRow').click();
const box=d.querySelector('.n-ao'), note=box.querySelector('.n-alerta');
assert.match(note.textContent,/5 clasificadores restringidos/);
assert.equal(note.querySelectorAll('li').length,3);
assert.ok(note.compareDocumentPosition(box.querySelector('.n-a3h')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
assert.match(box.querySelector('[data-r="rec-0"] .n-restr').textContent,/no puede ser habilitada/);
assert.equal(box.querySelector('[data-r="rec-3"] .n-restr'),null);
assert.equal(box.querySelector('[data-r="rec-0"] input.n-m').value,'10');
assert.equal(box.querySelector('[data-r="rec-0"] input.n-m').readOnly,false);
assert.match(w.eval("opcPartidas(fixtureAo, 'p1')"),/⚠ Restringida/);
w.eval("YS[0]='2028'; repintarAo(fixtureAo)");
assert.doesNotMatch(d.querySelector('.n-alerta').textContent,/32750/);
assert.match(d.querySelector('.n-alerta').textContent,/consulta con la OPP/);
w.eval("S.data.partidas.forEach(p=>p.restringida=false); repintarAo(fixtureAo)");
assert.equal(d.querySelector('.n-alerta'),null);
w.close();
console.log('OK: alerta previa, 5 clasificadores únicos, etiquetas por recurso y montos intactos');
