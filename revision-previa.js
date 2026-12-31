/* Revisión previa: el asistente de UP o UPO prepara y el sectorista decide. Los permisos se repiten en la base (revision_previa). */
var POIRevision = (function () {
  'use strict';
  var LADO = { NMP: 'UP', CERT: 'UP', SM1: 'UPO', SM2: 'UPO' }, notas = {};
  function ve(t) { var r = S.sesion && S.sesion.rol; return !!(S.data && S.data.roles_v2 && ['ADMIN', 'JEFE_OPP', 'SEC_' + LADO[t], 'ASIS_' + LADO[t], 'JEFE_' + LADO[t]].includes(r)); }
  function texto(t, ref) { var n = ve(t) && notas[t + '·' + ref]; return n && n.sugerencia === 'OBSERVAR' ? n.comentario : ''; }
  function resumen(n) {
    return '<p class="rp-n"><span class="chip ' + (n.sugerencia === 'OBSERVAR' ? 'warn">Sugiere observar' : 'ok">Sugiere conforme') + '</span> ' + (n.comentario ? esc(n.comentario) : 'Sin comentarios.') +
      '<small>Revisión previa de ' + esc(n.por) + ' · ' + esc(n.fecha) + '</small></p>';
  }
  function caja(t, x, puede, repetir) {
    var n = notas[t + '·' + x.ref], d = x.el.ownerDocument.createElement('div');
    x.el.querySelectorAll('[data-previa]').forEach(function (e) { e.remove(); });
    if (!n && !puede) return;
    d.className = 'rp'; d.dataset.previa = x.ref;
    d.innerHTML = (n ? resumen(n) : '') + (puede ? '<button class="btn ' + (n ? 'sec ' : '') + 'sm" type="button" data-previa-abrir>' + (n ? 'Cambiar revisión previa' : 'Preparar revisión') + '</button>' : '');
    x.el.append(d);
    if (puede) d.querySelector('[data-previa-abrir]').onclick = function () { formulario(t, x, d, n, puede, repetir); };
  }
  function formulario(t, x, d, n, puede, repetir) {
    d.innerHTML = '<form><label>Sugerencia para el sectorista<select class="inp" name="s"><option value="">Elige</option><option value="CONFORME">Conforme</option><option value="OBSERVAR">Observar</option></select></label>' +
      '<label class="rp-c">Comentario<textarea class="inp" name="c" rows="3" maxlength="600"></textarea></label><p class="hint">Lo ve el sectorista, no la unidad. No aprueba ni observa la solicitud.</p>' +
      '<div class="acts"><button class="btn sm">Guardar</button><button class="btn sec sm" type="button">Cancelar</button><span class="msg" role="status"></span></div></form>';
    var f = d.querySelector('form'), s = f.querySelector('select'), c = f.querySelector('textarea'), b = f.querySelectorAll('button'), m = f.querySelector('.msg');
    if (n) { s.value = n.sugerencia; c.value = n.comentario; }
    s.focus();
    b[1].onclick = function () { caja(t, x, puede, repetir); };
    f.onsubmit = function (ev) {
      ev.preventDefault(); m.className = 'msg bad';
      if (!s.value) { m.textContent = 'Elige «Conforme» u «Observar».'; s.focus(); return; }
      if (s.value === 'OBSERVAR' && c.value.trim().length < 10) { m.textContent = 'Escribe qué se debe observar (mínimo 10 caracteres).'; c.focus(); return; }
      b[0].disabled = true; m.className = 'msg'; m.textContent = 'Guardando…';
      return api('revisionPrevia', { op: 'guardar', tipo: t, ref: x.ref, sugerencia: s.value, comentario: c.value.trim() }).then(function (j) {
        if (!d.isConnected) return;
        if (!j.ok) { b[0].disabled = false; m.className = 'msg bad'; m.textContent = j.error || 'No se confirmó el guardado.'; return; }
        return repetir();
      }).catch(function () { b[0].disabled = false; m.className = 'msg bad'; m.textContent = 'No se confirmó el guardado. Actualiza antes de reintentar.'; });
    };
  }
  // items: [{el, ref}] ya pintados en la Bandeja. Si la consulta falla, la lista queda como estaba.
  function decorar(t, items, vigente) {
    if (!ve(t) || !items.length) return Promise.resolve();
    return api('revisionPrevia', { op: 'listar', tipo: t }).then(function (j) {
      if (!vigente() || !j || !j.ok) return;
      Object.keys(notas).forEach(function (k) { if (k.indexOf(t + '·') === 0) delete notas[k]; });
      (j.notas || []).forEach(function (n) { notas[t + '·' + n.ref] = n; });
      items.forEach(function (x) { if (x.el && x.el.isConnected) caja(t, x, j.puede === true, function () { return decorar(t, [x], vigente); }); });
    }).catch(function () {});
  }
  return { decorar: decorar, texto: texto };
})();
