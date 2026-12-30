/* Portada de solo consulta, con indicadores de programación y bandeja de la API existente. */
function inicioNumero(v) {
  if ((typeof v !== 'number' && typeof v !== 'string') || String(v).trim() === '') return null;
  var n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function inicioSuma(filas, extraer) {
  if (!Array.isArray(filas) || !filas.length) return null;
  var valores = filas.map(function (r) { return inicioNumero(extraer(r)); });
  return valores.some(function (v) { return v === null; }) ? null : valores.reduce(function (a, b) { return a + b; }, 0);
}
function inicioIndicadores(d, rol, cc, anio, mes) {
  var opp = ['OPP','ADMIN'].includes(rol), global = opp && !cc;
  var panel = Array.isArray(d.panel) ? d.panel : null;
  var filas = panel && panel.filter(function (r) { return global || r.cc === cc; });
  var aos = Array.isArray(d.aos) ? d.aos : null;
  var fichas = Array.isArray(d.aoi) ? d.aoi : null;
  var metas = global ? inicioSuma(filas, function (r) { return r.cargadas; }) : aos && aos.length;
  var actividades = global ? inicioSuma(filas, function (r) { return r.aois_carg; }) :
    fichas && new Set(fichas.map(function (f) { return f.codigo; }).filter(Boolean)).size;
  var completas = global ? inicioSuma(filas, function (r) { return r.completas; }) :
    aos && Array.isArray(d.partidas) ? aos.filter(function (a) { return estadoAo(a).ok; }).length : null;
  var mensual = null;
  if (global) {
    mensual = inicioSuma(d.prog_mensual, function (r) { return (r.m || [])[mes]; });
  } else if (aos && Array.isArray(d.recursos)) {
    var ids = new Set(aos.map(function (r) { return r.id_ao; }));
    mensual = inicioSuma(d.recursos.filter(function (r) {
      return ids.has(r.id_ao) && !r.eliminar && !r.demanda;
    }), function (r) { return (((r.y || {})[anio]) || [])[mes]; });
  }
  function pendientes(lista, prueba) {
    return Array.isArray(lista) ? lista.filter(function (r) {
      return (global || !opp || r.cc === cc) && prueba(r);
    }).length : null;
  }
  var nmp = opp ? pendientes(d.bandeja, function () { return true; }) :
    pendientes(d.nmp, function (r) { return /^EN REVISI/i.test(r.estado || ''); });
  var cert = pendientes(opp ? d.cert_bandeja : d.cert, function (r) { return r.estado === 'ENVIADO'; });
  return [
    ['Programación financiera · ' + INICIO_MESES[mes], mensual, 'PA3 del mes · no es ejecución', true],
    ['Actividades operativas cargadas', actividades, 'Fichas AOI · periodo consultado'],
    ['Metas funcionales cargadas', metas, 'Secuencias funcionales · periodo consultado'],
    ['Metas con programación completa', completas, 'Control de programación · no son fichas validadas'],
    [opp ? 'NMP por revisar' : 'NMP en revisión', nmp, 'Bandeja de modificaciones · estado actual'],
    [opp ? 'Certificaciones por atender' : 'Certificaciones enviadas', cert, 'Bandeja de certificaciones · estado actual']
  ];
}
function pintarIndicadoresInicio() {
  var cards = inicioIndicadores(S.data, S.sesion.rol, ['OPP','ADMIN'].includes(S.sesion.rol) ? S.cc : S.sesion.cc, S.inicioAnio, S.inicioMes);
  $('inicio-indicadores').innerHTML = cards.map(function (c) {
    var disponible = c[1] !== null;
    return '<div class="poi-inicio-kpi' + (c[3] ? ' principal' : '') + '"><span>' + esc(c[0]) +
      '</span><strong>' + (disponible ? (c[3] ? 'S/ ' + fmtS(c[1]) : fmt(c[1])) : '—') +
      '</strong><small>' + esc(disponible ? c[2] : 'Sin datos para este ámbito') + '</small></div>';
  }).join('');
}

var INICIO_MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre'];

function pintarInicioPoi() {
  var root = $('tInicio'), d = S.data, anio = Number(YS[0]);
  var lima = new Intl.DateTimeFormat('es-PE', {timeZone:'America/Lima',
    day:'2-digit', month:'2-digit', year:'numeric'});
  var hoy = lima.formatToParts(new Date()).reduce(function (o, p) {
    o[p.type] = p.value;
    return o;
  }, {});
  if (S.inicioAnio !== anio || S.inicioMes == null) {
    S.inicioAnio = anio;
    S.inicioMes = Number(hoy.year) === anio ? Number(hoy.month) - 1 : 0;
  }
  var esPanel = ['OPP','ADMIN'].includes(S.sesion.rol) && !S.cc;
  var filasPanel = Array.isArray(d.panel) ? d.panel : [];
  var unidades = new Set(filasPanel.map(function (r) { return r.cc; }).filter(Boolean));
  var detalleAmbito = esPanel ? 'Panel general' : S.cc || S.sesion.cc || 'Centro de costo de la sesión';
  if (esPanel && unidades.size) detalleAmbito += ' · ' + unidades.size + (unidades.size === 1 ? ' centro de costo' : ' centros de costo');
  var hayCorte = typeof POICorte !== 'undefined' && !!d.roles_v2;
  var pasos = [
    ['01','20–25 de cada mes','SM2','Reprogramación física',
      'La unidad orgánica propone ajustes y Planeamiento revisa, observa o valida la solicitud.',
      'Programación física actualizada','La solicitud no modifica por sí sola la programación vigente.',
      'Abrir reprogramación','sm2'],
    ['02','1–10 del mes siguiente','SM1 · SM3 · SM4','Seguimiento mensual',
      'Presupuesto entrega la base financiera al cierre. La unidad orgánica reporta y Planeamiento revisa, valida y consolida.',
      'Seguimiento mensual consolidado','Avances, desviaciones y resultados del mes.',
      hayCorte ? 'Consultar corte mensual' : 'Abrir seguimiento',hayCorte ? 'corte' : 'sgm'],
    ['03','Corte semestral y anual','CEPLAN · PTE','Consolidación y publicación',
      'Planeamiento consolida el reporte del periodo y el titular de Planeamiento lo revisa y aprueba.',
      'Reporte de seguimiento publicado','Referencia: semestral 31 de julio; anual 31 de marzo del año siguiente.',
      'Abrir reportes','rep']
  ];
  root.innerHTML = '<section class="poi-inicio-panel" aria-labelledby="inicio-titulo">' +
    '<div class="poi-inicio-cab"><div><h2 id="inicio-titulo">Tu seguimiento del mes</h2>' +
    '<p>Copia de prueba · Datos de prueba</p></div><span class="poi-inicio-chip">Copia de prueba</span></div>' +
    '<div class="poi-inicio-contexto"><div><label for="inicio-periodo">Periodo de seguimiento</label>' +
    '<select class="inp" id="inicio-periodo">' + INICIO_MESES.map(function (m, i) {
      return '<option value="' + i + '"' + (i === S.inicioMes ? ' selected' : '') + '>' + m + ' ' + anio + '</option>';
    }).join('') + '</select><small>Consulta la programación y el estado del corte de este mes.</small></div>' +
    '<div><span>Fecha de referencia SM2</span><strong>' + hoy.day + '/' + hoy.month + '/' + hoy.year +
    '</strong><small>Ventana de referencia: días 20–25 (hora de Lima).</small></div>' +
    '<div><span>Ámbito autorizado</span><strong>' + esc(detalleAmbito) + '</strong></div></div>' +
    '<div class="poi-inicio-accion"><div><span>Siguiente acción</span><strong>Consulta el corte para saber qué paso corresponde.</strong></div>' +
    '<button type="button" data-inicio-ir="' + (hayCorte ? 'corte' : 'prog') + '">' + (hayCorte ? 'Consultar corte mensual' : 'Abrir programación') + ' <span aria-hidden="true">→</span></button></div>' +
    '<div class="poi-inicio-datos"><h3>Indicadores disponibles</h3>' +
    '<p>El mes cambia el monto PA3. Las demás tarjetas resumen el ámbito seleccionado.</p></div>' +
    '<div class="poi-inicio-kpis" id="inicio-indicadores" aria-live="polite"></div>' +
    '<p class="poi-inicio-nota">Las tarjetas de programación no miden la cobertura del seguimiento. Consulta las fichas validadas en el corte mensual.</p></section>' +
    '<section class="poi-inicio-panel poi-inicio-flujo" aria-labelledby="inicio-flujo"><div class="poi-inicio-cab">' +
    '<div><h2 id="inicio-flujo">Flujo de seguimiento del POI</h2>' +
    '<p>De la actualización de metas a la publicación del reporte institucional.</p></div><span class="poi-inicio-chip gris">Calendario de referencia</span></div>' +
    '<ol class="poi-inicio-pasos">' + pasos.map(function (p) {
      return '<li><div class="poi-inicio-paso-cab"><b>' + p[0] + '</b><div><strong>' + p[1] +
        '</strong><small>' + p[2] + '</small></div></div><h3>' + p[3] + '</h3><p>' + p[4] +
        '</p><div class="poi-inicio-resultado"><span>Resultado esperado</span><strong>' + p[5] + '</strong><p>' + p[6] +
        '</p></div><button type="button" data-inicio-ir="' + p[8] + '">' + p[7] +
        '<span aria-hidden="true">→</span></button></li>';
    }).join('') + '</ol></section>';
  if (hayCorte) {
    var tarjetaCorte=document.createElement('section');
    tarjetaCorte.className='poi-inicio-panel'; tarjetaCorte.id='inicio-corte-mensual';
    tarjetaCorte.tabIndex=-1; tarjetaCorte.setAttribute('aria-label','Corte mensual');
    root.insertBefore(tarjetaCorte,root.querySelector('.poi-inicio-flujo'));
    POICorte.pintar(tarjetaCorte);
  }
  pintarIndicadoresInicio();
  $('inicio-periodo').onchange = function () {
    S.inicioMes = Number(this.value);
    pintarIndicadoresInicio();
    if (typeof POICorte !== 'undefined') POICorte.pintar($('inicio-corte-mensual'));
  };
  root.querySelectorAll('[data-inicio-ir]').forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.inicioIr === 'corte') { irCortePoi(); return; }
      irTab(b.dataset.inicioIr);
      var nav = document.querySelector('nav [data-t="' + b.dataset.inicioIr + '"]');
      if (nav) nav.focus();
    };
  });
}
