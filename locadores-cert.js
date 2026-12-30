// ---------- Certificación de locadores: el recurso es un contenedor con una fila por persona ----------
// No cambia la base ni el formato: cada locador sigue siendo una línea de S.certL (una fila del Excel de certificación).
var LOC_CLAS = '2.3.2.9.1.1';
var LOC_PER = ['nombre', 'dni', 'ruc', 'telefono', 'correo'];
var LOC_COM = ['objeto', 'armadas', 'pago', 'plazo', 'item_siga', 'item_desc', 'organo'];
var LOC_NOM = { nombre: 'Nombre', dni: 'DNI', ruc: 'RUC', telefono: 'Teléfono', correo: 'Correo', objeto: 'Objeto del servicio', armadas: 'N° de armadas', pago: 'Pago por armada (S/)', plazo: 'Plazo (días)', monto: 'Cuantía (S/)', item_siga: 'Código ítem SIGA', item_desc: 'Descripción ítem SIGA', organo: 'Órgano' };
function esLocRec(id) { var r = id && recId(id); return !!r && String(datosRec(r).clasificador || '').replace(/\s/g, '') === LOC_CLAS; }
function esLoc(l) { return S.certEd !== l && esLocRec(l.id_rec); }
function locDe(id) { return S.certL.filter(function (l) { return l.id_rec === id && esLoc(l); }); }
function locTx(v) { return String(v == null ? '' : v).trim(); }
function locVacia(l) { return LOC_PER.every(function (c) { return !locTx(l[c]); }); }
// Los locadores de un mismo recurso van juntos, en el orden en que se registraron
function locOrdenar() {
  var v = {}, o = [];
  S.certL.forEach(function (l) { if (!esLoc(l)) { o.push(l); return; } if (v[l.id_rec]) return; v[l.id_rec] = 1; o = o.concat(locDe(l.id_rec)); });
  S.certL = o;
}
// El pago por armada solo ayuda a calcular: no se guarda, sale de cuantía ÷ armadas cuando es exacto
function locPago(l) {
  if (l.pago != null && l.pago !== '') return l.pago;
  var a = Number(l.armadas), m = Number(l.monto), p = a > 0 && m > 0 ? r2(m / a) : 0;
  return p && Math.abs(p * a - m) < 0.005 ? String(p) : '';
}
function locCalc(l, c) {
  if (c === 'monto') { l.pago = ''; l.pago = locPago(l); return; }
  if (c !== 'armadas' && c !== 'pago') return;
  var a = Number(l.armadas), p = Number(l.pago);
  if (a > 0 && p > 0) l.monto = String(r2(a * p)); else if (c === 'armadas' && l.pago == null) l.pago = locPago(l);
}
function locFalta(l) {
  var f = [], dni = locTx(l.dni), ruc = locTx(l.ruc);
  if (!locTx(l.nombre)) f.push('nombre');
  if (!dni) { if (!/^1[57]\d{9}$/.test(ruc)) f.push('DNI'); } else if (!/^\d{8}$/.test(dni)) f.push('DNI de 8 dígitos');
  if (!/^\d{11}$/.test(ruc)) f.push(ruc ? 'RUC de 11 dígitos' : 'RUC');
  if (!locTx(l.objeto)) f.push('objeto');
  if (!(Number(l.armadas) > 0)) f.push('armadas');
  if (!(Number(l.plazo) > 0)) f.push('plazo');
  if (!(Number(l.monto) > 0)) f.push('cuantía');
  return f;
}
function locAviso(l) {
  var dni = locTx(l.dni), ruc = locTx(l.ruc), a = [];
  if (/^\d{8}$/.test(dni) && /^10\d{9}$/.test(ruc) && ruc.slice(2, 10) !== dni) a.push('El RUC no corresponde al DNI');
  if (dni && S.certL.filter(function (x) { return locTx(x.dni) === dni; }).length > 1) a.push('DNI repetido en la solicitud');
  return a;
}
// Observaciones al enviar: una por persona
function locErrores() {
  var e = [];
  S.certL.forEach(function (l, i) { if (!esLoc(l)) return; var f = locFalta(l); if (f.length) e.push('Línea ' + (i + 1) + ' · ' + codRec(recId(l.id_rec)) + ' · ' + (locTx(l.nombre) || 'locador ' + (locDe(l.id_rec).indexOf(l) + 1)) + ': completa ' + f.join(', ') + '.'); });
  return e;
}
function locAvisos() { var n = S.certL.filter(function (l) { return esLoc(l) && locAviso(l).length; }).length; return n ? '\n\nAviso: ' + n + (n === 1 ? ' locador tiene' : ' locadores tienen') + ' el DNI repetido o un RUC que no corresponde al DNI.' : ''; }
function locReiniciar() { S.locAb = {}; S.locCo = {}; S.locMs = {}; S.locImp = null; }
function locAbrir(id) { if (!S.locAb) locReiniciar(); if (esLocRec(id)) S.locAb[id] = 1; }
function locSaldo(id) { var r = recId(id); return r2(sum12(r.y[YS[0]]) - usadoRec(id)); }
function locNueva(id) {
  var l = nuevaLinea(), c = (S.locCo && S.locCo[id]) || {}; l.id_rec = id;
  LOC_COM.forEach(function (k) { if (locTx(c[k])) l[k] = locTx(c[k]); }); locCalc(l, 'pago'); return l;
}
function locInsertar(id, filas) { var p = -1; S.certL.forEach(function (l, i) { if (l.id_rec === id) p = i; }); S.certL.splice.apply(S.certL, [p < 0 ? S.certL.length : p + 1, 0].concat(filas)); }

