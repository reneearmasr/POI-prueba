/* Respuestas de solo lectura. No hay IA, red externa ni operaciones de escritura. */
function pintarAsistentePoi() {
  const host = $('tAsistente');
  if (!puedeVerAsistentePoi()) { host.replaceChildren(); return; }
  const centro = S.cc;
  const periodo = S.per;
  const token = S.token;
  const mesActual = window.SM1?.mes;
  const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre'];
  host.innerHTML = '<section class="panel"><h2>Asistente POI</h2>' +
    '<p>Consulta los estados del seguimiento físico de un centro autorizado. No registra ni valida fichas.</p>' +
    '<p><strong>Ámbito:</strong> ' + (centro ? esc(centro) : 'Sin centro seleccionado') +
    ' · <strong>Periodo:</strong> ' + esc(periodo || 'No disponible') + '</p>' +
    '<label for="asistenteMes">Mes de seguimiento</label> <select class="inp" id="asistenteMes">' +
    meses.map((m,i)=>'<option value="' + (i+1) + '"' + (mesActual === i ? ' selected' : '') + '>' + m + '</option>').join('') +
    '</select> <button class="btn" type="button" id="asistenteConsulta">Consultar estado de las fichas</button>' +
    '<p id="asistenteEstado" role="status" aria-live="polite"></p><ul id="asistenteFichas"></ul></section>';
  const btn = $('asistenteConsulta'), estado = $('asistenteEstado'), lista = $('asistenteFichas'), sel = $('asistenteMes');
  if (!centro || !S.data.sm1_disponible) {
    btn.disabled = true;
    estado.textContent = centro ? 'El seguimiento físico aún no está habilitado.' : 'Selecciona un centro de costo para consultar sus fichas.';
    return;
  }
  const estados = {BORRADOR:'Borrador',REMITIDO:'Por revisar',OBSERVADO:'Por subsanar',
    EN_CORRECCION:'En corrección',SUBSANADO:'Subsanado y reenviado',VALIDADO:'Validado'};
  btn.onclick = async () => {
    const mes = Number(sel.value);
    btn.disabled = true; sel.disabled = true; lista.replaceChildren();
    estado.textContent = 'Consultando…';
    try {
      const j = await api('sm1Datos',{mes});
      if (!estado.isConnected || token !== S.token || centro !== S.cc || periodo !== S.per || !puedeVerAsistentePoi()) return;
      if (!j.ok || !Array.isArray(j.fichas)) { estado.textContent = 'No se pudieron consultar las fichas del periodo.'; return; }
      const n = j.fichas.filter(f=>f.estado==='VALIDADO').length;
      estado.textContent = meses[mes-1] + ' ' + periodo + ' · ' + centro + ' · Seguimiento físico: ' +
        n + ' de ' + j.fichas.length + ' fichas validadas. ' + (j.abierto ? 'Corte abierto.' : 'Corte en solo consulta.');
      j.fichas.forEach(f=>{
        const li = document.createElement('li');
        li.textContent = f.aoi + ' · ' + (estados[f.estado] || 'Sin registro');
        lista.append(li);
      });
    } catch {
      if (estado.isConnected) estado.textContent = 'No hay conexión con el seguimiento físico.';
    } finally { btn.disabled = false; sel.disabled = false; }
  };
}
