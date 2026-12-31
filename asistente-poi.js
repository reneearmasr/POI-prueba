/* Búsqueda conversacional con reglas locales y lectura de la API existente. */
const POIChat = (() => {
  const normal = x => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const grupos = [
    [/\b(observad\w*|subsanar)\b/, ['OBSERVADO','EN_CORRECCION']],
    [/\b(por revisar|enviad\w*|remitid\w*|subsanad\w*)\b/, ['REMITIDO','SUBSANADO']],
    [/\b(validad\w*|aprobadas?)\b/, ['VALIDADO']],
    [/\b(pendient\w*|sin registro|faltan)\b/, ['SIN_REGISTRO','BORRADOR','OBSERVADO','EN_CORRECCION','REMITIDO','SUBSANADO']]
  ];
  const ruido = new Set('que debo deben como cual cuanto cuantos cuantas es esta estan de del el la los las un una mi mis me en por para a y al con sin buscar busca dame muestra encontrar ver quiero necesito ten tengo hay actividad actividades operativa operativas ficha fichas fisica fisico seguimiento estado estados mes ano meta metas vigente reprogramada reprogramado programada programado avance avances ejecucion ejecutado reportadas reportada reportado validado validada validadas validados pendiente pendientes enero febrero marzo abril mayo junio julio agosto setiembre septiembre octubre noviembre diciembre lugar donde se registra registro'.split(' '));
  function interpretar(pregunta, meses){
    const q=normal(pregunta);
    const mes=meses.findIndex(m=>new RegExp('\\b'+normal(m)+'\\b').test(q.replace(/\bseptiembre\b/g,'setiembre')))+1;
    const anio=q.match(/\b20\d{2}\b/)?.[0];
    const codigo=q.match(/\baoi[0-9]+\b/)?.[0];
    const grupo=grupos.find(([re])=>re.test(q));
    const detalle=/\b(meta\w*|avance\w*|ejecucion|ejecutad\w*)\b/.test(q);
    const orientacion=/\b(donde|como|en que modulo)\b/.test(q);
    const tema=/\breprogram\w*|\bsm2\b/.test(q)?'sm2':/\b(nota\w*|certificaci\w*|solicitud\w*)\b/.test(q)?'nmp':/\b(sm1|sm4|seguimiento|ejecucion fisica)\b/.test(q)?'sgm':'';
    const texto=grupo?q.replace(grupo[0],' '):q;
    const palabras=(texto.match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!ruido.has(w)&&w!==anio);
    return {mes,anio,codigo,estados:detalle?null:grupo?.[1],detalle,guia:orientacion?tema:'',tema,palabras};
  }
  const perfilesSm2=['UNIDAD','SEC_UPO','ASIS_UPO','JEFE_UPO','JEFE_OPP','ADMIN'];
  function folio(pregunta){
    const q=normal(pregunta);
    const completo=q.match(/\bsm2[-\s]+(20\d{2})[-\s]+([1-9]\d{0,17})\b/);
    if(completo) return {anio:completo[1],id:completo[2]};
    if(/\bsm2[-\s]+20\d{2}[-\s]/.test(q)) return null;
    const corto=q.match(/\b(?:folio\s*(?:n[°º.]\s*|#\s*)?|sm2\s+)([1-9]\d{0,17})\b/)||q.trim().match(/^([1-9]\d{0,17})$/);
    return corto?{anio:q.match(/\bde\s+(20\d{2})\b/)?.[1],id:corto[1]}:null;
  }
  function sugerencias(rol){
    if(['UNIDAD','AREA'].includes(rol)) return [['¿Qué fichas debo subsanar?','Fichas por subsanar'],['Fichas pendientes','Fichas pendientes'],['¿Dónde veo mis solicitudes?','Mis solicitudes']];
    if(rol==='SEC_UPO') return [['Fichas por revisar','Fichas por revisar'],['Fichas observadas','Fichas observadas'],['¿Dónde veo mis solicitudes?','Abrir Bandeja']];
    if(['SEC_UP','ASIS_UP','JEFE_UP'].includes(rol)) return [['¿Dónde veo la ejecución financiera?','Ejecución financiera'],['¿Dónde veo mis solicitudes?','Abrir Bandeja'],['Fichas validadas','Fichas físicas validadas']];
    return [['Fichas validadas','Fichas validadas'],['Fichas pendientes','Fichas pendientes por centro'],['¿Dónde veo mis solicitudes?','Abrir Bandeja']];
  }
  return {normal,interpretar,folio,sugerencias,perfilesSm2};
})();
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
  host.innerHTML = '<section class="panel"><h2>Buscar fichas y folios</h2>' +
    '<p>Consulta el seguimiento físico o busca un folio SM2 dentro de tu ámbito. El asistente no modifica registros.</p>' +
    '<p><strong>Ámbito:</strong> ' + (centro ? esc(centro) : 'Sin centro seleccionado') +
    ' · <strong>Periodo:</strong> ' + esc(periodo || 'No disponible') + '</p>' +
    '<form id="asistenteForm" class="poi-chat-form">' +
    '<label for="asistentePregunta"><strong>¿Qué quieres encontrar?</strong></label>' +
    '<input class="inp" id="asistentePregunta" maxlength="180" placeholder="Ej.: ¿Qué fichas están observadas en enero?" autocomplete="off">' +
    '<div class="poi-chat-ejemplos" aria-label="Preguntas sugeridas">' +
    POIChat.sugerencias(rol).map(([q,t])=>'<button type="button" class="btn sec sm" data-pregunta="'+esc(q)+'">'+esc(t)+'</button>').join('') +
    (POIChat.perfilesSm2.includes(rol)?'<button type="button" class="btn sec sm" id="asistenteBuscarFolio">Buscar folio SM2</button>':'')+'</div>' +
    '<div class="poi-chat-controles"><label for="asistenteMes">Mes de seguimiento</label> <select class="inp" id="asistenteMes">' +
    meses.map((m,i)=>'<option value="' + (i+1) + '"' + (mesActual === i ? ' selected' : '') + '>' + m + '</option>').join('') +
    '</select> <button class="btn" type="submit" id="asistenteConsulta">Consultar</button></div></form>' +
    '<p id="asistenteEstado" role="status" aria-live="polite"></p><div><button type="button" class="btn sec sm" id="asistentePptx" hidden>Descargar PowerPoint</button> <span id="asistentePptxEstado" role="status"></span></div><ul id="asistenteFichas"></ul></section>';
  window.GuiaPOI?.montar(host);
  if(typeof POIResumenIA!=='undefined') POIResumenIA.montar({host,mesActual:Number.isInteger(mesActual)?mesActual+1:1,
    vigente,token,habilitada:window.POI_CONFIG?.resumenIaPiloto===true && rol==='ADMIN'});
  const btn = $('asistenteConsulta'), estado = $('asistenteEstado'), lista = $('asistenteFichas'), sel = $('asistenteMes');
  const admiteFolio=POIChat.perfilesSm2.includes(rol)&&String(periodo)==='2027';
  if (!centro || (!S.data?.sm1_disponible && !admiteFolio)) {
    btn.disabled = true;
    estado.textContent = centro ? 'El seguimiento físico aún no está habilitado.' : 'Selecciona un centro de costo para consultar sus fichas.';
  }
  const estados = {BORRADOR:'Borrador',REMITIDO:'Por revisar',OBSERVADO:'Por subsanar',
    EN_CORRECCION:'En corrección',SUBSANADO:'Subsanado y reenviado',VALIDADO:'Validado'};
  const pregunta = $('asistentePregunta'), form = $('asistenteForm');
  const pptx=$('asistentePptx'), pptxEstado=$('asistentePptxEstado');
  let exportable=null;
  const limpiarPptx=()=>{exportable=null;pptx.hidden=true;pptx.disabled=false;pptxEstado.textContent='';};
  pptx.onclick=async()=>{
    const dato=exportable;
    const valido=()=>dato && dato===exportable && vigente() && sel.value===String(dato.numeroMes);
    if(!valido()||pptx.disabled) return;
    pptx.disabled=true;pptxEstado.textContent='Preparando el PowerPoint…';
    try {
      if(await POIPptx.descargar(dato,valido) && valido()) pptxEstado.textContent='Archivo generado.';
    } catch {
      if(valido()) pptxEstado.textContent='No se pudo generar el PowerPoint. Intenta nuevamente.';
    } finally {if(valido()) pptx.disabled=false;}
  };
  pregunta.addEventListener('input',limpiarPptx);

  host.querySelectorAll('[data-pregunta]').forEach(b=>b.onclick=()=>{
    pregunta.value=b.dataset.pregunta;
    form.requestSubmit();
  });
  const atajoFolio=$('asistenteBuscarFolio');
  if(atajoFolio) atajoFolio.onclick=()=>{
    limpiarPptx(); pregunta.value='Folio '; pregunta.focus();
    estado.textContent='Escribe el número. Ejemplos: «folio 11» o «SM2-2027-11».';
    lista.replaceChildren();
  };
  const elemento=(tag,t)=>{const el=document.createElement(tag);el.textContent=t;return el;};
  const fechaLima=x=>{
    const raw=String(x||'');
    if(/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.split('-').reverse().join('/');
    const d=new Date(raw);
    return Number.isNaN(d.valueOf())?'Fecha no disponible':d.toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'});
  };
  async function buscarFolio(consulta){
    if(!admiteFolio||!centro||(consulta.anio&&consulta.anio!==String(periodo))){
      estado.textContent='La búsqueda de folios SM2 requiere un centro autorizado y el ejercicio 2027. No puedo consultar ese folio desde el ámbito actual.';
      return;
    }
    btn.disabled=true; sel.disabled=true; estado.textContent='Consultando folio SM2…';
    try{
      const j=await api('sm2Prueba',{op:'loteVer',folio:consulta.id});
      if(!vigente()) return;
      const f=j?.solicitud;
      if(!j?.ok||!f||String(f.folio)!==consulta.id||String(f.periodo)!==String(periodo)||String(f.cc)!==String(centro)){
        estado.textContent='No encontré ese folio SM2 en el ámbito consultado.';
        return;
      }
      const nombres={EN_REVISION:'En revisión UPO',OBSERVADA:'Observada',CONFORME:'Conformidad técnica'};
      const eventos={ENVIADA:'Envío a UPO',OBSERVADA:'Observación',REENVIADA:'Reenvío',CONFORME:'Conformidad técnica',APLICADO:'Aplicación'};
      const hist=(Array.isArray(j.historial)?j.historial:[]).slice().sort((a,b)=>Number(a.version||0)-Number(b.version||0));
      const ultima=hist.at(-1), observacion=hist.slice().reverse().find(h=>h.evento==='OBSERVADA'&&h.comentario);
      const orden='SM2-'+periodo+'-'+consulta.id;
      estado.textContent=orden+' · '+centro+' · '+(j.aplicacion?'Aplicada al PA2 de prueba':nombres[f.estado]||'Estado no disponible');
      const li=elemento('li','');
      li.append(elemento('strong',f.aoi||'AOI no disponible'),
        elemento('div','Registró: '+(f.solicitante||'No disponible')+' · '+fechaLima(f.creado)));
      if(ultima) li.append(elemento('div','Última actuación: '+(eventos[ultima.evento]||'Movimiento')+
        ' · '+(ultima.actor||'Usuario no disponible')+' · '+fechaLima(ultima.fecha)));
      if(observacion) li.append(elemento('div',(f.estado==='OBSERVADA'?'Motivo de observación: ':'Última observación del historial: ')+observacion.comentario));
      if(hist.length){
        const detalle=elemento('details',''), items=elemento('ol','');
        detalle.append(elemento('summary','Ver historial del folio'),items);
        hist.forEach(h=>items.append(elemento('li',(eventos[h.evento]||'Movimiento')+' · '+(h.actor||'Usuario no disponible')+
          ' · '+fechaLima(h.fecha)+(h.comentario?' · '+h.comentario:''))));
        li.append(detalle);
      }
      const b=elemento('button',rol==='UNIDAD'?'Abrir Mis solicitudes':'Abrir Bandeja');
      b.type='button'; b.className='btn sec sm';
      b.onclick=()=>{if(vigente()){irTab('nmp'); document.querySelector('[data-bandeja-grupo="sSm2"]')?.click();}};
      li.append(b);lista.append(li);
    }catch{if(vigente()) estado.textContent='No pude consultar el folio. Intenta nuevamente.';}
    finally{btn.disabled=false;sel.disabled=false;}
  }
  sel.onchange = () => { limpiarPptx(); lista.replaceChildren(); estado.textContent = 'Consulta el mes seleccionado.'; };
  form.onsubmit = e => { e.preventDefault(); consultar(); };
  btn.onclick = e => { e.preventDefault(); consultar(); };
  async function consultar() {
    if (!vigente() || sel.disabled) return;
    limpiarPptx();
    const original=pregunta.value;
    const exportar=/\b(power\s*point|pptx?|presentaci[oó]n)\b/i.test(original);
    const texto=exportar?original.replace(/\b(?:genera\w*|crea\w*|descarga\w*|exporta\w*|power\s*point|pptx?|presentaci[oó]n|diapositivas?|reporte|resumen|poi)\b/gi,' '):original;
    const consulta=POIChat.interpretar(texto,meses);
    lista.replaceChildren();
    const folio=POIChat.folio(texto);
    if(folio) return buscarFolio(folio);
    const q=POIChat.normal(texto);
    if (/\b(donde|en que modulo)\b/.test(q)&&/\bfinancier/.test(q)) consulta.guia='seg';
    if (consulta.guia) {
      const guias={
        sm2:['Ve a Reprogramación física (SM2). Allí puedes consultar la programación vigente y el historial de folios.','sm2'],
        nmp:['En Mis solicitudes (Unidad) o Bandeja (sectorista o jefatura), elige notas de modificación presupuestal, certificaciones o reprogramaciones.','nmp'],
        seg:['En Ejecución financiera puedes consultar los montos del corte y su fuente.','seg'],
        sgm:['En Seguimiento físico, selecciona el mes y abre la ficha desde el nombre de la actividad. Allí encontrarás SM1 y SM4.','sgm']
      };
      const [frase,tab]=guias[consulta.guia];
      estado.textContent=frase;
      if (tab) {
        const li=document.createElement('li'), b=document.createElement('button');
        b.type='button'; b.className='btn sec sm'; b.textContent='Ir al módulo';
        b.onclick=()=>{if(vigente()) irTab(tab);};
        li.append(b); lista.append(li);
      }
      return;
    }
    if(/\b(folio|sm2)\b/.test(q)&&!consulta.detalle){
      estado.textContent='Indica el folio SM2, por ejemplo «SM2-2027-11». Para otras solicitudes, usa la Bandeja.';
      return;
    }
    if (/\b(financier[oa]s?|devengad\w*|pim|pia|siaf|presupuest\w*)\b/.test(POIChat.normal(pregunta.value)) || (consulta.tema==='sm2' && !consulta.detalle) || consulta.tema==='nmp') {
      estado.textContent='Esta versión consulta datos de seguimiento físico. Pregunta «¿Dónde veo mis solicitudes?» o «¿Dónde consulto reprogramaciones?» para ubicar esos módulos.';
      return;
    }
    if (!centro || !S.data?.sm1_disponible) {
      estado.textContent=centro?'El seguimiento físico aún no está habilitado.':'Selecciona un centro de costo autorizado para buscar datos de las fichas.';
      return;
    }
    if (consulta.anio && consulta.anio!==String(periodo)) {
      estado.textContent='Selecciona el ejercicio '+consulta.anio+' en el selector del portal para consultarlo.';
      return;
    }
    if (consulta.mes) sel.value=String(consulta.mes);
    const mes = Number(sel.value);
    btn.disabled = true; sel.disabled = true; lista.replaceChildren();
    estado.textContent = 'Consultando…';
    try {
      const j = await api('sm1Datos',{mes});
      if (!vigente() || pregunta.value!==original || sel.value!==String(mes)) return;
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
      const base=j.gestionado?j.baseCorte:S.data;
      const nombres=new Map((base?.aoi||[]).map(a=>[String(a.codigo||a.aoi||a.id_ao||''),a.nombre||a.denominacion||a.descripcion||'']));
      for(const a of base?.aos||[]){
        const id=String(a.aoi||a.id_ao||'');
        if(id&&!nombres.get(id)) nombres.set(id,a.nombre_aoi||a.nombre_ao||a.nombre||a.denominacion||a.descripcion||'');
      }
      const filtradas=fichas.filter(f=>{
        const codigo=f.estado||'SIN_REGISTRO';
        if(consulta.estados&&!consulta.estados.includes(codigo)) return false;
        if(consulta.codigo) return POIChat.normal(f.aoi)===consulta.codigo;
        const referencia=POIChat.normal(f.aoi+' '+(nombres.get(f.aoi)||''));
        return consulta.palabras.every(w=>referencia.includes(w));
      });
      if(!filtradas.length) { estado.textContent+=' No encontré actividades para esa consulta. Prueba con el código AOI, parte del nombre u otro mes.'; return; }
      if(pregunta.value.trim()) estado.textContent+=' '+filtradas.length+' '+(filtradas.length===1?'resultado.':'resultados.');
      let arboles=new Map();
      if(typeof POIFisico!=='undefined'){
        try { arboles=new Map(POIFisico.arboles(base,periodo).map(a=>[a.id,a])); }
        catch { /* La ficha conserva los datos originales si la meta no está disponible. */ }
      }
      const filas=[];
      filtradas.forEach(f=>{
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
        const a=arboles.get(f.aoi);
        const nombre=a?.nombre||nombres.get(f.aoi);
        if(nombre){
          const titulo=document.createElement('div'); titulo.className='poi-chat-nombre'; titulo.textContent=nombre;
          li.prepend(titulo);
        }
        let metricas=null;
        if(a) {
          try {
            metricas={val:POIFisico.ejecutar(a,f.validado?.[mes]||{}).ejecutado,
              rep:POIFisico.ejecutar(a,f.reportado?.[mes]||{}).ejecutado,meta:a.valores[mes-1],um:a.um};
          } catch { /* La exportación no inventa valores si no se pueden calcular. */ }
        }
        filas.push({aoi:f.aoi,nombre,estado:visible.textContent.split(' · ')[1],metricas});
        if(consulta.detalle){
          const resumen=document.createElement('div');
          if(metricas){
            const {meta,rep,val,um}=metricas;
            const fmt=v=>Number.isFinite(v)?v.toLocaleString('es-PE'):'No disponible';
            resumen.textContent='Meta: '+fmt(meta)+(um?' '+um:'')+' · Reportado: '+(rep==null?'Sin registro':fmt(rep))+
              ' · Validado: '+(val==null?'Sin dato validado':fmt(val))+' · Fuente: '+(j.gestionado?'Corte mensual y SM1':'Programación y SM1');
          }else resumen.textContent='No se pudo verificar la meta o el avance en este ámbito. Abre la ficha para consultar el detalle.';
          li.append(resumen);
        }
        lista.append(li);
      });
      if(filas.length){
        exportable={filas,centro,periodo,numeroMes:mes,mes:meses[mes-1],total:fichas.length,validadas:n,
          corte:abierto?'Corte abierto':'Corte en solo consulta',fuente:j.gestionado?'Corte mensual y SM1':'Programación y SM1'};
        pptx.hidden=false;
        if(exportar) pptxEstado.textContent='Resultados listos. Selecciona Descargar PowerPoint.';
      }
    } catch {
      if (vigente()) estado.textContent = 'No hay conexión con el seguimiento físico.';
    } finally { btn.disabled = false; sel.disabled = false; }
  };
}