function locCajas() {
  if (!S.locAb) locReiniciar();
  var v = {}, h = '';
  S.certL.forEach(function (l) { if (esLoc(l) && !v[l.id_rec]) { v[l.id_rec] = 1; h += locCaja(l.id_rec); } });
  return h;
}
function locCampo(k, val, id, extra, cls) {
  var num = k === 'armadas' || k === 'plazo' || k === 'pago' || k === 'monto';
  return '<div class="' + (cls || '') + '"><label class="l" for="' + id + '">' + LOC_NOM[k] + '</label><input class="inp" id="' + id + '" value="' + esc(val == null ? '' : val) + '"' +
    (num ? ' type="number" min="0" step="' + (k === 'pago' || k === 'monto' ? '0.01' : '1') + '"' : k === 'dni' || k === 'ruc' || k === 'telefono' ? ' inputmode="numeric"' : '') + ' ' + (extra || '') + '></div>';
}
function locCaja(id) {
  var r = recId(id), d = datosRec(r), a = aoDe(r.id_ao), L = locDe(id), ab = !!S.locAb[id], co = S.locCo[id] || {}, ini = S.certL.indexOf(L[0]), k = 'lc' + ini;
  var com = function (c, w) { return locCampo(c, co[c], k + c, 'data-lz-co="' + c + '"' + (c === 'organo' ? ' placeholder="' + esc(d.organo) + '"' : c === 'item_siga' ? ' placeholder="' + esc(d.item_siga) + '"' : ''), w); };
  return '<section class="loc' + (ab ? ' ab' : '') + '" data-loc="' + esc(id) + '" aria-label="Locadores del recurso ' + esc(codRec(r)) + '"><div class="loc-h"><div><strong><span class="mono">' + esc(codRec(r)) + '</span> · ' + esc(r.nombre) + '</strong><span>' + esc(actDe(a).n) + '</span>' +
    '<span>Sec_func <b>' + esc(d.sec_func) + '</b> · Tarea <b>' + esc(d.tarea) + '</b> ' + esc(d.tarea_nombre) + ' · ' + esc(d.fuente) + ' · <span class="mono">' + esc(d.clasificador) + '</span></span></div>' +
    '<div class="loc-x"><span data-lz-lr aria-live="polite">' + locResumen(id) + '</span><button class="btn sm" type="button" data-lz-ab aria-expanded="' + ab + '">' + (ab ? 'Cerrar locadores' : 'Ingresar locadores') + '</button><button class="del" type="button" data-lz-qr title="Quitar este recurso de la solicitud" aria-label="Quitar el recurso ' + esc(codRec(r)) + ' de la solicitud">×</button></div></div>' +
    (!ab ? '' : '<div class="loc-b"><div class="loc-f"><div><label class="l" for="' + k + 'n">Cantidad de locadores</label><input class="inp" style="width:130px" type="number" min="1" max="300" step="1" id="' + k + 'n" data-lz-n value="' + L.length + '"></div>' +
      '<button class="btn sec sm" type="button" data-lz-cr>Crear filas</button><button class="btn sec sm" type="button" data-lz-ad>+ Agregar uno</button>' +
      '<span><input type="file" class="vh" id="' + k + 'f" data-lz-xl accept=".xlsx,.xlsm,.xls,.csv"><label class="btn sm" for="' + k + 'f">Importar mi Excel</label></span><button class="btn sec sm" type="button" data-lz-pl>Descargar plantilla</button></div>' +
      '<p class="msg ' + ((S.locMs[id] || {}).c || '') + '" data-lz-ms aria-live="polite" style="margin:8px 0 0">' + esc((S.locMs[id] || {}).t || '') + '</p><div data-lz-im></div>' +
      '<div class="loc-c"><h4>Datos comunes</h4><div class="loc-g">' + com('objeto', 'w2') + com('armadas') + com('pago') + com('plazo') + com('item_siga') + com('item_desc', 'w2') + com('organo') +
      '<div><button class="btn sec sm" type="button" data-lz-ap>Aplicar a todos</button></div></div><p class="hint" style="margin:8px 0 0">Se copian solo los campos que llenes, y también pasan a las filas nuevas. Cuantía = armadas × pago por armada.</p></div>' +
      L.map(function (l, j) { return locFila(l, j); }).join('') + '<div class="loc-s" data-lz-sa>' + locSaldoHtml(id) + '</div></div>') + '</section>';
}
function locFila(l, j) {
  var i = S.certL.indexOf(l), d = datosRec(recId(l.id_rec)), f = function (c, w) { return locCampo(c, c === 'pago' ? locPago(l) : l[c], 'lo' + i + c, 'data-lz-c="' + c + '"' + (c === 'organo' ? ' placeholder="' + esc(d.organo) + '"' : c === 'item_siga' ? ' placeholder="' + esc(d.item_siga) + '"' : ''), w); };
  return '<div class="loc-p" data-lz-li="' + i + '"><div class="loc-ph"><b>Locador ' + (j + 1) + '</b><span class="hint">línea ' + (i + 1) + '</span><span data-lz-es>' + locChips(l) + '</span><button class="del c-ql" type="button" title="Quitar locador" aria-label="Quitar locador ' + (j + 1) + '">×</button></div>' +
    '<div class="loc-g">' + f('nombre', 'w2') + f('dni') + f('ruc') + f('telefono') + f('correo', 'w2') + '</div><div class="loc-g">' + f('objeto', 'w2') + f('armadas') + f('pago') + f('plazo') + f('monto', 'w2') + '</div>' +
    '<details><summary>Ítem SIGA y órgano</summary><div class="loc-g">' + f('item_siga') + f('item_desc', 'w2') + f('organo', 'w2') + '</div></details></div>';
}
function locChips(l) {
  var f = locFalta(l);
  return (f.length ? '<span class="chip warn">Falta: ' + esc(f.join(', ')) + '</span>' : '<span class="chip ok">Completo</span>') + locAviso(l).map(function (t) { return ' <span class="chip bad">' + esc(t) + '</span>'; }).join('');
}
function locTotal(id) { return r2(locDe(id).reduce(function (s, l) { return s + (Number(l.monto) || 0); }, 0)); }
function locResumen(id) { var L = locDe(id), n = L.filter(function (l) { return !locFalta(l).length; }).length; return '<span class="chip ' + (n === L.length ? 'ok' : 'warn') + '">' + n + ' de ' + L.length + ' completos</span> <b class="num">S/ ' + fmtS(locTotal(id)) + '</b>'; }
function locSaldoHtml(id) {
  var s = locSaldo(id), t = locTotal(id), q = r2(s - t);
  return '<span>Saldo por certificar <b class="num">S/ ' + fmtS(s) + '</b></span><span>Esta solicitud <b class="num">S/ ' + fmtS(t) + '</b></span><span class="' + (q < 0 ? 'dn' : 'd0') + '">' + (q < 0 ? 'Supera el saldo en' : 'Saldo después') + ' <b class="num">S/ ' + fmtS(Math.abs(q)) + '</b></span>';
}
// Redibuja sin mover la pantalla
function locPintar(foco) { var y = window.scrollY; certGuardar(); pintarCert(); window.scrollTo(0, y); var x = foco && document.querySelector(foco); if (x) x.focus(); }
function locMsg(id, t, c) { S.locMs[id] = { t: t, c: c || '' }; }
function enlazarLoc(box) {
  box.querySelectorAll('.loc').forEach(function (el) {
    var id = el.dataset.loc, q = function (s) { return el.querySelector(s); }, sel = '.loc[data-loc="' + CSS.escape(id) + '"] ';
    var vivo = function () { q('[data-lz-lr]').innerHTML = locResumen(id); if (q('[data-lz-sa]')) q('[data-lz-sa]').innerHTML = locSaldoHtml(id); };
    q('[data-lz-ab]').onclick = function () { S.locMs[id] = null; if (S.locAb[id]) { delete S.locAb[id]; if (S.locImp && S.locImp.id === id) S.locImp = null; } else S.locAb[id] = 1; locPintar(sel + '[data-lz-ab]'); };
    q('[data-lz-qr]').onclick = function () {
      var n = locDe(id).filter(function (l) { return !locVacia(l); }).length;
      if (n && !confirm('Se quitará el recurso con ' + n + (n === 1 ? ' locador registrado' : ' locadores registrados') + '. ¿Continuar?')) return;
      var L = locDe(id); S.certL = S.certL.filter(function (l) { return L.indexOf(l) < 0; }); delete S.locAb[id]; delete S.locCo[id]; if (S.locImp && S.locImp.id === id) S.locImp = null; locPintar();
    };
    if (!S.locAb[id]) return;
    q('[data-lz-cr]').onclick = function () {
      var n = Number(q('[data-lz-n]').value), L = locDe(id);
      if (!Number.isInteger(n) || n < 1 || n > 300) { locMsg(id, 'Escribe una cantidad entre 1 y 300.', 'bad'); locPintar(sel + '[data-lz-n]'); return; }
      if (S.certL.length - L.length + n > 500) { locMsg(id, 'La solicitud admite hasta 500 líneas.', 'bad'); locPintar(sel + '[data-lz-n]'); return; }
      var nv = []; for (var i = L.length; i < n; i++) nv.push(locNueva(id)); if (nv.length) locInsertar(id, nv);
      while (L.length > n && locVacia(L[L.length - 1])) { S.certL.splice(S.certL.indexOf(L.pop()), 1); }
      if (L.length > n) locMsg(id, 'Quedaron ' + L.length + ': los que ya tienen datos se quitan uno por uno con ×.', 'bad'); else locMsg(id, nv.length ? nv.length + (nv.length === 1 ? ' fila creada.' : ' filas creadas.') : '', 'ok');
      locPintar(sel + '[data-lz-cr]');
    };
    q('[data-lz-ad]').onclick = function () { if (S.certL.length >= 500) { locMsg(id, 'La solicitud admite hasta 500 líneas.', 'bad'); locPintar(); return; } var l = locNueva(id); locInsertar(id, [l]); S.locMs[id] = null; locPintar('#lo' + S.certL.indexOf(l) + 'nombre'); };
    el.querySelectorAll('[data-lz-co]').forEach(function (x) { x.oninput = function () { (S.locCo[id] = S.locCo[id] || {})[x.dataset.lzCo] = x.value; }; });
    q('[data-lz-ap]').onclick = function () {
      var c = S.locCo[id] || {}, us = LOC_COM.filter(function (k) { return locTx(c[k]); });
      if (!us.length) { locMsg(id, 'Llena al menos un dato común.', 'bad'); locPintar(sel + '[data-lz-ap]'); return; }
      locDe(id).forEach(function (l) { l.pago = locPago(l); us.forEach(function (k) { l[k] = locTx(c[k]); }); if (us.indexOf('armadas') >= 0 || us.indexOf('pago') >= 0) locCalc(l, 'pago'); });
      locMsg(id, 'Datos comunes aplicados a ' + locDe(id).length + (locDe(id).length === 1 ? ' locador.' : ' locadores.'), 'ok'); locPintar(sel + '[data-lz-ap]');
    };
    el.querySelectorAll('.loc-p').forEach(function (p) {
      var l = S.certL[+p.dataset.lzLi], cam = function (c) { return p.querySelector('[data-lz-c="' + c + '"]'); };
      p.querySelectorAll('[data-lz-c]').forEach(function (x) { x.oninput = function () {
        var c = x.dataset.lzC; if (c === 'armadas') l.pago = locPago(l);
        l[c] = c === 'dni' || c === 'ruc' ? x.value.replace(/\s/g, '') : x.value; locCalc(l, c);
        if (c === 'armadas' || c === 'pago') cam('monto').value = l.monto; if (c === 'monto') cam('pago').value = l.pago;
        certGuardar(); if (c === 'dni') el.querySelectorAll('.loc-p').forEach(function (z) { z.querySelector('[data-lz-es]').innerHTML = locChips(S.certL[+z.dataset.lzLi]); }); else p.querySelector('[data-lz-es]').innerHTML = locChips(l);
        vivo(); pintarCertRes();
      }; });
      p.querySelector('.c-ql').onclick = function () {
        if (!locVacia(l) && !confirm('¿Quitar a ' + (locTx(l.nombre) || 'este locador') + ' de la solicitud?')) return;
        if (locDe(id).length === 1) { LOC_PER.concat(LOC_COM, 'monto').forEach(function (c) { l[c] = ''; }); locMsg(id, 'Queda una fila en blanco. Para sacar el recurso usa × en su cabecera.', ''); }
        else { S.certL.splice(S.certL.indexOf(l), 1); S.locMs[id] = null; }
        locPintar(sel + '[data-lz-ad]');
      };
    });
    q('[data-lz-pl]').onclick = function () { var b = this; b.disabled = true; cargarExcelJS(function () { locPlantilla().then(function () { b.disabled = false; }, function () { b.disabled = false; }); }); };
    q('[data-lz-xl]').onchange = function () { var f = this.files[0]; this.value = ''; if (f) locLeer(id, f); };
    if (S.locImp && S.locImp.id === id) locImpPintar();
  });
}
function locPlantilla() {
  var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Locadores', { views: [{ state: 'frozen', ySplit: 1 }] });
  [['NOMBRE', 38], ['DNI', 11], ['RUC', 14], ['TELEFONO', 12], ['CORREO', 30], ['OBJETO DEL SERVICIO', 60], ['N° DE ARMADAS', 11], ['PAGO POR ARMADA', 14], ['PLAZO (DIAS)', 11]].forEach(function (c, i) {
    var x = ws.getRow(1).getCell(i + 1); x.value = c[0]; ws.getColumn(i + 1).width = c[1]; x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5395' } }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (var f = 2; f <= 101; f++) { if (i >= 1 && i <= 3) ws.getRow(f).getCell(i + 1).numFmt = '@'; if (i === 7) ws.getRow(f).getCell(i + 1).numFmt = '#,##0.00'; }
  });
  ws.getRow(1).height = 30;
  return wb.xlsx.writeBuffer().then(function (buf) {
    var u = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), a = document.createElement('a');
    a.href = u; a.download = 'Plantilla de locadores.xlsx'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1000);
  });
}

