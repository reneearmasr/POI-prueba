const {JSDOM}=require('jsdom');
const ExcelJS=require('exceljs');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=readFileSync('index.html','utf8');
(async()=>{
 const dom=new JSDOM(html,{url:'https://poi.test/',runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 for(const s of d.scripts){if(s.src){const path=new URL(s.src);if(!['inicio-poi.js','poimat.js','seguimiento-fisico.js','alta-usuarios-poi.js','seguimiento.js','bandeja-procesos.js'].includes(path.pathname.slice(1)))continue;vm.runInContext(readFileSync(path.pathname.slice(1),"utf8"),dom.getInternalVMContext());}else if(!s.type||s.type==='text/javascript'){w.eval(s.textContent);}}
 w.eval(`
   const m=Array(12).fill(1);
   S.sesion={usuario:'fixture',rol:'UNIDAD',cc:'A'};S.cc='A';S.per=2027;S.token='fixture';S.periodo={estado:'ACTIVO'};YS=['2027','2028','2029'];
   S.data={aos:[{id_ao:'A1',aoi:'AOI-A',sec_func:'0001',nombre_ao:'Actividad de prueba',pa_m:m,pa_um:'DOCUMENTO',pa_acum:true,pa_repr:true}],aoi:[{codigo:'AOI-A',nombre:'Actividad de prueba',unidad_medida:'DOCUMENTO',pa_m:m,pa_acum:true}],tareas:[{id_ao:'A1',codigo:'1',nombre:'Tarea',um:'DOCUMENTO',repr:true,y:{2027:m},acum:true}],roles_v2:true,sm1_disponible:false};
 `);
 d.getElementById('app').classList.remove('hidden');
 const sel=(id,value)=>{const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));};
 d.querySelector('nav button[data-t=sm2]').click();
 sel('sm2-actividad','AOI-A');sel('sm2-fecha','2027-04-01');
 const celda=(key,mes)=>d.querySelector(`#sm2-matriz input[data-sm2-key="${key}"][data-sm2-edit="${mes}"]`);
 assert.equal(d.getElementById('sm2-nivel'),null);
 assert.match(d.getElementById('sm2-matriz').textContent,/meta PA2 de referencia.*propuesta SM2 de prueba.*sin aplicación sobre la meta vigente/);
 assert.equal(d.querySelectorAll('#sm2-matriz .sm2-mes').length,9);
 assert.equal(celda('tar:A1:1',2),null);
 assert.match(celda('tar:A1:1',3).getAttribute('aria-label'),/Abr/);
 assert.ok(celda('tar:A1:1',11));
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
 assert.match(root.querySelector('.sm1-n3 td:nth-child(6)').textContent,/Pendiente de validación/);
 assert.match(root.querySelector('.sm1-resumen').textContent,/Serie validada incompleta/);
 assert.equal(w.POIFisico.lecturaValidada(0,null),'Pendiente de validación');
 assert.equal(w.POIFisico.lecturaValidada(0,0),'Validado');
 assert.equal(w.POIFisico.lecturaValidada(null,null),'Sin registro');
 assert.equal(w.POIFisico.acumulado([0,4],1,false),null);
 assert.equal(w.POIFisico.acumulado([0,null],1,true),null);
 assert.equal(w.POIFisico.acumulado([0,4],1,true),4);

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
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const click=id=>d.getElementById(id).click();
 const labels=panel=>Array.from(panel.querySelectorAll('.poi-form-actions button'),b=>b.textContent);
 const orden=['Cancelar','Descargar formato','Guardar borrador','Enviar a UPO'];
 assert.deepEqual(labels(root),orden);
 let htmlExportado,nombreExportado,excelExportado,descargaLista;
 w.ExcelJS=ExcelJS;
 w.Blob=class { constructor(parts,op){
   if(op?.type==='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')excelExportado=parts[0];
   else htmlExportado=parts.join('');
 } };
 w.URL.createObjectURL=()=> 'blob:fixture';
 w.URL.revokeObjectURL=()=>{};
 w.HTMLAnchorElement.prototype.click=function(){nombreExportado=this.download;descargaLista?.();};
 const excelDescargado=async (boton,seguimiento=false)=>{
   let reloj;
   try{
     await new Promise((resolve,reject)=>{descargaLista=resolve;reloj=setTimeout(()=>reject(Error('Falta descarga XLSX')),5000);boton.click();});
     assert.match(nombreExportado,seguimiento?/^Seguimiento_fisico_.*[.]xlsx$/:/^SM2-.*[.]xlsx$/);
     assert.equal(Buffer.from(excelExportado).subarray(0,2).toString(),'PK');
     const libro=new ExcelJS.Workbook();await libro.xlsx.load(excelExportado);
     return seguimiento?libro:libro.getWorksheet('Anexo SM2');
   }finally{clearTimeout(reloj);descargaLista=null;}
 };
 const filaExcel=(ws,re,fase='Reprogramación')=>{
   for(let i=1;i<=ws.rowCount;i++){
     const fila=ws.getRow(i);
     if(re.test(fila.getCell(1).text) && fila.getCell(5).text===fase)return fila;
   }
   throw Error('No existe la fila '+re);
 };
 textarea.value='=1+1 <texto literal>';
 d.getElementById('sm1Evidencia').value='Referencia de prueba';
 d.getElementById('sm1Medidas').value='Seguimiento y control';
 const segXls=await excelDescargado(d.getElementById('sm1Formato'),true);
 assert.deepEqual(segXls.worksheets.map(x=>x.name),['SM1','SM4']);
 const xsm1=segXls.getWorksheet('SM1'), xsm4=segXls.getWorksheet('SM4');
 assert.equal(xsm1.getCell('A2').value,'ANEXO SM1: SEGUIMIENTO CUANTITATIVO');
 assert.equal(xsm1.getCell('D4').value,'A');
 assert.equal(xsm1.getCell('H4').value.toISOString().slice(0,10),'2027-04-30');
 assert.equal(xsm1.getCell('H8').value,'Programación');
 assert.equal(xsm1.getCell('H9').value,'Ejecución');
 assert.equal(xsm1.getCell('L8').value,39);
 assert.equal(xsm1.getCell('L9').value,33);
 assert.equal(xsm1.getCell('L9').note,'Reportado · Pendiente de validación');
 assert.equal(xsm1.getCell('I9').note,'Sin registro');
 assert.equal(xsm1.getCell('M9').value,null);
 assert.equal(xsm4.getCell('A2').value,'ANEXO SM4: SEGUIMIENTO CUALITATIVO · ABR');
 assert.equal(xsm4.getCell('B7').value,'');
 assert.equal(xsm4.getCell('C7').value,'=1+1 <texto literal>');
 assert.equal(xsm4.getCell('D7').value,'Seguimiento y control');
 assert.match(xsm4.getCell('A9').value,/Referencia de prueba/);
 assert.ok(xsm1.model.merges.includes('A2:U2'));
 if(process.env.SM4_XLSX_MUESTRA)require('node:fs').writeFileSync(process.env.SM4_XLSX_MUESTRA,Buffer.from(excelExportado));
 let confirmaciones=0;
 w.confirm=()=>{confirmaciones++;return false;};
 click('sm1Cancelar');
 assert.equal(confirmaciones,1);assert.equal(textarea.value,'=1+1 <texto literal>');
 w.confirm=()=>true;
 click('sm1Cancelar');
 assert.ok(root.querySelector('.sm1-listado'));
 w.eval(`
   window.pedidos=[];
   window.versionPrueba=1;window.enviado=false;
   window.api=async (accion,data)=>{
     if(accion==='sm1Guardar'){pedidos.push(data);versionPrueba++;enviado=data.op==='remitir';return {ok:true};}
     if(data.historialFicha)return {ok:true,historial:[]};
     return {ok:true,abierto:true,metas_contribucion:true,fichas:[{aoi:'AOI-A',version:versionPrueba,
       estado:enviado?'REMITIDO':'BORRADOR',puede_editar:!enviado,tiene_pdf:true,reportado:{},validado:{}}]};
   };
   SM1.datos=null;pintarSeguimientoFisico();
 `);
 await tick();
 root.querySelector('[data-sm1-abrir]').click();
 root.querySelector('[data-sm1-op=guardar]').click();
 await tick();
 assert.equal(w.pedidos[0].op,'guardar');
 assert.match(d.getElementById('sm1Msg').textContent,/Borrador guardado/);
 root.querySelector('[data-sm1-op=remitir]').click();
 await tick();assert.equal(w.pedidos.length,1);
 for(const el of root.querySelectorAll('[data-sm1-valor]'))el.value='0';
 w.confirm=()=>false;
 root.querySelector('[data-sm1-op=remitir]').click();
 await tick();assert.equal(w.pedidos.length,1);
 w.confirm=()=>true;
 root.querySelector('[data-sm1-op=remitir]').click();
 await tick();assert.equal(w.pedidos[1].op,'remitir');
 assert.match(d.getElementById('sm1Msg').textContent,/Ficha enviada a UPO/);
 assert.equal(root.querySelector('[data-sm1-op=remitir]'),null);
 w.eval(`S.data.tareas.find(x=>x.codigo==='1.1').y[2027]=Array(12).fill(1);`);
 d.querySelector('nav button[data-t=sm2]').click();
 sel('sm2-actividad','AOI-A');sel('sm2-fecha','2027-04-21');
 const panel=d.getElementById('tSm2');
 assert.deepEqual(labels(panel),orden);
 assert.equal(panel.querySelector('.poi-form-actions button:last-child').disabled,true);
 assert.ok(celda('tar:A1:1.1',3));
 celda('tar:A1:1.1',3).value='12';
 celda('tar:A1:1.1',6).value='4';
 d.getElementById('sm2-sustento').value='Sustento de prueba';
 click('sm2-guardar');
 assert.match(d.getElementById('sm2-mensaje').textContent,/^Borrador temporal guardado/);
 assert.doesNotMatch(panel.textContent,/Envío no disponible/);
 assert.ok(d.getElementById('sm2-sin-envio').closest('.sm2-aviso'));
 assert.equal(w.pedidos.length,2);
 celda('tar:A1:1.1',3).value='99';
 click('sm2-cancelar');
 sel('sm2-actividad','AOI-A');
 assert.equal(celda('tar:A1:1.1',3).value,'12');
 assert.equal(celda('tar:A1:1.1',6).value,'4');
 assert.equal(d.getElementById('sm2-sustento').value,'Sustento de prueba');
 let hoja=await excelDescargado(d.getElementById('sm2-exportar'));
 assert.match(hoja.getCell('A3').value,/Simulación no remitida/);
 assert.match(hoja.getCell('A6').value,/Sustento de prueba/);
 sel('sm2-fecha','2027-06-11');
 assert.equal(celda('tar:A1:1.1',3),null);
 assert.ok(celda('tar:A1:1.1',5));
 assert.equal(celda('tar:A1:1.1',6).value,'4');
 assert.ok(celda('tar:A1:1.1',11));
 hoja=await excelDescargado(d.getElementById('sm2-exportar'));
 assert.equal(filaExcel(hoja,/Acción 0089[.]1[.]1/).getCell(9).value,1); // abril quedó bloqueado
 celda('tar:A1:1.1',6).value='-3'; click('sm2-guardar');
 assert.equal(celda('tar:A1:1.1',6).getAttribute('aria-invalid'),'true');
 assert.match(d.getElementById('sm2-mensaje').textContent,/no negativas/);
 w.eval(`S.periodo.estado='CERRADO'; pintarSm2();`);
 assert.equal(panel.querySelector('.sm2-mes'),null);
 assert.equal(d.getElementById('sm2-guardar').disabled,true);
 w.eval(`S.periodo.estado='ACTIVO';`);
 assert.equal(w.pedidos.length,2);
 // Caso real acotado: el transporte simulado comprueba el contrato de la UI.
 w.eval(`
   S.sesion.cc='DAAS';S.cc='DAAS';S.sm2=null;S.data.centros=['DAAS'];
   S.data.aos[0].aoi='AOI00171700169';S.data.aoi[0].codigo='AOI00171700169';
   S.data.tareas.find(t=>t.codigo==='1.2').y[2027]=[0,2,0,0,2,33,1,1,0,1,1,35];
   window.entrega=null;window.escrituras=0;
   window.api=async (accion,p)=>{
     if(accion!=='sm2Prueba') return {ok:false};
     if(p.op==='consultar')return {ok:true,habilitado:true,solicitud:entrega};
     if(p.op!=='enviar') return {ok:false};
     escrituras++;
     entrega={folio:'SM2-PRUEBA-2027-06-DAAS-001',fecha_envio:'2026-12-29T15:15:00Z',
       meta_vigente:33,meta_propuesta:p.meta,anual_vigente:76,anual_propuesta:78,sustento:p.sustento,solicitante:'fixture'};
     if(p.fecha!=='2027-06-22'||p.accion_sm2!=='0089.1.2')return {ok:false};
     return {ok:true,solicitud:entrega};
   };
   pintarSm2();
 `);
 sel('sm2-actividad','AOI00171700169');sel('sm2-fecha','2027-06-22');
 await tick();assert.equal(d.getElementById('sm2-enviar').disabled,false);
 click('sm2-enviar');await tick();assert.equal(w.escrituras,0);
 celda('tar:A1:1.2',5).value='35';
 d.getElementById('sm2-sustento').value='Prueba <b>sin HTML</b>';
 w.confirm=()=>false;click('sm2-enviar');await tick();assert.equal(w.escrituras,0);
 w.confirm=()=>true;
 celda('tar:A1:1.2',6).value='2';
 click('sm2-enviar');await tick();
 assert.equal(w.escrituras,0);
 assert.match(d.getElementById('sm2-folio').textContent,/admite solo/);
 celda('tar:A1:1.2',6).value='1';
 click('sm2-enviar');await tick();
 assert.equal(w.escrituras,1);assert.match(d.getElementById('sm2-folio').textContent,/En revisión UPO/);
 assert.equal(d.getElementById('sm2-enviar').disabled,true);
 w.eval("S.sesion.rol='SEC_UPO'");
 d.querySelector('nav button[data-t=nmp]').click();d.querySelector('[data-bandeja-grupo=sSm2]').click();await tick();
 assert.match(d.getElementById('poiSm2Lista').textContent,/76 → 78/);
 assert.match(d.getElementById('poiSm2Lista').textContent,/<b>sin HTML<\/b>/);
 w.eval(`
   entrega.estado='EN_REVISION';entrega.version=1;
   window.eventos=[{evento:'ENVIADA',actor:'fixture',fecha:entrega.fecha_envio}];
   window.api=async (a,p)=>{
     if(p.op!=='consultar'){
       if(p.version!==entrega.version)throw Error('versión incorrecta');
       const e={observar:'OBSERVADA',conformar:'CONFORME',reenviar:'REENVIADA'}[p.op];
       entrega.estado=e==='REENVIADA'?'EN_REVISION':e;entrega.version++;
       eventos.push({evento:e,actor:S.sesion.rol,fecha:entrega.fecha_envio,comentario:p.comentario});
       if(p.op==='reenviar'){entrega.sustento=p.comentario;entrega.meta_propuesta=p.meta;entrega.anual_propuesta=43+p.meta;}
     }
     return {ok:true,solicitud:entrega,historial:eventos,subsanacion_meta:true,puede_atender:S.sesion.rol==='SEC_UPO'&&entrega.estado==='EN_REVISION',
       puede_reenviar:S.sesion.rol==='UNIDAD'&&entrega.estado==='OBSERVADA'};
   };
 `);
 const irBandeja=()=>{d.querySelector('nav button[data-t=nmp]').click();d.querySelector('[data-bandeja-grupo=sSm2]').click();};
 const accion=(op)=>d.querySelector('#sm2AtencionForm button[value='+op+']');
 irBandeja();await tick();assert.ok(accion('conformar'));
 accion('observar').click();
 assert.match(d.querySelector('#sm2AtencionForm [role=status]').textContent,/motivo/);
 d.getElementById('sm2AtencionTexto').value='Revisar <cobertura>';
 accion('observar').click();await tick();assert.match(d.getElementById('poiSm2Lista').textContent,/Observada.*Revisar <cobertura>/s);
 assert.equal(d.querySelector('#sm2AtencionForm'),null);
 w.eval("S.sesion.rol='JEFE_UPO'");irBandeja();await tick();
 assert.equal(d.querySelector('#sm2AtencionForm'),null);
 w.eval("S.sesion.rol='UNIDAD'");irBandeja();await tick();
 assert.equal(d.getElementById('sm2MetaCorregida').value,'35');
 accion('reenviar').click();
 assert.match(d.querySelector('#sm2AtencionForm [role=status]').textContent,/Corrige/);
 const met=d.getElementById('sm2MetaCorregida');met.value='34';met.dispatchEvent(new w.Event('input'));
 assert.match(d.getElementById('sm2MetaAnual').textContent,/77/);
 d.getElementById('sm2AtencionTexto').value='Cobertura corregida';accion('reenviar').click();await tick();
 assert.match(d.getElementById('poiSm2Lista').textContent,/33 → 34.*76 → 77/s);
 assert.match(d.getElementById('poiSm2Lista').textContent,/En revisión UPO/);
 w.eval("S.sesion.rol='SEC_UPO'");irBandeja();await tick();
 accion('conformar').click();await tick();assert.match(d.getElementById('poiSm2Lista').textContent,/Conformidad técnica UPO/);
 assert.equal(d.querySelector('#sm2AtencionForm'),null);
 // El mismo folio subsanado se puede consultar en las dos matrices sin escribir PA2.
 const fotos=w.eval(`JSON.stringify(S.data.tareas)`);
 d.querySelector('nav button[data-t=sm2]').click();
 sel("sm2-actividad","AOI00171700169");
 await tick();
 const ver=d.getElementById('sm2-vista-folio');
 assert.ok(ver);
 assert.equal(d.querySelectorAll('#tSm2 .sm2-anexo-tabla').length,1);
 assert.equal(d.querySelector('#sm2-matriz'),null);
 const tipo=(host,id,propuesta)=>host.querySelector('tr[data-sm2-nivel="'+id+'"]'+(propuesta?'.sm2-propuesta':':not(.sm2-propuesta)'));
 assert.equal(tipo(ver,'0089.1.2',false).querySelector('[data-sm2-mes="5"]').textContent,'33');
 const pJun=tipo(ver,'0089.1.2',true).querySelector('[data-sm2-mes="5"]');
 assert.equal(pJun.textContent,'34');assert.ok(pJun.classList.contains('sm2-cambio'));
 assert.equal(tipo(ver,'0089.1.2',true).lastElementChild.textContent,'77');
 assert.equal(ver.querySelectorAll('input').length,0);
 hoja=await excelDescargado(ver.querySelector('[data-sm2-exportar-folio]'));
 assert.equal(hoja.getCell('A1').value,'ANEXO SM2: REPROGRAMACIÓN FÍSICA');
 assert.match(hoja.getCell('A5').value,/Cobertura corregida/);
 assert.equal(filaExcel(hoja,/Acción 0089[.]1[.]2/).getCell(11).value,34);
 const programa=d.body.appendChild(d.createElement('div'));
 w.programaPrueba=programa;
 w.eval(`pintarMatrizPa2(programaPrueba,S.data.aoi[0],S.data.aos,2027)`);
 const dp=programa.querySelector('.sm2-anexo-folio');
 dp.open=true;dp.ontoggle();await tick();
 assert.equal(tipo(dp,'0089.1.2',true).querySelector('[data-sm2-mes="5"]').textContent,'34');
 assert.equal(w.eval(`JSON.stringify(S.data.tareas)`),fotos);
 w.eval(`entrega.estado='OBSERVADA';`);
 dp.open=false;dp.open=true;dp.ontoggle();await tick();
 assert.match(dp.textContent,/cuando UPO registre la conformidad/);
 assert.equal(dp.querySelector('.sm2-anexo-tabla'),null);
 // Solicitud general: fecha simulada de enero y dos metas en un solo folio.
 w.eval(`
   S.sesion.rol='UNIDAD';S.data.centros=['DAAS'];
   window.api=async (a,p)=>{
     if(p.op==='loteEstado')return {ok:true,version_sm2:1,enviar:true};
     if(p.op==='loteEnviar'){
       window.envioMultimes=p;
       window.solicitudMultimes={...p,folio:7,fecha_sim:p.fecha,estado:'EN_REVISION',
          cambios:p.cambios.map(c=>({...c,codigo:'0089.1.2',nombre:'Acción 2',um:'DOCUMENTO'}))};
       return {ok:true,solicitud:solicitudMultimes};
     }
     if(p.op==='loteListar')return {ok:true,solicitudes:window.solicitudMultimes ? [
       {folio:7,aoi:solicitudMultimes.aoi,estado:'EN_REVISION',celdas:2},
       {folio:6,aoi:solicitudMultimes.aoi,estado:'CONFORME',celdas:1}
     ]:[]};
     if(p.op==='loteVer')return {ok:true,solicitud:String(p.folio)==='6'?
       {...solicitudMultimes,folio:6,estado:'CONFORME',cambios:[{...solicitudMultimes.cambios[0],meta:36}]}:solicitudMultimes,historial:[]};
     if(p.op==='consultar')return {ok:true,solicitud:entrega,historial:[{evento:'OBSERVADA',actor:'sectorista',fecha:'2027-06-22',comentario:'Precisar cobertura del piloto'}]};
     return {ok:false};
   };
 `);
 d.querySelector('nav button[data-t=sm2]').click();
 sel('sm2-actividad','AOI00171700169');sel('sm2-fecha','2027-01-21');await tick();
 assert.equal(d.getElementById('sm2-enviar').disabled,false);
 celda('tar:A1:1.2',5).value='34';
 celda('tar:A1:1.2',6).value='7';
 d.getElementById('sm2-sustento').value='Simulación de junio y julio';
 click('sm2-enviar');await tick();
 const zonaSm2=d.getElementById('tSm2');
 assert.match(zonaSm2.textContent,/SM2-2027-7 enviada/);
 assert.equal(d.getElementById('sm2-folio-selector').value,'7');
 assert.equal(zonaSm2.querySelectorAll('table').length,1);
 assert.equal(tipo(zonaSm2,'0089.1.2',false).querySelector('[data-sm2-mes="5"]').textContent,'33');
 assert.equal(tipo(zonaSm2,'0089.1.2',true).querySelector('[data-sm2-mes="5"]').textContent,'34');
 assert.equal(tipo(zonaSm2,'0089.1.2',true).querySelector('[data-sm2-mes="6"]').textContent,'7');
 sel('sm2-folio-selector','6');await tick();
 assert.equal(zonaSm2.querySelectorAll('table').length,1);
 assert.equal(tipo(zonaSm2,'0089.1.2',true).querySelector('[data-sm2-mes="5"]').textContent,'36');
 assert.equal(tipo(zonaSm2,'0089.1.2',true).lastElementChild.textContent,'79');
 click('sm2-nueva');await tick();
 assert.equal(zonaSm2.querySelectorAll('table').length,1);
 const heredada=celda('tar:A1:1.2',5);
 assert.equal(heredada.value,'34');
 assert.ok(heredada.closest('td').classList.contains('sm2-anterior'));
 assert.match(heredada.closest('td').title,/SM2-2027-7/);
 assert.equal(tipo(zonaSm2,'0089.1.2',false).querySelector('[data-sm2-mes="5"]').textContent,'33');
 assert.equal(celda('tar:A1:1.2',6).value,'7');
 click('sm2-preview');
 assert.match(d.getElementById('sm2-mensaje').textContent,/No hay cambios nuevos/);
 heredada.value='38';heredada.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.ok(heredada.closest('td').classList.contains('sm2-cambio'));
 heredada.value='34';heredada.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.ok(heredada.closest('td').classList.contains('sm2-anterior'));
 w.eval(`const apiPrev=window.api;window.api=async (a,p)=>{
   if(p.op==='loteEnviar'){window.segundoEnvio=p;return {ok:false,error:'Solo captura de prueba'};}
   return apiPrev(a,p);
 };`);
 celda('tar:A1:1.2',6).value='8';
 d.getElementById('sm2-sustento').value='Ajuste de julio';
 click('sm2-enviar');await tick();
 assert.deepEqual(JSON.parse(JSON.stringify(w.segundoEnvio.cambios)),[{nivel:'tar:A1:1.2',mes:7,base:w.envioMultimes.cambios.find(c=>c.mes===7).base,meta:8}]);
 celda('tar:A1:1.2',6).value='7';
 d.getElementById('sm2-sustento').value='';
 click('sm2-ver-remitidas');await tick();
 assert.equal(d.getElementById('sm2-folio-selector').value,'7');
 assert.equal(zonaSm2.querySelectorAll('table').length,1);
 assert.equal(zonaSm2.querySelectorAll('input.sm2-mes').length,0);
 hoja=await excelDescargado(zonaSm2.querySelector('[data-descarga-sm2]'));
 assert.match(hoja.getCell('A3').value,/SM2-2027-7/);
 assert.equal(hoja.getCell('A1').fill.fgColor.argb,'FF18375E');
 assert.ok(hoja.model.merges.includes('F7:R7'));
 const baseXls=filaExcel(hoja,/Acción 0089[.]1[.]2/,'Programación'),propXls=filaExcel(hoja,/Acción 0089[.]1[.]2/);
 assert.equal(baseXls.getCell(11).value,33);
 assert.equal(propXls.getCell(11).value,34);
 assert.equal(propXls.getCell(12).value,7);
 assert.equal(propXls.getCell(11).fill.fgColor.argb,'FFFFE196');
 assert.equal(propXls.getCell(18).value.result,83);
 assert.match(propXls.getCell(18).value.formula,/ROUND\(SUM/);
 assert.ok(hoja.pageSetup.orientation==='landscape');
 if(process.env.SM2_XLSX_MUESTRA)require('node:fs').writeFileSync(process.env.SM2_XLSX_MUESTRA,Buffer.from(excelExportado));

 assert.deepEqual(Array.from(w.envioMultimes.cambios,c=>c.mes),[6,7]);
 irBandeja();await tick();
 const lote=d.querySelector('#poiBandejaLotesSm2 [data-folio-sm2]');
 const bandeja=d.getElementById('poiBandejaLotesSm2');
 assert.equal(bandeja.querySelectorAll('h2').length,1);
 assert.match(bandeja.querySelector('h2').textContent,/Mis solicitudes de reprogramación física/);
 assert.equal(bandeja.querySelectorAll('[data-folio-sm2]').length,2);
 assert.equal(bandeja.querySelector('.sm2-bandeja-anterior').open,false);
 assert.equal(bandeja.querySelector('.sm2-bandeja-anterior').hidden,false);
 assert.match(bandeja.querySelector('#poiSm2Lista').textContent,/Precisar cobertura del piloto/);
 assert.equal(bandeja.querySelector('[data-lista-sm2]'),null);
 assert.equal(lote.getAttribute('aria-label'),'Ver SM2-2027-7');lote.click();await tick();
 assert.equal(lote.getAttribute('aria-expanded'),'true');
 assert.match(d.querySelector('#poiBandejaLotesSm2 [data-detalle-sm2]').textContent,/Simulación de junio y julio/);
 assert.match(d.querySelector('#poiBandejaLotesSm2 .sm2-folio-tabla').textContent,/Jun.*33.*34.*Jul.*1.*7/s);
 lote.click();
 assert.equal(lote.getAttribute('aria-expanded'),'false');
 assert.equal(bandeja.querySelector('[data-detalle-sm2]').hidden,true);
 dom.window.close();
 console.log('SM1/SM2: navegación, mes editable, aviso de consulta y captura autorizada conformes en DOM local.');
})().catch(e=>{console.error(e);process.exitCode=1;});
