const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
const dom=new JSDOM(readFileSync('index.html','utf8'),{url:'https://poi.test',runScripts:'outside-only'});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
for(const script of d.scripts) {
  if(script.src) {
    const name=new URL(script.src).pathname.slice(1);
    if(name==='alta-usuarios-poi.js') w.eval(readFileSync(name,'utf8'));
  } else if(!script.type || script.type==='text/javascript') w.eval(script.textContent);
}
w.eval(`
  S.sesion={usuario:'fixture-a',rol:'UNIDAD',cc:'DAAS'};
  S.cc='DAAS'; S.token='fixture'; S.per=2027; S.periodo={estado:'ACTIVO'};
  S.data={roles_v2:true,partidas:[],aos:[],tareas:[],recursos:[],nmp:[]};
  window.llamadas=[]; window.confirm=()=>true;
  window.api=async (a,p)=>{
    llamadas.push(p.op);
    if (p.op==='listar') return {ok:true,borradores:[]};
    if (p.op==='guardar') {
      window.payload=p.datos;
      return {ok:true,id:1,marca:'m1',borradores:[{id:1,marca:'m1',aos:[],fecha:'Hoy'}]};
    }
    if (p.op==='leer') return {ok:true,id:1,marca:'m1',datos:payload};
    return {ok:false};
  };
  pintarNmp(); consultarBorradoresNmp();
`);
const tick=()=>new Promise(r=>setImmediate(r));
await tick();
assert.equal($('bGuaNmp').disabled,true);
$('sC').value='Justificación de prueba';
$('sC').dispatchEvent(new w.Event('input'));
assert.equal($('bGuaNmp').disabled,false);
assert.match($('nEst').textContent,/sin guardar/);
$('bGuaNmp').click(); await tick();
assert.match($('nEst').textContent,/guardado/i);
assert.equal(w.eval('payload.sustento_credito'),'Justificación de prueba');
$('bCanNmp').click();
assert.equal($('sC').value,'');
d.querySelector('[data-ret-nmp]').click(); await tick();
assert.equal($('sC').value,'Justificación de prueba');
assert.equal($('bGuaNmp').disabled,true);
assert.deepEqual(Array.from(w.eval('llamadas')),['listar','guardar','leer']);
w.eval("S.cc='OTRA';pintarNmpForm()");
assert.equal($('sC').value,'');
w.eval("S.sesion.rol='JEFE_UPO';pintarNmp()");
assert.equal($('nmpEditor').classList.contains('hidden'),true);
w.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
