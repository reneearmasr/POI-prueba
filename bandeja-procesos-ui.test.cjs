const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const src=f=>readFileSync(f,'utf8');
(async()=>{
  const w=new JSDOM(src('index.html'),{runScripts:'outside-only'}).window;
  const $=id=>w.document.getElementById(id);
  const calls=[];
  Object.assign(w,{$,S:{sesion:{rol:'UNIDAD'},token:'a',data:{sm1_disponible:true},inicioMes:5,cc:'DAAS',per:2027},
    YS:[2027],esc:s=>String(s).replaceAll('<','&lt;'),POIFisico:{meses:['Enero','Febrero','Marzo','Abril','Mayo','Junio'],arboles:()=>[{id:'A',nombre:'Meta <test>'}],estados:{REMITIDO:'Por revisar'}},SM1:{},fmt:x=>String(x),
    irTab:t=>calls.push(t), esAdminPoi:()=>w.S.sesion.rol==='ADMIN', consultarBorradoresNmp(){},
    disponiblesLotesSm2:()=>true,cargarBandejaSm2Prueba:()=>calls.push('SM2'),
    certItemHtml:(c,puede)=>c.numero+(puede?' Autorizar':' Consultar'),enlazarCertLista(){},enlazarXls(){},
    api:async (op,p)=>{calls.push([op,p]);return op==='sm1Datos'?{ok:true,fichas:[{aoi:'A',estado:'REMITIDO'},{aoi:'B',estado:'OBSERVADO'},{aoi:'C',estado:'BORRADOR'}]}:
      op==='corteMensual'?{ok:true,activo:true,unidades:[{cc:'DAAS'}]}:
      {ok:true,nmp:[{numero:'N1',fecha:'01/01',estado:'EN REVISIÓN',credito:20}],cert:[{numero:'C1',estado:'ENVIADO'}],puedeAtender:w.S.sesion.rol==='SEC_UP'};}
  });
  w.eval(src('bandeja-procesos.js')+'\nwindow.POIBandeja=POIBandeja;');
  $('tNmp').classList.remove('hidden');w.POIBandeja.sincronizar();
  const btn=id=>w.document.querySelector(`[data-bandeja-grupo="${id}"]`);
  assert.deepEqual([...$('bandejaGrupos').children].map(b=>b.dataset.bandejaGrupo),['sNmp','sCert','sSm2','sSm1','sSm3']);
  assert.equal($('bandejaTitulo').textContent,'Mis Solicitudes');
  assert.match(btn('sNmp').textContent,/Mis solicitudes de notas/);
  const tick=()=>new Promise(r=>setTimeout(r,2));
  btn('sSm1').click();await tick();
  assert.match($('bandejaFisico').textContent,/Observado/);
  assert.equal($('bandejaFisico').querySelectorAll('[data-bandeja-ficha]').length,2);
  assert.equal($('bandejaFisico').querySelector('test'),null);
  $('bandejaFisico').querySelector('[data-bandeja-ficha="B"]').click();assert.equal(w.SM1.ficha,'B');assert.equal(calls.at(-1),'sgm');
  btn('sSm3').click();await tick();assert.match($('bandejaFinanciero').textContent,/unidades no envían/);
  w.S.sesion.rol='SEC_UP';w.POIBandeja.sincronizar();await tick();
  assert.equal($('bandejaTitulo').textContent,'Bandeja');
  assert.equal($('bandejaNotasAmbito').querySelectorAll('[data-nota]').length,2);
  btn('sCert').click();await tick();assert.match($('certBox').textContent,/C1 Autorizar/);
  btn('sSm2').click();assert.equal(calls.at(-1),'SM2');
  w.S.sesion.rol='JEFE_UP';w.POIBandeja.sincronizar();await tick();
  assert.equal($('bandejaNotasAmbito').querySelectorAll('[data-nota]').length,0);
  assert.match($('bandejaAmbito').textContent,/Solo consulta/);
  w.close();console.log('OK: cinco grupos, perfiles, SM1/SM4 filtrado y SM3 sin estados ficticios');
})().catch(e=>{console.error(e);process.exitCode=1;});
