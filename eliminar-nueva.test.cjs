const {JSDOM}=require('jsdom'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
test('eliminar actividad nueva: solo lo creado en el portal, confirma y muestra el error',async()=>{
  const src=readFileSync('index.html','utf8').replace(/\r\n/g,'\n'),tomar=n=>src.match(new RegExp('\\nfunction '+n+'\\([\\s\\S]*?\\n}\\n'))[0],linea=n=>src.match(new RegExp('\\nfunction '+n+'\\(.*\\n'))[0];
  const {window:w}=new JSDOM('<button></button>',{url:'https://poi.test',runScripts:'outside-only'});
  w.eval(`var calls=[],cargas=0,resp={ok:false,error:'Ya tiene una nota'},si=false,textos=[],S={data:{sf_pend:['A1']}},tareasDe=()=>[1,2],recursosDe=()=>[1],cargar=()=>{cargas++},api=async(a,p)=>{calls.push([a,p]);return resp;};window.confirm=t=>{textos.push(t);return si;};window.alert=t=>textos.push(t);`+linea('sfPend')+linea('esNueva')+tomar('eliminarNueva'));
  const nueva=(id,cu)=>w.eval(`esNueva({id_ao:'${id}',cu_efp:'${cu}'})`);
  assert.equal(nueva('A1','NUEVA-A1'),true);assert.equal(nueva('A1','0148'),false);assert.equal(nueva('A2','NUEVA-A2'),false);
  w.S.data.sf_confirma=true;assert.equal(nueva('A2','NUEVA-A2'),true);
  const b=w.document.querySelector('button'),va=async()=>{w.eliminarNueva({aoi:'AOI-N001'},'la actividad «X»',[{id_ao:'A1'}],b);await new Promise(r=>setTimeout(r,5));};
  await va();assert.equal(w.calls.length,0);assert.match(w.textos[0],/2 tareas y acciones y 1 recurso/);
  w.si=true;await va();assert.deepEqual(JSON.parse(JSON.stringify(w.calls[0])),['eliminarNueva',{aoi:'AOI-N001'}]);assert.equal(w.textos.at(-1),'Ya tiene una nota');assert.equal(b.disabled,false);assert.equal(w.cargas,0);
  w.resp={ok:true};await va();assert.equal(w.cargas,1);w.close();
});
