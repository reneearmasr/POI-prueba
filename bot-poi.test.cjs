const {test,afterEach}=require('node:test'), assert=require('node:assert/strict'), {JSDOM}=require('jsdom'), {readFileSync}=require('node:fs');
const guia=readFileSync('guia-poi.js','utf8'), bot=readFileSync('bot-poi.js','utf8'), asis=readFileSync('asistente-poi.js','utf8');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const abiertas=[]; afterEach(()=>{ for(const w of abiertas.splice(0)) try { w.close(); } catch {} }); // si una prueba falla, el reloj del bot no deja colgada la corrida
async function abrir({rol='UNIDAD',cc='DFS',aos=[],editable=true,data={}}={}){
 const dom=new JSDOM('<div id="app"><select id="selCc"></select><nav><button data-t="prog">Programación</button><button data-bandeja-grupo="sNmp">Notas</button></nav><button id="bActN">x</button><div id="tProg" class="hidden"><div id="ao-A1"><div class="ao-h">Actividad</div></div><div id="regBox"><div class="reg"><button data-rg="enviar">Enviar</button></div></div></div><div id="tAsistente"></div></div>',{runScripts:'outside-only'}), w=dom.window; abiertas.push(w);
 w.matchMedia=()=>({matches:true}); w.requestAnimationFrame=()=>0; w.Element.prototype.scrollIntoView=()=>{}; w.Element.prototype.getClientRects=()=>[{}];
 w.eval(`window.$=id=>document.getElementById(id); window.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  window.S={cc:${JSON.stringify(cc)},per:2027,token:'t',sesion:{rol:${JSON.stringify(rol)}},data:{sm1_disponible:true,...${JSON.stringify(data)}}}; window.aos=${JSON.stringify(aos)};
  window.esUnidadPoi=()=>S.sesion.rol==='UNIDAD'; window.esAdminPoi=()=>S.sesion.rol==='ADMIN'; window.regEditable=()=>${editable};
  window.aosVis=()=>aos; window.estadoAo=a=>a.e; window.guardaPrueba={d:{},getItem(k){return this.d[k]||null;},setItem(k,v){this.d[k]=v;}};
  window.puedeVerAsistentePoi=()=>true; window.calls=[]; window.api=async(...a)=>{calls.push(a);return {ok:false};}; window.fetch=async(...a)=>{calls.push(a);};
  window.irTab=t=>{window.tab=t; if(t==='prog') $('tProg').classList.remove('hidden');};`);
 w.elegirCentroPoi=cc=>{w.S.cc=cc;}; w.puedeElegirPoi=()=>true; w.eval(readFileSync('alertas-poi.js','utf8')); w.eval(guia+';window.GuiaPOI=GuiaPOI;'); w.eval(asis+';pintarAsistentePoi();'); w.eval(bot+';window.BotPOI=BotPOI;');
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
test('acompaña a todos los perfiles, a OPP sin centro elegido, y se va al cerrar sesión',async()=>{
 for(const rol of ['SEC_UP','SEC_UPO','ASIS_UP','ASIS_UPO','JEFE_UP','JEFE_UPO','JEFE_OPP','JEFE_UO','ROL_NUEVO']){
  const x=await abrir({rol,data:{alertasPoi:{alertas:[]}}}); assert.match(x.texto(),/No veo pendientes para tu perfil en DFS/,rol);
  assert.equal(x.d.querySelector('[data-bp="completar"]'),null); assert.equal(x.d.querySelector('[data-bp="atras"]'),null); assert.equal(x.w.calls.length,0); x.w.close();
 }
 let x=await abrir({rol:'ADMIN',cc:''}); assert.ok(x.d.querySelector('[data-bp="centro"]')); x.toca('centro'); assert.ok(x.d.querySelector('#selCc').classList.contains('bp-luz')); x.w.close();
 x=await abrir({rol:'SEC_UP',cc:''}); assert.equal(x.d.querySelector('.bp'),null); x.w.close();
 x=await abrir(); assert.ok(x.d.querySelector('.bp')); x.w.S.token=''; await espera(500); assert.equal(x.d.querySelector('.bp'),null); assert.equal(x.d.querySelector('.bp-luz'),null); x.w.close();
});
const AL=[{k:'nmp_revisar',cc:'DFS',id:'N1',d:7,f:1},{k:'nmp_revisar',cc:'DIR',id:'N2',d:1},{k:'sin_aoi',cc:'<i>X</i>',id:'0001'},{k:'dev_bajo',cc:'DIR',id:'0002',f:1},{k:'nmp_obs',cc:'DFS',id:'N3',d:1}];
test('cada perfil ve solo los pendientes que le tocan y el bot no resuelve nada',async()=>{
 let x=await abrir({rol:'SEC_UP',data:{alertasPoi:{alertas:AL}}}); assert.match(x.texto(),/Hay 2 pendientes en DFS, 1 por atender primero/);
 x.toca('pend'); assert.deepEqual([...x.d.querySelectorAll('.bp-li')].map(b=>b.dataset.bp),['p:nmp_revisar']);
 x.toca('p:nmp_revisar'); assert.equal(x.w.tab,'nmp'); assert.match(x.texto(),/hace 7 días/); assert.ok(x.d.querySelector('[data-bandeja-grupo="sNmp"]').classList.contains('bp-luz'));
 x.w.S.data.alertasPoi={alertas:[]}; await espera(500); assert.match(x.texto(),/Ya no queda ninguno/); assert.equal(x.w.calls.length,0); x.w.close();
 x=await abrir({rol:'JEFE_UO',data:{alertasPoi:{alertas:AL}}}); x.toca('pend'); assert.deepEqual([...x.d.querySelectorAll('.bp-li')].map(b=>b.dataset.bp),['p:nmp_obs']); x.w.close();
 x=await abrir({rol:'JEFE_UPO',data:{alertasPoi:null}}); assert.match(x.texto(),/Estoy revisando lo pendiente/); assert.equal(x.d.querySelector('[data-bp="pend"]'),null); x.w.close();
});
const P=(cc,registro,o)=>({cc,registro,metas_ley:4,cargadas:4,completas:4,falta_ficha:0,falta_fisica:0,falta_cuadre:0,falta_cmn:0,...o});
test('el administrador ve los centros atrasados, los que esperan validación y abre uno',async()=>{
 const x=await abrir({rol:'ADMIN',cc:'',data:{centros:['A','B','C','D','E'],alertasPoi:{alertas:AL},panel:[P('A','EN REGISTRO'),P('B','EN REGISTRO',{completas:1,falta_ficha:3}),P('C','ENVIADO'),P('D','OBSERVADO',{cargadas:0,completas:0}),P('E','EN REGISTRO',{metas_ley:0}),P('F','CERRADO')]}});
 x.toca('atras'); assert.deepEqual([...x.d.querySelectorAll('.bp-li')].map(b=>b.dataset.bp),['cc:D','cc:B','cc:A']);
 assert.match(x.texto(),/3 centros no han enviado/); assert.match(x.texto(),/Observada. Sin información cargada/); assert.match(x.texto(),/3 de 4 metas por completar: ficha \(3\)/); assert.match(x.texto(),/solo falta enviarla/);
 x.toca('menu'); x.toca('pend'); assert.ok(x.d.querySelector('[data-bp="p:reg_enviado"]')); assert.equal(x.d.querySelector('[data-bp="p:dev_bajo"]'),null);
 x.toca('p:sin_aoi'); assert.equal(x.d.querySelector('.bp-g i:not([class])'),null);
 x.toca('pend'); x.toca('p:reg_enviado'); x.toca('cc:C'); assert.equal(x.w.S.cc,'C'); assert.equal(x.w.tab,'prog'); assert.equal(x.w.calls.length,0); x.w.close();
});
test('con las actividades completas, la OPP ve Validar y no Enviar',async()=>{
 const x=await abrir({rol:'ADMIN',aos:[A1],data:{registro:{estado:'ENVIADO'}}}); x.w.irTab('prog'); x.toca('completar'); x.w.aos.length=0; await espera(500);
 assert.match(x.texto(),/DFS están completas/); assert.match(x.texto(),/esa decisión es tuya/); assert.doesNotMatch(x.texto(),/Ese paso lo das tú/); x.w.close();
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
