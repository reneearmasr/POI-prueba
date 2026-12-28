const { JSDOM } = require('jsdom');
const assert = require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync('contribucion-poi.js','utf8');
(async function(){
 const win=new JSDOM('<body><div id="mat"></div></body>',{runScripts:'outside-only'}).window;
 win.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 win.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'));};
 win.S={token:'test',cc:'a',per:2027,data:{contribucion_disponible:false}};
 win.esc=(s)=>String(s).replace(/[&"<]/g,(c)=>({'&':'&amp;','"':'&quot;','<':'&lt;'}[c]));
 const a={ao:'AO-TEST',tipo:'Acción',codigo:'1.1',nombre:'Ejemplo <img onerror=alert(1)>'};
 const calls=[];
 win.api=async(accion,datos)=>{
   calls.push([accion,datos]); return accion==='contribucionDatos'
    ? {ok:true,campos:[{grupo:'PEI',referencia:'AEI01:1',nombre:'Indicador nominal',campo:'variable',etiqueta:'Variable del indicador PEI',valor:'<img onerror=alert(1)>',revision:2,estado:'Por validar',puede_validar:true}]}
    : {ok:true,revision:3};
 };
 win.eval(code);
 assert.equal(win.POIContribucion.boton(a),'');
 win.S.data.contribucion_disponible=true;
 assert.equal(win.POIContribucion.boton({...a,tipo:'Tarea'}),'');
 win.document.querySelector('#mat').innerHTML=win.POIContribucion.boton(a);
 win.document.querySelector('#mat button').click();
 await new Promise(setImmediate);
 const dlg=win.document.querySelector('dialog');
 assert.equal(dlg.querySelectorAll('textarea,input').length,0);
 assert.equal(dlg.querySelector('img'),null);
 assert.match(dlg.textContent,/Sin vínculo exacto/);
 assert.match(dlg.textContent,/Variable del indicador PEI/);
 const valid=Array.from(dlg.querySelectorAll('button')).find(x=>x.textContent==='Validar');
 assert.ok(valid);valid.click();
 await new Promise(setImmediate);
 assert.equal(calls[1][0],'contribucionGuardar');
 assert.equal(calls[1][1].op,'validar');
 assert.equal(calls[1][1].revision,2);
 assert.ok(!Object.hasOwn(calls[1][1],'valor'));
 assert.match(dlg.textContent,/Campo validado/);
 win.close();
 console.log('Contribución PG/PEI UI: controles por permiso, texto seguro y validación sin edición.');
})().catch(e=>{console.error(e);process.exitCode=1;});
