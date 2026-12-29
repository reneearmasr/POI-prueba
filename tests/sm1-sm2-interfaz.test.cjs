const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=readFileSync('index.html','utf8');
(async()=>{
 const dom=new JSDOM(html,{url:'https://poi.test/',runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 for(const s of d.scripts){if(s.src){const path=new URL(s.src);if(!['inicio-poi.js','poimat.js','seguimiento-fisico.js','alta-usuarios-poi.js','seguimiento.js'].includes(path.pathname.slice(1)))continue;vm.runInContext(readFileSync(path.pathname.slice(1),"utf8"),dom.getInternalVMContext());}else if(!s.type||s.type==='text/javascript'){w.eval(s.textContent);}}
 w.eval(`
   const m=Array(12).fill(1);
   S.sesion={usuario:'fixture',rol:'UNIDAD',cc:'A'};S.cc='A';S.per=2027;S.token='fixture';S.periodo={estado:'ACTIVO'};YS=['2027','2028','2029'];
   S.data={aos:[{id_ao:'A1',aoi:'AOI-A',sec_func:'0001',nombre_ao:'Actividad de prueba',pa_m:m,pa_um:'DOCUMENTO',pa_acum:true,pa_repr:true}],aoi:[{codigo:'AOI-A',nombre:'Actividad de prueba',unidad_medida:'DOCUMENTO',pa_m:m,pa_acum:true}],tareas:[{id_ao:'A1',codigo:'1',nombre:'Tarea',um:'DOCUMENTO',repr:true,y:{2027:m},acum:true}],roles_v2:true,sm1_disponible:false};
 `);
 d.getElementById('app').classList.remove('hidden');
 const sel=(id,value)=>{const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));};
 d.querySelector('nav button[data-t=sm2]').click();
 sel('sm2-actividad','AOI-A');sel('sm2-fecha','2027-04-21');sel('sm2-nivel','tar:A1:1');
 assert.equal(d.querySelectorAll('#sm2-edicion .sm2-mes').length,1);
 assert.equal(d.querySelectorAll('#sm2-edicion .sm2-fijo').length,11);
 assert.match(d.querySelector('.sm2-mes').getAttribute('aria-label'),/Abr/);
 d.querySelector('nav button[data-t=sgm]').click();
 const root=d.getElementById('poiFisico');
 assert.match(root.textContent,/API de seguimiento físico aún no/);
 const actividad=root.querySelector('tbody td:first-child button[data-sm1-abrir]');
 assert.deepEqual(Array.from(root.querySelectorAll('thead th'),th=>th.textContent),
   ['Actividad o inversión','Meta','Avance físico','Estado','Unidad','UM','Reportado','Validado']);
 assert.equal(root.querySelector('tbody tr').cells.length,8);
 assert.equal(actividad.textContent,'Actividad de prueba');
 assert.match(actividad.parentElement.textContent,/AOI-A/);
 actividad.click();
 assert.equal(d.activeElement.id,'sm1Volver');
 assert.equal(root.querySelector('h2').textContent,'Actividad de prueba');
 assert.match(root.textContent,/Histórico mensual/);
 assert.equal(root.querySelectorAll('[data-sm1-valor]').length,0);
 w.eval(`S.data.sm1_disponible=true;window.api=async()=>({ok:true,abierto:true,fichas:[{aoi:'AOI-A',estado:'BORRADOR',version:1,puede_editar:true,reportado:{},validado:{}}]});pintarSeguimientoFisico();`);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(root.querySelectorAll('[data-sm1-valor]').length,1);
 assert.ok(d.getElementById('sm1Pdf'));
 assert.ok(root.querySelector('[data-sm1-op=guardar]'));

 w.eval(`
   S.data.aos[0].sec_func='0089';
   S.data.aoi[0].pa_m=undefined;
   S.data.tareas[0].propio=true;
   S.data.tareas[0].y['2027'][3]=42;
   for(const [i,meta,contribuye,um] of [[1,0,true,'DOCUMENTO'],[2,35,true,'DOCUMENTO'],[3,4,true,'DOCUMENTO'],[4,1,false,'ACCION']]) {
     S.data.tareas.push({id_ao:'A1',codigo:'1.'+i,nombre:'Acción '+i,um,contribuye,acum:true,y:{2027:[0,0,0,meta]}});
   }
   SM1.mes=3;
   window.api=async()=>({ok:true,abierto:true,metas_contribucion:true,fichas:[{aoi:'AOI-A',estado:'BORRADOR',version:1,puede_editar:true,reportado:{4:{'tar:A1:1':42,'tar:A1:1.1':0,'tar:A1:1.2':30,'tar:A1:1.3':3,'tar:A1:1.4':1}},validado:{}}]});
   pintarSeguimientoFisico();
 `);
 await new Promise(resolve=>setImmediate(resolve));
 for(const nivel of [0,1,2]){
   const row=root.querySelector('.sm1-n'+nivel);
   assert.equal(row.cells[3].lastChild.textContent,'39');
   assert.equal(row.cells[4].lastChild.textContent,'33');
   assert.equal(row.querySelector('input'),null);
 }
 assert.equal(root.querySelectorAll('[data-sm1-valor]').length,4);
 assert.ok(root.querySelector('.sm1-n3 input').value==='0');

 assert.ok(!Array.from(root.querySelectorAll('thead th')).some(x=>x.textContent==='Método'));
 assert.deepEqual(Array.from(root.querySelectorAll('h3.sm1-seccion')).map(x=>x.textContent),['SM1 · Avance físico','SM4 · Sustento','Historial de la ficha']);
 d.getElementById('sm1Volver').click();
 assert.equal(d.activeElement.dataset.sm1Abrir,'AOI-A');
 assert.equal(root.querySelector('tbody td:nth-child(4) .sm1-estado-tabla').textContent,'Borrador');
 assert.ok(!root.querySelector('.sm1-estado'));
 w.eval(`
   const regular=window.api;
   window.api=(accion,req)=>req?.historialFicha ? new Promise(resolve=>{
     window.resolverHist=()=>resolve({ok:true,historial:[
       {evento:'remitir',estado:'REMITIDO',actor:'unidad',fecha:'2027-04-05T13:00:00Z'},
       {evento:'observar',estado:'OBSERVADO',actor:'revisor',fecha:'2027-04-06T14:00:00Z',motivo:'Adjuntar evidencia <abril>'}
     ]});
   }):regular(accion,req);
 `);
 root.querySelector('[data-sm1-abrir]').click();
 assert.match(d.getElementById('sm1Historial').textContent,/Consultando historial/);
 const textarea=d.getElementById('sm1Sustento'); textarea.value='No se debe perder este texto';
 w.resolverHist();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(d.getElementById('sm1Sustento').value,'No se debe perder este texto');
 assert.match(root.querySelector('.sm1-eventos').textContent,/Registro · unidad.*Revisión · revisor/);
 assert.match(root.querySelector('.sm1-eventos').textContent,/Por subsanar/);
 assert.equal(root.querySelector('.sm1-motivo').textContent,'Motivo: Adjuntar evidencia <abril>');
 assert.ok(!root.querySelector('.sm1-estado, .sm1-motivo abril'));
 dom.window.close();
 console.log('SM1/SM2: navegación, mes editable, aviso de consulta y captura autorizada conformes en DOM local.');
})().catch(e=>{console.error(e);process.exitCode=1;});
