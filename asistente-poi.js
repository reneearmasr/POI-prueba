/* Respuestas de solo lectura. No hay IA, red externa ni operaciones de escritura. */
function pintarAsistentePoi() {
  const host = $('tAsistente');
  if (!puedeVerAsistentePoi()) { host.replaceChildren(); return; }
  const centro = S.cc;
  const periodo = S.per;
  const token = S.token;
  const rol = S.sesion?.rol;
  const vigente = () => host.contains(estado) && token === S.token && centro === S.cc &&
    String(periodo) === String(S.per) && rol === S.sesion?.rol && puedeVerAsistentePoi();
  const accionSegunEstado = (codigo, abierto, ficha) => {
    if (codigo === 'VALIDADO') return 'Consulta la ficha validada.';
    if (!abierto) return 'Corte de solo consulta.';
    if (['ADMIN','UNIDAD'].includes(rol) && ficha.puede_editar === true && ['SIN_REGISTRO','BORRADOR'].includes(codigo)) return 'Completa y remite la ficha.';
    if (['ADMIN','UNIDAD'].includes(rol) && ficha.puede_editar === true && ['OBSERVADO','EN_CORRECCION'].includes(codigo)) return 'Subsanar y reenviar a UPO.';
    if (['SEC_UPO','ADMIN'].includes(rol) && ficha.puede_revisar === true && ['REMITIDO','SUBSANADO'].includes(codigo)) return 'Revisa la ficha remitida.';
    if (['REMITIDO','SUBSANADO'].includes(codigo)) return 'En espera de revisión de UPO.';
    if (['OBSERVADO','EN_CORRECCION'].includes(codigo)) return 'En espera de subsanación de la unidad.';
    return 'Pendiente de registro de la unidad.';
  };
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
  sel.onchange = () => { lista.replaceChildren(); estado.textContent = 'Consulta el mes seleccionado.'; };
  btn.onclick = async () => {
    const mes = Number(sel.value);
    btn.disabled = true; sel.disabled = true; lista.replaceChildren();
    estado.textContent = 'Consultando…';
    try {
      const j = await api('sm1Datos',{mes});
      if (!vigente()) return;
      if (!j.ok || !Array.isArray(j.fichas)) { estado.textContent = 'No se pudieron consultar las fichas del periodo.'; return; }
      const porAo = new Map(j.fichas.map(f=>[f.aoi,f]));
      let fichas = j.fichas;
      if (j.gestionado) {
        if (!Array.isArray(j.baseCorte?.aos)) {
          estado.textContent = 'No se pudo verificar el universo del corte congelado.';
          return;
        }
        const universo = new Set(j.baseCorte.aos.map(a=>String(a.aoi || a.id_ao || '').trim()).filter(Boolean));
        fichas = [...universo].map(aoi=>porAo.get(aoi) || {aoi});
      }
      const n = fichas.filter(f=>f.estado==='VALIDADO').length;
      const abierto = j.abierto === true && (!j.gestionado || j.habilitadoUnidad === true);
      estado.textContent = meses[mes-1] + ' ' + periodo + ' · ' + centro + ' · Seguimiento físico: ' +
        n + ' de ' + fichas.length + ' fichas validadas. ' + (abierto ? 'Corte abierto.' : 'Corte en solo consulta.');
      if (!fichas.length) { estado.textContent += ' No hay actividades esperadas para el ámbito.'; return; }
      fichas.forEach(f=>{
        if (typeof f.aoi !== 'string' || !f.aoi.trim()) return;
        const li = document.createElement('li');
        const visible = document.createElement('strong');
        const codigo = f.estado || 'SIN_REGISTRO';
        visible.textContent = f.aoi + ' · ' + (codigo === 'SIN_REGISTRO' ? 'Sin registro' : Object.hasOwn(estados, codigo) ? estados[codigo] : 'Estado no reconocido');
        const siguiente = document.createElement('span');
        siguiente.textContent = ' · ' + (codigo !== 'SIN_REGISTRO' && !Object.hasOwn(estados,codigo) ? 'Consulta la ficha para verificar su estado.' : accionSegunEstado(codigo, abierto, f));
        const abrir = document.createElement('button');
        abrir.type = 'button'; abrir.className = 'btn sec sm';
        abrir.textContent = 'Abrir ficha';
        abrir.setAttribute('aria-label', 'Abrir ficha ' + f.aoi);
        abrir.onclick = () => {
          if (!vigente() || sel.value !== String(mes) || !lista.contains(abrir)) return;
          Object.assign(SM1,{mes:mes-1,ficha:f.aoi,busca:'',estado:'',datos:null,error:'',hist:null,cargando:false,seq:SM1.seq+1});
          irTab('sgm');
        };
        li.append(visible,siguiente,' ',abrir);
        lista.append(li);
      });
    } catch {
      if (vigente()) estado.textContent = 'No hay conexión con el seguimiento físico.';
    } finally { btn.disabled = false; sel.disabled = false; }
  };
}
