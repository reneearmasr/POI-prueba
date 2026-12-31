const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {JSDOM}=require('jsdom');
(async()=>{
 const dom=new JSDOM(readFileSync('index.html','utf8'),{url:'https://poi.test',runScripts:'outside-only'});
 const {window:w}=dom,d=w.document;
 for(const s of d.scripts){
  if(s.src){const path=new URL(s.src).pathname.slice(1); if(['inicio-poi.js','poimat.js','seguimiento-fisico.js','seguimiento.js','asistente-poi.js','alta-usuarios-poi.js'].includes(path))vm.runInContext(readFileSync(path,'utf8'),dom.getInternalVMContext());}
  else if(!s.type||s.type==='text/javascript')w.eval(s.textContent);
 }
 w.eval(`S.token='fixture'; S.sesion={rol:'UNIDAD',cc:'A'}; S.cc='A'; S.per=2027; S.data={roles_v2:true,sm1_disponible:true,accesos_poi:{plan_gestion:true},plan:[{numero:'1',estado:'OK'}]};
 window.api=async(accion,args)=>{ if(accion!=='sm1Datos'||args.mes!==12)throw Error('Consulta inesperada');return {ok:true,abierto:true,fichas:[{aoi:'A-001',puede_editar:true},{aoi:'A-002',estado:'VALIDADO'}]};};`);
 for(const rol of ['ADMIN','UNIDAD','SEC_UPO','SEC_UP','ASIS_UPO','ASIS_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP']){
  w.eval('S.sesion.rol='+JSON.stringify(rol));
  assert.equal(w.eval('puedeGestionarUsuariosPoi()'),rol==='ADMIN');
  assert.equal(w.eval('puedeVerPlanPoi()'),['ADMIN','JEFE_OPP','JEFE_UPO'].includes(rol));
  assert.equal(w.eval('puedeVerAsistentePoi()'),true);
  w.eval('pintarRep()');
  assert.equal(d.querySelector('#tRep').textContent.includes('Plan de gestión'),['ADMIN','JEFE_OPP','JEFE_UPO'].includes(rol));
 }
 // Un rol autorizado en UI no recibe acceso Plan si el servidor aún no lo confirma.
 for (const rol of ['ADMIN','JEFE_OPP','JEFE_UPO']) {
   w.eval('S.data.accesos_poi=null; S.sesion.rol='+JSON.stringify(rol));
   assert.equal(w.eval('puedeVerPlanPoi()'),false);
 }
 w.eval("S.sesion.rol='UNIDAD'; pintarAsistentePoi()");
 d.getElementById('asistenteMes').value='12';d.getElementById('asistenteConsulta').click();
 await new Promise(r=>setImmediate(r));
 assert.match(d.getElementById('asistenteEstado').textContent,/Diciembre 2027 · A.*1 de 2 fichas validadas/);
 assert.match(d.getElementById('asistenteFichas').textContent,/A-001 · Sin registro.*A-002 · Validado/);
 assert.match(d.getElementById('asistenteFichas').textContent,/Completa y remite la ficha/);
 assert.match(d.getElementById('asistenteFichas').textContent,/Consulta la ficha validada/);
 w.eval("window.irTab = tab => { window.abiertoDesdeAsistente = tab; };");
 const botonFicha=d.querySelector('button[aria-label="Abrir ficha A-001"]');
 assert.ok(botonFicha);
 w.eval("S.cc='B'");
 botonFicha.click();
 assert.equal(w.abiertoDesdeAsistente,undefined);
 w.eval("S.cc='A'");
 botonFicha.click();
 assert.equal(w.abiertoDesdeAsistente,'sgm');
 assert.equal(w.SM1.ficha,'A-001');
 assert.equal(w.SM1.mes,11);
 d.getElementById('asistenteMes').value='1';d.getElementById('asistenteMes').dispatchEvent(new w.Event('change'));
 assert.equal(d.querySelector('#asistenteFichas button'),null);
 w.eval("window.api=async()=>({ok:true,gestionado:true,abierto:true,habilitadoUnidad:false,baseCorte:{aos:[{aoi:'A-002'},{id_ao:'A-003'}]},fichas:[{aoi:'A-001',estado:'VALIDADO'},{aoi:'A-002',estado:'VALIDADO'}]});");
 d.getElementById('asistenteConsulta').click();
 await new Promise(r=>setImmediate(r));
 assert.match(d.getElementById('asistenteEstado').textContent,/1 de 2 fichas validadas. Corte en solo consulta./);
 assert.doesNotMatch(d.getElementById('asistenteFichas').textContent,/A-001/);
 assert.match(d.getElementById('asistenteFichas').textContent,/A-003 · Sin registro · Corte de solo consulta/);
 w.eval("S.cc=''; pintarAsistentePoi()");
 assert.equal(d.getElementById('asistenteConsulta').disabled,true);
 w.close();
 console.log('Matriz de 10 roles, Plan/descargas y Asistente de solo lectura conformes en DOM local.');
})().catch(e=>{console.error(e);process.exitCode=1;});
