/* Alertas del día en Inicio. Reglas calculadas en la base (alertas_poi): solo lectura, sin IA y sin datos personales. */
var POIAlertas = (function () {
  'use strict';
  var GRUPOS = [['sol', 'Solicitudes'], ['prg', 'Programación'], ['eje', 'Ejecución']];
  // clave: [grupo, título, qué significa, quién atiende, botón, destino, columna del monto]
  var R = {
    acceso: ['sol', 'Solicitudes de acceso al POI', 'Personas que esperan su cuenta.', 'OPP (UP o UPO)', 'Abrir solicitudes', 'sAcc'],
    cert_derivar: ['sol', 'Certificaciones por derivar a OPP', 'Todavía no salen de la oficina que las revisa.', 'OA, UA u OGRH', 'Abrir certificaciones', 'sCert', 'Monto'],
    cert_revisar: ['sol', 'Certificaciones por atender', 'Ya fueron derivadas y esperan respuesta.', 'UP', 'Abrir certificaciones', 'sCert', 'Monto'],
    cert_obs: ['sol', 'Certificaciones observadas', 'Corregir y enviar de nuevo. El aviso dura 15 días.', 'Unidad solicitante', 'Abrir certificaciones', 'sCert', 'Monto'],
    nmp_revisar: ['sol', 'Notas de modificación por revisar', 'Esperan la revisión de Presupuesto.', 'UP', 'Abrir notas', 'sNmp', 'Crédito'],
    nmp_obs: ['sol', 'Notas de modificación observadas', 'Corregir y enviar de nuevo. El aviso dura 15 días.', 'Unidad solicitante', 'Abrir notas', 'sNmp', 'Crédito'],
    alta_revisar: ['sol', 'Altas de tareas o recursos por revisar', 'Esperan revisión.', 'OPP', 'Abrir programación', 'prog'],
    alta_obs: ['sol', 'Altas de tareas o recursos observadas', 'Corregir y enviar de nuevo. El aviso dura 15 días.', 'Unidad solicitante', 'Abrir programación', 'prog'],
    pa3_dif: ['prg', 'PA 3 no cuadra con el techo', 'La programación de recursos difiere del techo en más de S/ 1 por partida.', 'Unidad', 'Abrir programación', 'prog', 'Diferencia'],
    cmn_dif: ['prg', 'PA 3 no cuadra con el CMN', 'Diferencia sin una nota de modificación que la explique.', 'Unidad con Abastecimiento', 'Abrir CMN', 'cmn'],
    sin_aoi: ['prg', 'Actividades sin código AOI', 'Falta vincular la actividad con su AOI del CEPLAN.', 'UPO', 'Abrir programación', 'prog'],
    sf_conf: ['prg', 'Sec_func por confirmar', 'Se asignó automáticamente al crear la meta. Abre la ficha de la meta y confírmalo con el SIAF.', 'Sectorista UP', 'Abrir programación', 'prog'],
    sin_meta: ['prg', 'Actividades sin meta física', 'El PA 2 no tiene meta para el año.', 'Unidad', 'Abrir programación', 'prog'],
    sin_ficha: ['prg', 'Fichas PA 1 incompletas', 'Falta la descripción, el indicador o el medio de verificación.', 'Unidad', 'Abrir programación', 'prog'],
    dev_bajo: ['eje', 'Devengado menor a lo programado', 'El devengado no llega al 80 % de lo programado a la fecha de corte.', 'Unidad', 'Abrir ejecución', 'seg', 'Falta devengar'],
    sin_cert: ['eje', 'Gasto programado sin certificar', 'Lo programado a la fecha de corte supera lo certificado en la partida.', 'Unidad', 'Abrir ejecución', 'seg', 'Por certificar'],
    cert_pim: ['eje', 'Certificado mayor al PIM', 'Revisar la partida en el SIAF.', 'UP', 'Abrir ejecución', 'seg', 'Exceso'],
    sin_pim: ['eje', 'Programado en partidas que no están en el SIAF', 'El PA 3 tiene recursos en partidas sin PIM.', 'Unidad con UP', 'Abrir ejecución', 'seg', 'Programado'],
    loc_fuera: ['eje', 'Locadores fuera de su certificación', 'Hay ejecución en el CCP con un RUC que no figura en la certificación.', 'Unidad con UP', 'Abrir ejecución', 'seg', 'Devengado'],
    loc_nohay: ['eje', 'Locadores certificados sin compromiso', 'No figuran en el Formato H con ese CCP.', 'Unidad', 'Abrir ejecución', 'seg', 'Certificado'],
    siaf_viejo: ['eje', 'Corte del SIAF con más de 7 días', 'Cargar un reporte más reciente.', 'UP', 'Abrir ejecución', 'seg']
  };
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
  var abierta = null, todas = false, turno = 0;
  function n(x, uno, varios) { return fmt(x) + ' ' + (x === 1 ? uno : varios); }
  function soles(v) { return v == null ? '—' : 'S/ ' + fmtS(v); }
  function reglas(l) {
    var ix = {};
    l.forEach(function (a) { if (!R[a.k]) return; var x = ix[a.k] = ix[a.k] || { k: a.k, l: [], f: 0 }; x.l.push(a); if (a.f) x.f++; });
    return ix;
  }
  function ir(d) {
    if (d === 'sCert' || d === 'sNmp' || d === 'sAcc') { irTab('nmp'); var b = document.querySelector('[data-bandeja-grupo="' + d + '"]'); if (b) b.click(); } else irTab(d);
  }
  function detalle(x) {
    var r = R[x.k], c = { m: !!r[6] && x.l.some(function (a) { return a.m != null; }), d: x.l.some(function (a) { return a.d != null; }), p: x.l.some(function (a) { return a.p != null; }), t: x.l.some(function (a) { return a.t; }) };
    var v = todas ? x.l : x.l.slice(0, 8);
    return '<div class="al-det" id="alDet"><div class="al-det-c"><div><h4>' + esc(r[1]) + '</h4><p>' + esc(r[2]) + ' <b>Atiende: ' + esc(r[3]) + '.</b></p></div>' +
      '<button class="btn sm" type="button" data-al-ir="' + r[5] + '">' + esc(r[4]) + '</button></div>' +
      '<div class="al-tw"><table><thead><tr><th>Unidad</th><th>' + (r[0] === 'sol' ? 'Número' : 'Sec. func.') + '</th>' + (c.t ? '<th>Detalle</th>' : '') + (c.m ? '<th class="num">' + esc(r[6]) + '</th>' : '') + (c.p ? '<th class="num">Avance</th>' : '') + (c.d ? '<th class="num">Días</th>' : '') + '</tr></thead><tbody>' +
      v.map(function (a) {
        return '<tr><td>' + esc(a.cc || '—') + '</td><td>' + esc(a.id || '') + '</td>' + (c.t ? '<td>' + esc(a.t || '') + '</td>' : '') + (c.m ? '<td class="num">' + soles(a.m) + '</td>' : '') +
          (c.p ? '<td class="num">' + (a.p == null ? '—' : Number(a.p).toLocaleString('es-PE') + ' %') + '</td>' : '') + (c.d ? '<td class="num">' + (a.d == null ? '—' : fmt(a.d)) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      (x.l.length > 8 ? '<button class="al-mas" type="button" data-al-mas>' + (todas ? 'Ver menos' : 'Ver las ' + fmt(x.l.length)) + '</button>' : '') + '</div>';
  }
  function dibuja(root, j) {
    var ix = reglas(j.alertas || []), tot = 0, urg = 0;
    Object.keys(ix).forEach(function (k) { tot += ix[k].l.length; urg += ix[k].f; });
    if (abierta && !ix[abierta]) abierta = null;
    var gx = abierta && R[abierta][0];
    root.innerHTML = '<div class="poi-inicio-cab"><div><h2 id="alTit">Alertas de hoy</h2><p>' + (tot ? n(tot, 'alerta', 'alertas') + (urg ? ' · <b>' + fmt(urg) + ' por atender primero</b>' : '') + '. Elige una para ver el detalle.' : 'No hay nada pendiente con estas reglas.') + '</p></div>' +
      '<span class="poi-inicio-chip">' + esc(j.hoy || '') + '</span></div>' +
      '<div class="al-g">' + GRUPOS.map(function (g) {
        var ks = Object.keys(R).filter(function (k) { return R[k][0] === g[0] && ix[k]; }).sort(function (a, b) { return (ix[b].f > 0) - (ix[a].f > 0); });
        var sin = g[0] === 'eje' && !j.corte;
        return '<section class="al-c" data-al-g="' + g[0] + '"><h3>' + g[1] + '<span>' + fmt(ks.reduce(function (s, k) { return s + ix[k].l.length; }, 0)) + '</span></h3>' +
          (g[0] === 'eje' && j.corte ? '<p class="al-s">SIAF ' + (j.simulado ? '<b>simulado</b> ' : '') + 'al ' + esc(j.corte) + (j.mes ? ' · programado hasta ' + MES[j.mes - 1] : ' · aún sin un mes completo') + '</p>' : '') +
          (ks.length ? ks.map(function (k) {
            var x = ix[k], on = k === abierta;
            return '<button type="button" class="al-r' + (x.f ? ' f' : '') + (on ? ' on' : '') + '" data-al="' + k + '" aria-expanded="' + on + '"' + (on ? ' aria-controls="alDet"' : '') + '><i aria-hidden="true"></i><span>' + esc(R[k][1]) + (x.f ? '<small>' + (x.f === x.l.length ? 'Atender primero' : fmt(x.f) + ' por atender primero') + '</small>' : '') + '</span><b>' + fmt(x.l.length) + '</b></button>';
          }).join('') : '<p class="al-v">' + (sin ? 'Se activa con el primer corte del SIAF de ' + esc(YS[0]) + '.' : '✓ Sin alertas') + '</p>') + '</section>' ;
      }).join('') + '</div>' + (gx ? detalle(ix[abierta]) : '') +
      '<p class="poi-inicio-nota">Se atiende primero: solicitudes con 5 días calendario o más de espera, devengado menor al 80 % de lo programado, gasto sin certificar, certificado mayor al PIM y locadores fuera de su certificación. Se calculan al abrir Inicio.</p>';
    root.querySelectorAll('[data-al]').forEach(function (b) {
      b.onclick = function () { var k = b.dataset.al; abierta = abierta === k ? null : k; todas = false; dibuja(root, j); var q = root.querySelector('[data-al="' + k + '"]'); if (q) q.focus({ preventScroll: true }); var e = $('alDet'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); };
    });
    root.querySelectorAll('[data-al-ir]').forEach(function (b) { b.onclick = function () { ir(b.dataset.alIr); }; });
    var m = root.querySelector('[data-al-mas]'); if (m) m.onclick = function () { todas = !todas; dibuja(root, j); var q = root.querySelector('[data-al-mas]'); if (q) q.focus({ preventScroll: true }); };
  }
  function falla(root, msg) {
    root.innerHTML = '<div class="poi-inicio-cab"><div><h2 id="alTit">Alertas de hoy</h2><p role="alert">' + esc(msg) + '</p></div><button class="btn sec sm" type="button" data-al-re>Reintentar</button></div>';
    root.querySelector('[data-al-re]').onclick = function () { pintar(root); };
  }
  function pintar(root) {
    var t = ++turno, d = S.data, tok = S.token;
    if (d.alertasPoi) return dibuja(root, d.alertasPoi);
    root.innerHTML = '<h2 id="alTit">Alertas de hoy</h2><p role="status">Revisando pendientes…</p>';
    api('alertasPoi').then(function (j) {
      if (t !== turno || d !== S.data || tok !== S.token || !root.isConnected) return;
      if (!j.ok) return falla(root, j.error || 'No se pudieron consultar las alertas.');
      d.alertasPoi = j; dibuja(root, j);
    }).catch(function () { if (t === turno && root.isConnected) falla(root, 'Sin conexión. No se pudieron consultar las alertas.'); });
  }
  return { pintar: pintar, reglas: R };
})();
