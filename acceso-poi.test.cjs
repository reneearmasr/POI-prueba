const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setTimeout(r,2));
function abrir(rol,responde){
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'outside-only'}), w=dom.window;
 w.$=id=>w.document.getElementById(id);w.fmt=String;w.calls=[];
 w.esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 w.S={sesion:{rol},data:{roles_v2:true,centros:['DAAS','DO']}};
 w.api=async(a,b)=>{w.calls.push([a,b]);return responde(b);};
 w.confirm=()=>true;w.prompt=()=>'El correo no corresponde';
 w.eval(fs.readFileSync('acceso-poi.js','utf8')+'\nwindow.POIAcceso=POIAcceso;');
 return w;
}
test('el formulario valida, envía los datos y limpia la contraseña',async()=>{
 const w=abrir('',b=>b.op==='centros'?{ok:true,centros:['DAAS','UP']}:{ok:true,numero:'ACC-0001'}), $=w.$;
 w.POIAcceso.conectar();$('bAcceso').click();await tick();
 assert.ok($('fLogin').classList.contains('hidden'));
 $('acCentro').value='UP';$('acCentro').onchange();
 assert.deepEqual([...$('acFuncion').options].map(o=>o.value),['','UNIDAD','JEFE_UO','SEC_UP','ASIS_UP','JEFE_UP']);
 $('acCentro').value='DAAS';$('acCentro').onchange();
 assert.equal($('acFuncion').options.length,3);
 const datos={acNombres:'Ana',acApellidos:'Demo',acDni:'00000001',acCelular:'900 000 001',acCondicion:'CAS',acCorreo:'ana@otro.pe',acPersonal:'ana@example.com',acFuncion:'UNIDAD',acClave:'clave-ficticia',acRepite:'clave-ficticia'};
 for(const k in datos)$(k).value=datos[k];
 const enviar=()=>$('fAcceso').onsubmit(new w.Event('submit',{cancelable:true}));
 enviar();assert.match($('acMsg').textContent,/atu\.gob\.pe/);assert.equal($('acCorreo').getAttribute('aria-invalid'),'true');
 $('acCorreo').value='ana@atu.gob.pe';enviar();assert.match($('acMsg').textContent,/casilla/);assert.equal(w.calls.length,1);
 $('acAcepta').checked=true;await enviar();
 assert.equal(w.calls[1][1].celular,'900000001');assert.equal(w.calls[1][1].correo_personal,'ana@example.com');
 assert.equal($('acClave').value,'');assert.match($('acListoTxt').textContent,/ACC-0001/);
 // Sin correo institucional, el usuario es el correo personal.
 for(const k in datos)$(k).value=datos[k];
 $('acCentro').value='DAAS';$('acCentro').onchange();$('acFuncion').value='UNIDAD';$('acCorreo').value='';$('acAcepta').checked=true;await enviar();
 assert.equal(w.calls.at(-1)[1].correo,'');assert.match($('acListoTxt').textContent,/ingresa con ana@example\.com/);w.close();
});
test('la OPP aprueba o no aprueba, y el sectorista solo otorga roles de unidad',async()=>{
 const x={numero:'ACC-0001',nombres:'<img>',apellidos:'Demo',dni:'00000001',cc:'DAAS',funcion:'UNIDAD',estado:'PENDIENTE'};
 let w=abrir('SEC_UP',b=>b.op==='listar'?{ok:true,solicitudes:[x]}:{ok:true});
 const host=w.$('bandejaAcceso'), q=s=>host.querySelector(s);
 assert.ok(w.POIAcceso.revisa());await w.POIAcceso.pintar(host,()=>true);
 assert.equal(q('img'),null);assert.equal(q('[data-acc-rol]').options.length,2);
 await q('[data-acc-ok]').onclick();
 const {op,rol,centro}=w.calls[1][1];assert.deepEqual([op,rol,centro],['aprobar','UNIDAD','DAAS']);
 assert.match(q('.acc-ok').textContent,/avísale/);assert.ok(q('[data-acc-no]'),'La lista se vuelve a pintar');
 await q('[data-acc-no]').onclick();assert.equal(w.calls.at(-2)[1].op,'noAprobar');
 w.S.sesion.rol='ADMIN';await w.POIAcceso.pintar(host,()=>true);
 const sel=q('[data-acc-rol]');assert.ok([...sel.options].some(o=>o.value==='ASIS_UPO'));assert.ok(![...sel.options].some(o=>o.value==='ADMIN2'));
 sel.value='ASIS_UPO';sel.onchange();q('[data-acc-todos]').click();await q('[data-acc-ok]').onclick();
 assert.deepEqual([...w.calls.at(-2)[1].centros],['DAAS','DO']);
 w.S.sesion.rol='UNIDAD';assert.equal(w.POIAcceso.revisa(),false);w.close();
});
