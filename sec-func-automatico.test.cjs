const {JSDOM}=require('jsdom'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
test('sec_func por confirmar: solo quien puede ve el botón, valida y envía',async()=>{
  const src=readFileSync('index.html','utf8').replace(/\r\n/g,'\n'),tomar=n=>src.match(new RegExp('\\nfunction '+n+'\\([\\s\\S]*?\\n}\\n'))[0];
  const {window:w}=new JSDOM('<div id="z"><input class="inp"><button class="bSf"></button><span class="msg"></span></div>',{url:'https://poi.test',runScripts:'outside-only'});
  w.eval(`var calls=[],cargas=0,resp={ok:false,error:'Es de otra meta'},preguntas=[],S={data:{sf_pend:['AO1']}},cargar=()=>{cargas++},api=async(a,p)=>{calls.push([a,p]);return resp;};window.confirm=t=>{preguntas.push(t);return true;};`+
    src.match(/\nfunction sfPend\(.*\n/)[0]+tomar('confirmarSf'));
  assert.equal(w.eval("sfPend({id_ao:'AO1'})"),true);assert.equal(w.eval("sfPend({id_ao:'AO2'})"),false);
  const i=w.document.querySelector('input'),b=w.document.querySelector('button'),m=w.document.querySelector('.msg'),va=async v=>{i.value=v;w.confirmarSf({id_ao:'AO1',sec_func:'0202',nombre_ao:'Prueba'},i,b);await new Promise(r=>setTimeout(r,5));};
  await va('N003');await va('0');assert.equal(w.calls.length,0);assert.match(m.textContent,/0202/);
  await va('210');assert.deepEqual(JSON.parse(JSON.stringify(w.calls[0])),['confirmarSecFunc',{id_ao:'AO1',sec_func:'0210'}]);
  assert.match(w.preguntas[0],/Reemplaza al 0202/);assert.equal(m.textContent,'Es de otra meta');assert.equal(b.disabled,false);assert.equal(w.cargas,0);
  w.resp={ok:true};await va('0202');assert.equal(w.cargas,1);assert.doesNotMatch(w.preguntas[1],/Reemplaza/);
  assert.match(src,/S\.data\.sf_confirma \?/);
  w.close();
});
