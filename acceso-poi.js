/* Solicitud de acceso: registro de la persona (sin sesión) y revisión de la OPP. Los permisos se repiten en la base (acceso_revisar). */
var POIAcceso = (function () {
  'use strict';
  var FUN = { UNIDAD: 'Registro la información de mi unidad', JEFE_UO: 'Jefatura de la unidad (consulta)', SEC_UP: 'Sectorista de UP', ASIS_UP: 'Asistente de UP (prepara la revisión)', JEFE_UP: 'Jefatura de UP', SEC_UPO: 'Sectorista de UPO', ASIS_UPO: 'Asistente de UPO (prepara la revisión)', JEFE_UPO: 'Jefatura de UPO', JEFE_OPP: 'Jefatura de la OPP' };
  var ROL = Object.assign({}, FUN, { UNIDAD: 'Unidad (registra)', JEFE_UO: 'Jefatura de unidad (consulta)', ADMIN2: 'Administrador 2 (suplente)' });
  var EXTRA = { UP: ['SEC_UP', 'ASIS_UP', 'JEFE_UP'], UPO: ['SEC_UPO', 'ASIS_UPO', 'JEFE_UPO'], OPP: ['JEFE_OPP'] }, turno = 0, aviso = '', principal = false;
  function sector(r) { return ['SEC_UP', 'SEC_UPO', 'ASIS_UP', 'ASIS_UPO'].includes(r); }
  function revisa() { return !!(S.data && S.data.roles_v2 && S.sesion && ['ADMIN', 'JEFE_UP', 'JEFE_UPO', 'SEC_UP', 'SEC_UPO'].includes(S.sesion.rol)); }
  function opciones(l, v) { return l.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); }

  // ---------- Formulario en la pantalla de ingreso ----------
  function funciones() {
    var cc = $('acCentro').value, f = $('acFuncion'), v = f.value, l = ['UNIDAD', 'JEFE_UO'].concat(EXTRA[cc] || []);
    f.innerHTML = '<option value="">Elige</option>' + opciones(l.map(function (k) { return [k, FUN[k]]; }), v);
  }
  function limpiarError() { $('acMsg').textContent = ''; $('fAcceso').querySelectorAll('[aria-invalid]').forEach(function (e) { e.removeAttribute('aria-invalid'); }); }
  function error(id, t) { $('acMsg').textContent = t; if (id) { $(id).setAttribute('aria-invalid', 'true'); $(id).focus(); } return false; }
  function mostrar(si) {
    $('fLogin').classList.toggle('hidden', si); $('fAcceso').classList.toggle('hidden', !si);
    $('acListo').classList.add('hidden'); $('acCampos').classList.remove('hidden'); limpiarError();
    if (!si) { $('fAcceso').reset(); $('lu').focus(); return; }
    funciones(); $('acNombres').focus();
    if ($('acCentro').options.length > 1) return;
    api('solicitarAcceso', { op: 'centros' }).then(function (j) {
      if (!j.ok) return error('', j.error || 'No se pudo cargar la lista de centros de costo.');
      $('acCentro').innerHTML = '<option value="">Elige</option>' + opciones(j.centros.map(function (c) { return [c, c]; }), '');
    }).catch(function () { error('', 'Sin conexión con el servidor. Vuelve a abrir el formulario.'); });
  }
  function valido(b) {
    if (b.nombres.length < 2) return error('acNombres', 'Escribe tus nombres.');
    if (b.apellidos.length < 2) return error('acApellidos', 'Escribe tus apellidos.');
    if (!/^\d{8,9}$/.test(b.dni)) return error('acDni', 'El DNI debe tener 8 dígitos (9 si es carné de extranjería).');
    if (!b.centro) return error('acCentro', 'Elige tu centro de costo.');
    if (!b.condicion) return error('acCondicion', 'Elige tu condición laboral.');
    if (!b.funcion) return error('acFuncion', 'Elige tu función en el POI.');
    if (b.correo && !/^[a-z0-9][a-z0-9._-]*@atu\.gob\.pe$/i.test(b.correo)) return error('acCorreo', 'El correo institucional debe terminar en @atu.gob.pe. Si no tienes, déjalo vacío.');
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(b.correo_personal) || b.correo_personal.toLowerCase() === b.correo.toLowerCase()) return error('acPersonal', 'Escribe un correo personal válido, distinto del institucional.');
    if (!/^9\d{8}$/.test(b.celular)) return error('acCelular', 'El celular debe tener 9 dígitos y empezar con 9.');
    if (b.clave.length < 10 || !b.clave.trim() || b.clave.indexOf(b.dni) >= 0) return error('acClave', 'La contraseña debe tener al menos 10 caracteres y no incluir tu DNI.');
    if (b.clave !== $('acRepite').value) return error('acRepite', 'Las contraseñas no coinciden.');
    if (!b.acepta) return error('acAcepta', 'Marca la casilla sobre el uso de tus datos.');
    return true;
  }
  function enviar(ev) {
    ev.preventDefault(); limpiarError();
    var v = function (id) { return $(id).value.trim().replace(/\s+/g, ' '); }, boton = $('acEnviar');
    if (boton.disabled) return;
    var b = { nombres: v('acNombres'), apellidos: v('acApellidos'), dni: v('acDni'), centro: v('acCentro'), condicion: v('acCondicion'), funcion: v('acFuncion'), correo: v('acCorreo'), correo_personal: v('acPersonal'), celular: v('acCelular').replace(/\s/g, ''), clave: $('acClave').value, acepta: $('acAcepta').checked };
    if (!valido(b)) return;
    boton.disabled = true;
    return api('solicitarAcceso', b).then(function (j) {
      if (!j.ok) return error('', j.error || 'No se pudo enviar la solicitud.');
      $('fAcceso').reset(); $('acCampos').classList.add('hidden'); $('acListo').classList.remove('hidden');
      $('acListoTxt').textContent = 'Tu solicitud ' + j.numero + ' llegó a la OPP. Cuando la apruebe, ingresa con ' + (b.correo || b.correo_personal).toLowerCase() + ' y la contraseña que creaste. Si ingresas antes, verás el estado de tu solicitud.';
      $('acListo').focus();
    }).catch(function () { error('', 'Sin conexión con el servidor. Tu solicitud no se confirmó.'); }).then(function () { boton.disabled = false; });
  }
  function conectar() {
    if (!$('fAcceso')) return;
    $('bAcceso').onclick = function () { mostrar(true); };
    $('acVolver').onclick = $('acListoVolver').onclick = function () { mostrar(false); };
    $('acCentro').onchange = funciones; $('fAcceso').onsubmit = enviar;
  }

  // ---------- Revisión en la Bandeja ----------
  function rolesDe(x) {
    if (S.sesion.rol !== 'ADMIN') return ['UNIDAD', 'JEFE_UO'];
    return ['UNIDAD', 'JEFE_UO', 'SEC_UP', 'SEC_UPO', 'ASIS_UP', 'ASIS_UPO', 'JEFE_UP', 'JEFE_UPO', 'JEFE_OPP'].concat(principal ? ['ADMIN2'] : []);
  }
  function dato(t, v) { return '<div><dt>' + t + '</dt><dd>' + esc(v || '—') + '</dd></div>'; }
  function ambito(x) { return sector(x.rol) || ['UNIDAD', 'JEFE_UO'].includes(x.rol) ? (x.centros || []).join(', ') : 'Todas las unidades'; }
  function ficha(x) {
    var pend = x.estado === 'PENDIENTE', cs = S.data.centros || [];
    return '<li class="acc-f" data-acc="' + esc(x.numero) + '"><div class="acc-t"><strong>' + esc(x.nombres + ' ' + x.apellidos) + '</strong><span class="hint">' + esc(x.numero) + ' · ' + esc(x.fecha) + '</span>' +
      (pend ? '' : '<span class="chip ' + (x.estado === 'APROBADA' ? 'ok">Aprobada' : 'neu">No aprobada') + '</span>') + '</div>' +
      '<dl>' + dato('DNI', x.dni) + dato('Centro de costo', x.cc) + dato('Condición laboral', x.condicion) + dato('Función que pide', FUN[x.funcion]) + dato('Correo institucional', x.correo === x.correo_personal ? 'No tiene' : x.correo) + dato('Correo personal', x.correo_personal) + dato('Celular', x.celular) + dato('Usuario para ingresar', x.correo) +
      (pend ? '' : dato('Atendió', (x.por || '') + ' · ' + (x.resuelto || '')) + (x.estado === 'APROBADA' ? dato('Rol otorgado', ROL[x.rol]) + dato('Centros con acceso', ambito(x)) : dato('Motivo', x.motivo))) + '</dl>' +
      (!pend ? '' : '<div class="acc-d"><label>Rol<select class="inp" data-acc-rol>' + opciones(rolesDe(x).map(function (r) { return [r, ROL[r]]; }), x.funcion) + '</select></label>' +
        '<label data-acc-uno>Centro de costo<select class="inp" data-acc-cc>' + opciones(cs.map(function (c) { return [c, c]; }), x.cc) + '</select></label>' +
        '<fieldset data-acc-varios class="hidden"><legend>Centros de costo que atiende</legend><button class="btn sec sm" type="button" data-acc-todos>Marcar todos</button>' + cs.map(function (c) { return '<label><input type="checkbox" value="' + esc(c) + '"> ' + esc(c) + '</label>'; }).join('') + '</fieldset>' +
        '<div class="acts"><button class="btn sm" type="button" data-acc-ok>Aprobar</button><button class="btn sec sm" type="button" data-acc-no>No aprobar</button><span class="msg" role="status"></span></div></div>') + '</li>';
  }
  function enlazar(li, x, host, vigente, base) {
    var rol = li.querySelector('[data-acc-rol]'), cc = li.querySelector('[data-acc-cc]'), msg = li.querySelector('.msg'), bs = li.querySelectorAll('.acts button');
    var ajustar = function () { li.querySelector('[data-acc-uno]').classList.toggle('hidden', !['UNIDAD', 'JEFE_UO'].includes(rol.value)); li.querySelector('[data-acc-varios]').classList.toggle('hidden', !sector(rol.value)); };
    var mandar = function (b, listo) {
      bs.forEach(function (e) { e.disabled = true; }); msg.className = 'msg'; msg.textContent = 'Guardando…';
      return api('accesoSolicitudes', Object.assign({ numero: x.numero }, b)).then(function (j) {
        if (!vigente()) return;
        if (!j.ok) { msg.className = 'msg bad'; msg.textContent = j.error || 'No se confirmó el cambio.'; bs.forEach(function (e) { e.disabled = false; }); return; }
        aviso = listo; S.data.alertasPoi = null; return pintar(host, base);
      }).catch(function () { if (vigente()) { msg.className = 'msg bad'; msg.textContent = 'No se confirmó el cambio. Actualiza antes de reintentar.'; bs.forEach(function (e) { e.disabled = false; }); } });
    };
    ajustar(); rol.onchange = ajustar;
    li.querySelector('[data-acc-todos]').onclick = function () {
      var c = Array.from(li.querySelectorAll('[data-acc-varios] input')), si = c.some(function (e) { return !e.checked; });
      c.forEach(function (e) { e.checked = si; }); this.textContent = si ? 'Quitar todos' : 'Marcar todos';
    };
    bs[0].onclick = function () {
      var varios = Array.from(li.querySelectorAll('[data-acc-varios] input:checked'), function (e) { return e.value; }), uno = ['UNIDAD', 'JEFE_UO'].includes(rol.value);
      if (sector(rol.value) && !varios.length) { msg.className = 'msg bad'; msg.textContent = 'Marca los centros de costo que atiende.'; return; }
      var donde = uno ? cc.value : sector(rol.value) ? varios.join(', ') : 'todas las unidades';
      if (!confirm('¿Dar acceso a ' + x.nombres + ' ' + x.apellidos + '?\n\nRol: ' + ROL[rol.value] + '\nCentro de costo: ' + donde)) return;
      return mandar({ op: 'aprobar', rol: rol.value, centro: uno ? cc.value : x.cc, centros: sector(rol.value) ? varios : [] }, 'Acceso activo para ' + x.nombres + ' ' + x.apellidos + '. El portal no envía correos: avísale que ya puede ingresar con ' + x.correo + '.');
    };
    bs[1].onclick = function () {
      var m = prompt('Motivo para ' + x.nombres + ' ' + x.apellidos + ' (lo verá al intentar ingresar):', '');
      if (m === null) return;
      if (m.trim().length < 10) { msg.className = 'msg bad'; msg.textContent = 'Escribe el motivo (mínimo 10 caracteres).'; return; }
      return mandar({ op: 'noAprobar', motivo: m.trim() }, 'La solicitud ' + x.numero + ' no fue aprobada.');
    };
  }
  function pintar(host, vigente) {
    var t = ++turno, ok = function () { return t === turno && vigente(); }, txt = aviso; aviso = '';
    host.innerHTML = '<h2>Solicitudes de acceso al POI</h2><p class="hint">Confirma con la jefatura de la unidad que la persona trabaja ahí antes de aprobar.' + (S.sesion.rol === 'ADMIN' ? '' : ' Los accesos de UP, UPO y OPP los aprueba el administrador.') + '</p>' + (txt ? '<p class="acc-ok" role="status">' + esc(txt) + '</p>' : '') + '<div data-acc-l><p class="empty">Consultando solicitudes…</p></div>';
    var l = host.querySelector('[data-acc-l]');
    return api('accesoSolicitudes', { op: 'listar' }).then(function (j) {
      if (!ok()) return;
      if (!j.ok) { l.innerHTML = '<p class="empty">' + esc(j.error || 'No se pudieron consultar las solicitudes.') + '</p>'; return; }
      principal = j.principal === true;
      var p = j.solicitudes.filter(function (x) { return x.estado === 'PENDIENTE'; }), a = j.solicitudes.filter(function (x) { return x.estado !== 'PENDIENTE'; });
      l.innerHTML = '<h3>Por atender (' + fmt(p.length) + ')</h3>' + (p.length ? '<ul class="acc-l">' + p.map(ficha).join('') + '</ul>' : '<p class="empty">No hay solicitudes pendientes.</p>') +
        (a.length ? '<details><summary>Atendidas (' + fmt(a.length) + ')</summary><ul class="acc-l">' + a.map(ficha).join('') + '</ul></details>' : '');
      p.forEach(function (x) { enlazar(l.querySelector('[data-acc="' + x.numero + '"]'), x, host, ok, vigente); });
    }).catch(function () { if (ok()) l.innerHTML = '<p class="empty">Sin conexión. No se pudieron consultar las solicitudes.</p>'; });
  }
  return { conectar: conectar, revisa: revisa, pintar: pintar };
})();
