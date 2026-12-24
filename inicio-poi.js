/* Portada de solo consulta. No agrega peticiones ni modifica el seguimiento. */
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
  var esPanel = S.sesion.rol === 'OPP' && !S.cc;
  var filasPanel = Array.isArray(d.panel) ? d.panel : [];
  var unidades = new Set(filasPanel.map(function (r) { return r.cc; }).filter(Boolean));
  var detalleAmbito = esPanel ? 'Panel general' : S.cc || 'Centro de costo de la sesión';
  if (esPanel && unidades.size) detalleAmbito += ' · ' + unidades.size + (unidades.size === 1 ? ' centro de costo' : ' centros de costo');
  var estados = ['Validadas', 'Por revisar', 'Por subsanar', 'Pendientes de registro', 'Borradores'];
  var pasos = [
    ['01','20–25 de cada mes','SM2','Reprogramación física',
      'La unidad orgánica propone ajustes y Planeamiento revisa, observa o valida la solicitud.',
      'Programación física actualizada','La solicitud no modifica por sí sola la programación vigente.',
      'Ver modificaciones (Anexo 02)','nmp'],
    ['02','1–10 del mes siguiente','SM1 · SM3 · SM4','Seguimiento mensual',
      'Presupuesto entrega la base financiera al cierre. La unidad orgánica reporta y Planeamiento revisa, valida y consolida.',
      'Seguimiento mensual consolidado','Avances, desviaciones y resultados del mes.',
      'Abrir seguimiento','sgm'],
    ['03','Corte semestral y anual','CEPLAN · PTE','Consolidación y publicación',
      'Planeamiento consolida el reporte del periodo y el titular de Planeamiento lo revisa y aprueba.',
      'Reporte de seguimiento publicado','Referencia: semestral 31 de julio; anual 31 de marzo del año siguiente.',
      'Abrir reportes','rep']
  ];
  root.innerHTML = '<section class="poi-inicio-panel" aria-labelledby="inicio-titulo">' +
    '<div class="poi-inicio-cab"><div><h2 id="inicio-titulo">Tu seguimiento del mes</h2>' +
    '<p>Copia de prueba · Datos de prueba</p></div><span class="poi-inicio-chip">Sin plazo SM1/SM4 configurado en esta copia</span></div>' +
    '<div class="poi-inicio-contexto"><div><label for="inicio-periodo">Periodo de seguimiento</label>' +
    '<select class="inp" id="inicio-periodo">' + INICIO_MESES.map(function (m, i) {
      return '<option value="' + i + '"' + (i === S.inicioMes ? ' selected' : '') + '>' + m + ' ' + anio + '</option>';
    }).join('') + '</select><small>Selección de la portada; no cambia el corte oficial.</small></div>' +
    '<div><span>Fecha de referencia SM2</span><strong>' + hoy.day + '/' + hoy.month + '/' + hoy.year +
    '</strong><small>Ventana de referencia: días 20–25 (hora de Lima).</small></div>' +
    '<div><span>Ámbito autorizado</span><strong>' + esc(detalleAmbito) + '</strong></div></div>' +
    '<div class="poi-inicio-accion"><div><span>Siguiente acción</span><strong>Consulta el módulo de seguimiento.</strong></div>' +
    '<button type="button" data-inicio-ir="sgm">Abrir seguimiento <span aria-hidden="true">→</span></button></div>' +
    '<div class="poi-inicio-kpis"><div class="poi-inicio-kpi principal"><span id="inicio-cobertura">Cobertura · ' + INICIO_MESES[S.inicioMes] +
    '</span><strong>—</strong><small>Universo de fichas no disponible</small></div>' +
    estados.map(function (e) { return '<div class="poi-inicio-kpi"><span>' + e +
      '</span><strong>—</strong><small>Sin datos disponibles</small></div>'; }).join('') + '</div>' +
    '<p class="poi-inicio-nota">Cobertura = fichas validadas / fichas esperadas del periodo, incluidas las de meta cero. ' +
    'Los indicadores todavía no están conectados al seguimiento mensual de este repositorio.</p></section>' +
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
  $('inicio-periodo').onchange = function () {
    S.inicioMes = Number(this.value);
    $('inicio-cobertura').textContent = 'Cobertura · ' + INICIO_MESES[S.inicioMes];
  };
  root.querySelectorAll('[data-inicio-ir]').forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.inicioIr === 'nmp') document.querySelector('[data-s="sNmp"]').click();
      irTab(b.dataset.inicioIr);
      var nav = document.querySelector('nav [data-t="' + b.dataset.inicioIr + '"]');
      if (nav) nav.focus();
    };
  });
}
