const {test}=require('node:test'), assert=require('node:assert/strict'), {JSDOM}=require('jsdom'), {readFileSync}=require('node:fs');
const guia=readFileSync('guia-poi.js','utf8'), bot=readFileSync('bot-poi.js','utf8'), asis=readFileSync('asistente-poi.js','utf8');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function abrir({rol='UNIDAD',cc='DFS',aos=[],editable=true}={}){
 const dom=new JSDOM('<div id="app"><nav><button data-t="prog">Programación</button></nav><button id="bActN">x</button><div id="tProg" class="hidden"><div id="ao-A1"><div class="ao-h">Actividad</div></div><div id="regBox"><div class="reg"><button data-rg="enviar">Enviar</button></div></div></div><div id="tAsistente"></div></div>',{runScripts:'outside-only'}), w=dom.window;
 w.matchMedia=()=>({matches:true}); w.requestAnimationFrame=()=>0; w.Element.prototype.scrollIntoView=()=>{}; w.Element.prototype.getClientRects=()=>[{}];
 w.eval(`window.$=id=>document.getElementById(id); window.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  window.S={cc:${JSON.stringify(cc)},per:2027,token:'t',sesion:{rol:${JSON.stringify(rol)}},data:{sm1_disponible:true}}; window.aos=${JSON.stringify(aos)};
  window.esUnidadPoi=()=>S.sesion.rol==='UNIDAD'; window.esAdminPoi=()=>S.sesion.rol==='ADMIN'; window.regEditable=()=>${editable};
  window.aosVis=()=>aos; window.estadoAo=a=>a.e; window.guardaPrueba={d:{},getItem(k){return this.d[k]||null;},setItem(k,v){this.d[k]=v;}};
  window.puedeVerAsistentePoi=()=>true; window.calls=[]; window.api=async(...a)=>{calls.push(a);return {ok:false};}; window.fetch=async(...a)=>{calls.push(a);};
  window.irTab=t=>{window.tab=t; if(t==='prog') $('tProg').classList.remove('hidden');};`);
 w.eval(guia+';window.GuiaPOI=GuiaPOI;'); w.eval(asis+';pintarAsistentePoi();'); w.eval(bot+';window.BotPOI=BotPOI;');
 await espera(600);
 const d=w.document;
 return {w,d,texto:()=>d.querySelector('.bp-g')?.textContent||'',toca:k=>d.querySelector('[data-bp="'+k+'"]').click()};
}
const A1={id_ao:'A1',nombre_ao:'<b>Actividad</b> uno',e:{ok:false,ficha:false,fisica:true,cuadra:true,cmn:true}};
test('saluda a la unidad, la lleva a lo que falta y no llama a la API',async()=>{
 const x=await abrir({aos:[A1]});
 assert.match(x.texto(),/1 actividad incompleta/); x.toca('completar');
 assert.match(x.texto(),/Entra a Programación/); assert.ok(x.d.querySelector('nav button').classList.contains('bp-luz'));
 x.toca('hacer'); assert.equal(x.w.tab,'prog'); assert.match(x.texto(),/necesita la ficha \(PA 1\)/);
 assert.equal(x.d.querySelector('.bp-s').textContent,A1.nombre_ao); assert.equal(x.d.querySelector('.bp-s b'),null);
 x.toca('luego'); assert.match(x.texto(),/Quedan 1 por completar/);
 assert.equal(x.w.calls.length,0); x.w.close();
});
test('con todo completo señala Enviar a OPP, pero no lo presiona',async()=>{
 const x=await abrir(); let n=0; const b=x.d.querySelector('[data-rg="enviar"]'); b.onclick=()=>n++;
 x.w.irTab('prog'); x.w.aos.push(A1); await espera(500); x.toca('completar'); x.w.aos.length=0; await espera(500);
 assert.match(x.texto(),/Todas tus actividades están completas/); assert.ok(b.classList.contains('bp-luz')); assert.equal(n,0); assert.equal(x.w.calls.length,0); x.w.close();
});
test('con el registro cerrado no ofrece completar',async()=>{
 const x=await abrir({aos:[A1],editable:false}); assert.equal(x.d.querySelector('[data-bp="completar"]'),null); x.w.close();
});
test('solo acompaña a las unidades y a OPP con un centro elegido, y se va al cerrar sesión',async()=>{
 let x=await abrir({rol:'SEC_UPO'}); assert.equal(x.d.querySelector('.bp'),null); x.w.close();
 x=await abrir({rol:'ADMIN',cc:''}); assert.equal(x.d.querySelector('.bp'),null); x.w.close();
 x=await abrir(); assert.ok(x.d.querySelector('.bp')); x.w.S.token=''; await espera(500); assert.equal(x.d.querySelector('.bp'),null); assert.equal(x.d.querySelector('.bp-luz'),null); x.w.close();
});
test('reemplaza a la guía paso a paso, se minimiza y oculta la voz si no hay grabaciones',async()=>{
 const x=await abrir(); x.d.querySelector('#gpQ').value='crear actividad'; x.d.querySelector('#gpQ').dispatchEvent(new x.w.Event('input'));
 x.d.querySelector('[data-gp-item="actividad"]').click(); x.d.querySelector('[data-gp-guiar]').click();
 assert.equal(x.d.querySelector('.gp-pasos'),null); assert.match(x.texto(),/Actividad nueva/); assert.ok(x.d.querySelector('#bActN').classList.contains('bp-luz'));
 assert.ok(x.d.querySelector('[data-bp="voz"]').hidden);
 x.toca('son'); assert.equal(x.w.guardaPrueba.d.botPoiMudo,'1');
 x.toca('chico'); assert.ok(x.d.querySelector('.bp').classList.contains('bp-mini')); assert.equal(x.d.querySelector('.bp-luz'),null); assert.equal(x.w.guardaPrueba.d.botPoi,'mini');
 x.w.close();
});
