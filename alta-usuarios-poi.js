/* Alta nominal. Los controles de autorización se repiten en el servidor. */
var POIAltaUsuario = (function () {
  'use strict';
  var roles = ['JEFE_OPP','JEFE_UPO','JEFE_UP','SEC_UPO','SEC_UP','ASIS_UPO','ASIS_UP','ADMIN2'];
  var enviando = false, version = 0;
  function puedeCrear() { return puedeGestionarUsuariosPoi() && S.data?.crear_usuario_disponible === true; }
  function sector(r) { return ['SEC_UPO','SEC_UP','ASIS_UPO','ASIS_UP'].includes(r); }
  function form() { return $('formAltaUsuarioPoi'); }
  function disponibilidad(catalogoListo) {
    var b = $('uAltaPoi');
    b.classList.toggle('hidden', !puedeCrear());
    b.disabled = !catalogoListo || enviando;
  }
  function actualizar() {
    var r = $('altaRolPoi').value, limitado = sector(r);
    $('altaAmbitoPoi').classList.toggle('hidden', !limitado);
    if (!limitado) $('altaCentrosPoi').querySelectorAll('input').forEach(function (c) {c.checked = false;});
    $('altaAmbitoAyudaPoi').textContent = limitado ?
      (S.centrosRoles.length ? 'Selecciona uno o más centros del catálogo autorizado.' : 'No hay centros de costo autorizados en el catálogo.') :
      (r==='ADMIN2' ? 'Todas las unidades · mismas facultades del administrador, salvo nombrar o cambiar administradores.' : r ? 'Todas las unidades · solo consulta.' + (r==='JEFE_UPO' ? ' Puede validar los tres campos PG/PEI autorizados.' : '') : 'Selecciona el perfil de la nueva cuenta.');
    $('altaGuardarPoi').disabled = enviando || !r || (limitado && !S.centrosRoles.length);
  }
  function cerrar() {
    version += 1;
    var f = form();
    f.classList.add('hidden'); f.reset(); $('altaCentrosPoi').replaceChildren();
    $('altaMsgPoi').textContent = '';
    $('uAltaPoi').setAttribute('aria-expanded','false');
  }
  function abrir() {
    if (!puedeCrear() || $('uAltaPoi').disabled || enviando) return;
    cerrarRestablecerPoi();
    $('formRolPoi').classList.add('hidden');
    cerrar();
    $('altaResultadoPoi').textContent = '';
    $('altaRolPoi').replaceChildren(new Option('Selecciona un rol',''));
    roles.forEach(function(r){$('altaRolPoi').add(new Option(rolesPoi[r],r));});
    (S.centrosRoles || []).forEach(function(c){
      var l = document.createElement('label'), chk = document.createElement('input');
      chk.type='checkbox'; chk.value=c; l.append(chk,' '+c); $('altaCentrosPoi').append(l);
    });
    actualizar();
    $('uAltaPoi').setAttribute('aria-expanded','true');
    form().classList.remove('hidden'); $('altaUsuarioPoi').focus();
  }
  async function guardar(ev) {
    ev.preventDefault();
    if (!puedeCrear() || enviando || form().classList.contains('hidden')) return;
    var usuario=$('altaUsuarioPoi').value.trim(), nombre=$('altaNombrePoi').value.trim();
    var rol=$('altaRolPoi').value, clave=$('altaClavePoi').value, msg=$('altaMsgPoi');
    var centros=sector(rol) ? Array.from($('altaCentrosPoi').querySelectorAll('input:checked'),function(x){return x.value;}) : [];
    msg.className='msg bad';
    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(usuario)) {msg.textContent='Revisa el formato del usuario.'; $('altaUsuarioPoi').focus(); return;}
    if (!nombre || nombre.length>120 || !roles.includes(rol)) {msg.textContent='Completa el nombre y elige un rol de la lista.'; return;}
    if (sector(rol) && !centros.length) {msg.textContent='Selecciona uno o más centros de costo.'; return;}
    if (Array.from(clave).length<16 || Array.from(clave).length>128 || !clave.trim()) {msg.textContent='Usa entre 16 y 128 caracteres.'; $('altaClavePoi').focus(); return;}
    if (clave!==$('altaRepitePoi').value) {msg.textContent='Las contraseñas no coinciden.'; $('altaRepitePoi').focus(); return;}
    var token=S.token, turno=version;
    enviando=true; disponibilidad(true);
    form().querySelectorAll('button,input,select').forEach(function(e){e.disabled=true;});
    msg.className='msg'; msg.textContent='Creando cuenta…';
    $('altaClavePoi').value=''; $('altaRepitePoi').value='';
    try {
      var pendiente=api('crearUsuario',{usuario:usuario,nombre:nombre,rol:rol,centros:centros,clave:clave}); clave='';
      var j=await pendiente;
      if (token!==S.token || turno!==version) return;
      if (!j.ok) {msg.className='msg bad';msg.textContent=j.error || 'No se pudo crear la cuenta.'; return;}
      cerrar();
      $('uQ').value=usuario; $('uRolFiltro').value='';
      $('altaResultadoPoi').textContent='Cuenta '+usuario+' creada y activa.';
      await listarUsuariosPoi();
      if (!$('dlgUsr').classList.contains('hidden') && S.token===token) $('uQ').focus();
    } catch (e) {
      if (token===S.token && turno===version) {msg.className='msg bad';msg.textContent='No se confirmó el alta. Revisa el listado antes de volver a intentarlo.';}
    } finally {
      clave=''; enviando=false;
      form().querySelectorAll('button,input,select').forEach(function(e){e.disabled=false;});
      disponibilidad(!!S.centrosRoles && !$('dlgUsr').classList.contains('hidden'));
      if (!form().classList.contains('hidden')) actualizar();
    }
  }
  function conectar() {
    $('uAltaPoi').onclick=abrir;
    $('altaRolPoi').onchange=actualizar;
    $('altaCancelarPoi').onclick=function(){cerrar();$('uAltaPoi').focus();};
    form().onsubmit=guardar;
  }
  return {conectar:conectar,disponibilidad:disponibilidad,cerrar:cerrar};
}());
