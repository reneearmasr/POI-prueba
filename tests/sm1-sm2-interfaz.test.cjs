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
 const sel=(id,value)=>{const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));};
 d.querySelector('nav button[data-t=sm2]').click();
 sel('sm2-actividad','AOI-A');sel('sm2-fecha','2027-04-21');sel('sm2-nivel','tar:A1:1');
 assert.equal(d.querySelectorAll('#sm2-edicion .sm2-mes').length,1);
 assert.equal(d.querySelectorAll('#sm2-edicion .sm2-fijo').length,11);
 assert.match(d.querySelector('.sm2-mes').getAttribute('aria-label'),/Abr/);
 d.querySelector('nav button[data-t=sgm]').click();
 const root=d.getElementById('poiFisico');
 assert.match(root.textContent,/API de seguimiento físico aún no/);
 root.querySelector('[data-sm1-abrir]').click();
 assert.match(root.textContent,/Histórico mensual/);
 assert.equal(root.querySelectorAll('[data-sm1-valor]').length,0);
 w.eval(`S.data.sm1_disponible=true;window.api=async()=>({ok:true,abierto:true,fichas:[{aoi:'AOI-A',estado:'BORRADOR',version:1,puede_editar:true,reportado:{},validado:{}}]});pintarSeguimientoFisico();`);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(root.querySelectorAll('[data-sm1-valor]').length,1);
 assert.ok(d.getElementById('sm1Pdf'));
 assert.ok(root.querySelector('[data-sm1-op=guardar]'));
 dom.window.close();
 console.log('SM1/SM2: navegación, mes editable, aviso de consulta y captura autorizada conformes en DOM local.');
})().catch(e=>{console.error(e);process.exitCode=1;});