// ---------- Importar el Excel propio del área ----------
// Busca en todas las hojas la fila de encabezados y reconoce cada columna por su nombre. El archivo se lee en el navegador.
var LOC_BUS = [
  ['item_siga', [/cod\w* .*(item|siga)|^siga$|^item siga/]], ['item_desc', [/descripcion.*(item|siga)/]],
  ['recurso', [/^recurso( |$)|cod\w* .*recurso/]], ['meta', [/^meta$|sec ?func|^secuencia/]],
  ['correo', [/correo|e ?mail/]], ['telefono', [/telef|celular|movil|whatsapp|^cel$|^tel$/]],
  ['ruc', [/\bruc\b|\br u c\b/]], ['dni', [/\bdni\b|\bd n i\b|doc\w* (nacional )?(de )?identidad/, /^(n|no|nro|num|numero)? ?(de )?doc(umento)?$/]],
  ['monto', [/cuantia/, /(monto|importe|costo|valor|pago|honorario|contraprestacion|retribucion).*(total|contrato)|total.*(monto|importe|costo|pago|contrato|servicio|honorario)/, /^total( s| soles| en soles)?$/]],
  ['pago', [/(pago|monto|honorario|costo|importe|valor|precio|retribucion|contraprestacion|tarifa)\w*.*(mensual|unitari|armada|entregable|producto|mes\b|cuota)/, /mensualidad|mensual/, /^honorarios?( s| soles| en soles)?$/]],
  ['armadas', [/armada/, /entregable|cuotas/, /(n|no|nro|num|numero|cant|cantidad) (de )?(pagos|meses|productos)/, /^meses con pago$/, /^meses$/]],
  ['plazo', [/plazo/, /duracion|vigencia/, /(^| )dias( |$)/]],
  ['monto', [/^(monto|importe|costo|valor|presupuesto)( s| soles| en soles)?$/, /^suma de los meses$/]],
  ['objeto', [/objeto/, /(descripcion|denominacion|nombre|tipo|detalle) (del |de )?servicio/, /^servicios?( |$)/, /actividad|funcion|labor/, /puesto|cargo|perfil/, /^descripcion/]],
  ['organo', [/^organo|unidad organica|area usuaria|^area$|^unidad$|^oficina$|^direccion o |^subdireccion/]],
  ['nombre', [/^apellidos y nombres unidos$/, /apellidos? y nombre|nombres? y apellido|nombre completo/, /nombre.*(locador|proveedor|contratista|persona)/, /^(locador|proveedor|contratista|persona|personal|razon social|postor)(es)?( |$)/, /^nombres?$/, /nombre|apellido/]]
];
var LOC_VER = ['nombre', 'dni', 'ruc', 'telefono', 'correo', 'objeto', 'armadas', 'pago', 'plazo', 'monto', 'item_siga', 'item_desc', 'organo'];
var LOC_MES = /(^| )(ene(ro)?|feb(rero)?|mar(zo)?|abr(il)?|may(o)?|jun(io)?|jul(io)?|ago(sto)?|set(iembre)?|sep(tiembre)?|oct(ubre)?|nov(iembre)?|dic(iembre)?)( (20)?\d\d)?$/;
function locH(v) { return norm(v).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function locNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v == null ? '' : v).replace(/s\/\.?|soles|\s/gi, ''), m = s.match(/\d[\d.,]*/); if (!m) return 0; s = m[0].replace(/[.,]+$/, '');
  var c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = /^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s) || 0;
}
function locMapa(H) {
  var m = {}, us = {};
  LOC_BUS.forEach(function (b) { if (m[b[0]] != null) return; b[1].some(function (re) { for (var i = 0; i < H.length; i++) if (!us[i] && H[i] && H[i].length < 90 && !LOC_MES.test(H[i]) && re.test(H[i])) { m[b[0]] = i; us[i] = 1; return true; } return false; }); });
  return m;
}
function locPuntos(m) { var n = 0; Object.keys(m).forEach(function (k) { n += k === 'nombre' || k === 'dni' || k === 'ruc' ? 2 : 1; }); return n; }
// Hoja → { h: encabezados, filas: [{n, v}], fila } con columnas calculadas cuando el dato viene repartido
function locHoja(nom, rs, may) {
  var mej = null;
  for (var i = 0; i < Math.min(rs.length, 40); i++) {
    var a = rs[i] || [], b = rs[i + 1] || [], uno = Array.from(a, locH), dos = [], ult = '';
    for (var c = 0; c < Math.max(a.length, b.length); c++) { if (locH(a[c])) ult = a[c]; dos[c] = ((locH(a[c]) ? a[c] : ult) + ' ' + (b[c] == null ? '' : b[c])).replace(/\s+/g, ' ').trim(); }
    if (uno.filter(Boolean).length < 2) continue;
    var p1 = locPuntos(locMapa(uno)), bTx = Array.from(b, locH).filter(function (x) { return x && !/\d/.test(x); }).length, p2 = bTx >= 2 ? locPuntos(locMapa(dos.map(locH))) : 0;
    if (p1 && (!mej || p1 > mej.p)) mej = { p: p1, i: i, n: 1, t: a };
    if (p2 > (mej ? mej.p : 0) + 1) mej = { p: p2, i: i, n: 2, t: dos };
  }
  if (!mej) return null;
  var fs = rs.slice(mej.i + mej.n).map(function (v, k) { return { n: mej.i + mej.n + k + 1, v: Array.from(v || [], function (x) { return x == null ? '' : x; }) }; }).filter(function (f) { return f.v.some(function (x) { return locTx(x); }); });
  var an = Math.max.apply(null, [mej.t.length].concat(fs.map(function (f) { return f.v.length; }))), h = []; for (var j = 0; j < an; j++) h.push(locTx(mej.t[j]));
  var H = h.map(locH), pos = function (re) { return H.findIndex(function (x) { return re.test(x); }); }, sum = function (t, fn) { fs.forEach(function (f) { f.v[h.length] = fn(f.v); }); h.push(t); H.push(locH(t)); };
  var ap = pos(/paterno/), am = pos(/materno/), a1 = pos(/^apellidos?( del locador)?$/), nn = pos(/^(primer )?nombres?( del locador)?$/), pz = [ap >= 0 ? ap : a1, am, nn].filter(function (x) { return x >= 0; });
  if (pz.length > 1 && nn >= 0) sum('Apellidos y nombres (unidos)', function (v) { return pz.map(function (x) { return locTx(v[x]); }).filter(Boolean).join(' '); });
  var ms = H.map(function (x, k) { return LOC_MES.test(x) ? k : -1; }).filter(function (k) { return k >= 0; });
  if (ms.length > 2) { sum('Suma de los meses', function (v) { return r2(ms.reduce(function (s, k) { return s + locNum(v[k]); }, 0)); }); sum('Meses con pago', function (v) { return ms.filter(function (k) { return locNum(v[k]) > 0; }).length; }); }
  var mp = locMapa(H); return { nom: nom, fila: mej.i + 1, h: h, filas: fs, m: mp, p: locPuntos(mp) + (fs.length ? 0 : -50) };
}
function locLeer(id, f) {
  locMsg(id, 'Leyendo ' + f.name + '…'); S.locImp = null; locPintar();
  var falla = function (t) { locMsg(id, t, 'bad'); locPintar(); };
  cargarXlsx(function () {
    leerArchivo(f).then(function (buf) {
      try {
        if (!buf) throw 0;
        var wb = XLSX.read(buf, { type: 'array' }), hs = wb.SheetNames.map(function (n) { return locHoja(n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: true })); }).filter(function (h) { return h && h.p >= 2; });
      } catch (e) { falla('No se pudo leer ' + f.name + '. Verifica que sea un Excel sin contraseña.'); return; }
      if (!hs.length) { falla('No encontré en ' + f.name + ' una fila de encabezados con nombre, DNI u otros datos. Agrégale títulos a las columnas o usa la plantilla.'); return; }
      var b = 0; hs.forEach(function (h, i) { if (h.p > hs[b].p) b = i; });
      S.locImp = { id: id, archivo: f.name, hojas: hs, s: b, no: {}, si: {} }; S.locMs[id] = null; locPintar('.loc-i');
    });
  });
}
function locDias(v, enc) { var n = locNum(v); return n ? String(Math.round(/\bmes(es)?\b/.test(locH(v)) || (/\bmes(es)?\b/.test(enc) && !/dia/.test(locH(v))) ? n * 30 : n)) : ''; }
// Personas de la hoja, con lo que se corrigió o falta
function locPersonas(I) {
  var h = I.hojas[I.s], m = h.m, r = recId(I.id), d = datosRec(r), ya = locDe(I.id), vis = {}, out = [];
  h.filas.forEach(function (f) {
    var g = function (c) { return m[c] == null || m[c] < 0 ? '' : f.v[m[c]]; }, dig = function (c) { return locTx(g(c)).replace(/\.0+$/, '').replace(/\D/g, ''); }, p = {}, av = [];
    p.nombre = locTx(g('nombre')).replace(/\s+/g, ' ').toUpperCase(); if (/^(sub ?)?total|^cantidad de|^valor de/.test(norm(p.nombre)) || !/[A-ZÑ]{2}/i.test(norm(p.nombre))) p.nombre = '';
    p.dni = dig('dni'); p.ruc = dig('ruc');
    if (!p.dni && /^\d{7,8}$/.test(p.ruc)) { p.dni = p.ruc; p.ruc = ''; }
    if (!p.ruc && /^(10|15|17)\d{9}$/.test(p.dni)) { p.ruc = p.dni; p.dni = ''; }
    if (!p.dni && /^10\d{9}$/.test(p.ruc)) { p.dni = p.ruc.slice(2, 10); av.push('DNI tomado del RUC'); }
    if (/^\d{5,7}$/.test(p.dni)) { p.dni = p.dni.padStart(8, '0'); av.push('DNI completado con cero'); }
    p.telefono = locTx(g('telefono')); p.correo = locTx(g('correo')).toLowerCase(); p.objeto = locTx(g('objeto')).replace(/\s+/g, ' ');
    p.item_siga = locTx(g('item_siga')); p.item_desc = locTx(g('item_desc')); p.organo = locTx(g('organo'));
    var a = Math.round(locNum(g('armadas'))), pg = r2(locNum(g('pago'))), mt = r2(locNum(g('monto')));
    p.armadas = a > 0 ? String(a) : ''; p.pago = pg > 0 ? String(pg) : ''; p.plazo = locDias(g('plazo'), m.plazo >= 0 ? locH(h.h[m.plazo]) : '');
    if (mt > 0 && a > 0 && pg > 0 && Math.abs(a * pg - mt) >= 0.01) { av.push('Armadas × pago no da la cuantía: se usa la cuantía'); p.pago = ''; }
    p.monto = mt > 0 ? String(mt) : a > 0 && pg > 0 ? String(r2(a * pg)) : '';
    if (!p.nombre && !p.dni && !p.ruc && !(p.objeto && (mt > 0 || pg > 0))) return;
    if (!p.nombre && !p.dni && !p.ruc && f.v.some(function (x) { return /^(sub ?)?total/.test(locH(x)); })) return;
    var co = S.locCo[I.id] || {}; LOC_COM.forEach(function (c) { if (!p[c] && locTx(co[c]) && !(c === 'pago' && p.monto)) p[c] = locTx(co[c]); }); if (!p.monto) locCalc(p, 'pago');
    var otro = '', cr = (locTx(g('recurso')).match(/^\d{3,4}\.\d+(\.\d+)+/) || [''])[0], me = (locTx(g('meta')).match(/\d+/) || [''])[0];
    if (cr && cr.replace(/^\d+/, function (x) { return x.padStart(4, '0'); }) !== codRec(r)) otro = 'Es del recurso ' + cr; else if (me && me.padStart(4, '0') !== String(d.sec_func)) otro = 'Es del sec_func ' + me.padStart(4, '0');
    var cl = p.dni || p.ruc || norm(p.nombre), rep = cl && !otro && vis[cl]; if (cl && !otro && !vis[cl]) vis[cl] = f.n;
    p.act = ya.find(function (l) { return p.dni && locTx(l.dni) ? locTx(l.dni) === p.dni : p.ruc && locTx(l.ruc) ? locTx(l.ruc) === p.ruc : p.nombre && norm(l.nombre) === norm(p.nombre); });
    if (/^\d{8}$/.test(p.dni) && /^10\d{9}$/.test(p.ruc) && p.ruc.slice(2, 10) !== p.dni) av.push('El RUC no corresponde al DNI');
    if (otro) av.unshift(otro); if (rep) av.unshift('Repetido: ya está en la fila ' + rep); if (p.act && !rep) av.unshift('Ya está en la solicitud: se actualiza');
    var fin = p.act ? LOC_PER.concat(LOC_COM, 'monto').reduce(function (o, c) { o[c] = p[c] || p.act[c]; return o; }, {}) : p;
    p.falta = locFalta(fin); p.av = av; p.n = f.n; p.on = I.si[f.n] || (!otro && !rep && !I.no[f.n]); out.push(p);
  });
  return out;
}
function locImpPintar() {
  var I = S.locImp, el = I && document.querySelector('.loc[data-loc="' + CSS.escape(I.id) + '"] [data-lz-im]'); if (!el) return;
  var h = I.hojas[I.s], P = locPersonas(I), y = window.scrollY, x1 = P.length && h.filas.find(function (f) { return f.n === P[0].n; });
  el.innerHTML = '<div class="loc-i" tabindex="-1"><b>' + esc(I.archivo) + '</b>' + (I.hojas.length > 1 ? ' · <label for="liHoja" style="display:inline">Hoja</label> <select id="liHoja" style="width:auto">' + I.hojas.map(function (q, i) { return '<option value="' + i + '"' + (i === I.s ? ' selected' : '') + '>' + esc(q.nom) + '</option>'; }).join('') + '</select>' : ' · hoja «' + esc(h.nom) + '»') +
    ' <span class="hint">Encabezados en la fila ' + h.fila + ' · ' + P.length + (P.length === 1 ? ' persona' : ' personas') + '</span>' +
    '<h4>1. Columnas encontradas</h4><div class="tw"><table class="pnl"><thead><tr><th class="l">Campo del formato</th><th class="l">Columna de tu Excel</th><th class="l">Primer dato</th></tr></thead><tbody>' +
    LOC_VER.map(function (c) {
      var v = h.m[c] == null ? -1 : h.m[c], o = c === 'item_siga' || c === 'item_desc' || c === 'organo', dato = v >= 0 && x1 ? locTx(x1.v[v]) : '';
      return '<tr><td class="l">' + LOC_NOM[c] + '</td><td class="l"><select data-lz-mp="' + c + '" aria-label="Columna para ' + LOC_NOM[c] + '"><option value="-1">' + (v < 0 ? 'No la encontré: elige una columna' : 'No importar') + '</option>' + h.h.map(function (t, i) { return h.filas.some(function (f) { return locTx(f.v[i]); }) || t ? '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + esc((t || 'Columna ' + XLSX.utils.encode_col(i) + ' sin título').slice(0, 90)) + '</option>' : ''; }).join('') + '</select></td><td class="l">' +
        (v >= 0 ? esc(dato.slice(0, 90)) : '<span class="' + (o ? 'hint' : 'av') + '">' + (c === 'monto' && h.m.pago >= 0 && h.m.armadas >= 0 ? 'Se calcula: armadas × pago' : c === 'pago' && h.m.monto >= 0 ? 'Se calcula: cuantía ÷ armadas' : o ? 'Opcional' : 'Se completa después o con los datos comunes') + '</span>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' +
    '<h4>2. Personas por importar</h4>' + (P.length ? '<div class="tw loc-pe"><table class="pnl"><thead><tr><th><input type="checkbox" id="liTod" aria-label="Marcar a todos"' + (P.every(function (p) { return p.on; }) ? ' checked' : '') + '></th><th>Fila</th><th class="l">Nombre</th><th class="l">Revisión</th><th>Cuantía (S/)</th><th class="l">DNI</th><th class="l">RUC</th><th class="l">Objeto</th><th>Armadas</th><th>Plazo</th></tr></thead><tbody>' +
      P.map(function (p) { return '<tr><td><input type="checkbox" data-lz-pe="' + p.n + '"' + (p.on ? ' checked' : '') + ' aria-label="Importar a ' + esc(p.nombre || 'la fila ' + p.n) + '"></td><td>' + p.n + '</td><td class="l">' + esc(p.nombre) + '</td><td class="l">' + (p.av.length ? '<span class="av">' + esc(p.av.join('. ')) + '.</span> ' : '') + (p.falta.length ? 'Falta: ' + esc(p.falta.join(', ')) : 'Completo') + '</td><td class="num">' + (p.monto ? fmtS(p.monto) : '') + '</td><td class="l num">' + esc(p.dni) + '</td><td class="l num">' + esc(p.ruc) + '</td><td class="l">' + esc(p.objeto.slice(0, 110)) + '</td><td>' + esc(p.armadas) + '</td><td>' + esc(p.plazo) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="empty">No encontré personas en esta hoja. Elige la columna del nombre o cambia de hoja.</p>') +
    '<p id="liRes" aria-live="polite" style="margin:12px 0 0;font-size:13px"></p><div class="acts"><button class="btn" type="button" id="liOk">Importar</button><button class="btn sec" type="button" id="liNo">Cancelar</button></div></div>';
  var res = function () {
    var E = P.filter(function (p) { return p.on; }), act = E.map(function (p) { return p.act; }), t = r2(locDe(I.id).reduce(function (s, l) { return s + (act.indexOf(l) < 0 && !locVacia(l) ? Number(l.monto) || 0 : 0); }, 0) + E.reduce(function (s, p) { return s + (Number(p.monto || (p.act && p.act.monto)) || 0); }, 0)), s = locSaldo(I.id);
    $('liRes').innerHTML = '<b>' + E.length + '</b> por importar · el recurso quedaría en <b class="num">S/ ' + fmtS(t) + '</b> de un saldo por certificar de <b class="num">S/ ' + fmtS(s) + '</b>' + (t > s ? ' <span class="dn">Supera el saldo en S/ ' + fmtS(t - s) + '. Puedes importar, pero no enviar hasta corregirlo.</span>' : '');
    $('liOk').disabled = !E.length; $('liOk').textContent = 'Importar ' + E.length + (E.length === 1 ? ' locador' : ' locadores');
  };
  var marca = function (p, v) { p.on = v; if (v) { I.si[p.n] = 1; delete I.no[p.n]; } else { I.no[p.n] = 1; delete I.si[p.n]; } };
  res(); window.scrollTo(0, y);
  if ($('liHoja')) $('liHoja').onchange = function () { I.s = +this.value; I.si = {}; I.no = {}; locImpPintar(); $('liHoja').focus(); };
  el.querySelectorAll('[data-lz-mp]').forEach(function (s) { s.onchange = function () { h.m[s.dataset.lzMp] = +s.value; locImpPintar(); el.querySelector('[data-lz-mp="' + s.dataset.lzMp + '"]').focus(); }; });
  el.querySelectorAll('[data-lz-pe]').forEach(function (c, i) { c.onchange = function () { marca(P[i], c.checked); $('liTod').checked = P.every(function (p) { return p.on; }); res(); }; });
  if ($('liTod')) $('liTod').onchange = function () { var v = this.checked; P.forEach(function (p) { marca(p, v); }); el.querySelectorAll('[data-lz-pe]').forEach(function (c) { c.checked = v; }); res(); };
  $('liNo').onclick = function () { S.locImp = null; locPintar('.loc[data-loc="' + CSS.escape(I.id) + '"] [data-lz-ad]'); };
  $('liOk').onclick = function () {
    var E = P.filter(function (p) { return p.on; }), nv = [], ac = 0, vac = locDe(I.id).filter(locVacia);
    if (S.certL.length - vac.length + E.filter(function (p) { return !p.act; }).length > 500) { $('liRes').innerHTML = '<span class="dn">La solicitud admite hasta 500 líneas. Desmarca personas o haz otra solicitud.</span>'; return; }
    E.forEach(function (p) {
      var l = p.act; if (l) ac++; else { l = nuevaLinea(); l.id_rec = I.id; nv.push(l); }
      l.pago = ''; LOC_PER.concat(LOC_COM, 'monto').forEach(function (c) { if (p[c]) l[c] = p[c]; }); if (!p.pago) { l.pago = ''; l.pago = locPago(l); }
    });
    locInsertar(I.id, nv); S.certL = S.certL.filter(function (l) { return vac.indexOf(l) < 0 || E.some(function (p) { return p.act === l; }); });
    var inc = locDe(I.id).filter(function (l) { return locFalta(l).length; }).length;
    locMsg(I.id, nv.length + (nv.length === 1 ? ' locador agregado' : ' locadores agregados') + (ac ? ' y ' + ac + (ac === 1 ? ' actualizado' : ' actualizados') : '') + ' desde ' + I.archivo + '.' + (inc ? ' ' + inc + (inc === 1 ? ' tiene' : ' tienen') + ' datos por completar.' : ' Revisa los datos antes de enviar.'), inc ? '' : 'ok');
    S.locImp = null; locPintar('.loc[data-loc="' + CSS.escape(I.id) + '"] [data-lz-ad]');
  };
}
