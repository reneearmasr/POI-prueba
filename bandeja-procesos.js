/* Vista por proceso: reutiliza fichas y servicios existentes; no confunde SM3 con solicitudes. */
'use strict';
var POIBandeja=(()=>{
  const grupos=[
    ['sNmp','Solicitudes de notas de modificación presupuestal'],
    ['sCert','Solicitudes de certificación'],
    ['sSm2','Solicitudes de reprogramación física'],
    ['sSm1','Ejecución física reportada'],
    ['sSm3','Ejecución financiera']
  ];
  const obs=['OBSERVADO','EN_CORRECCION'], enviados=['REMITIDO','SUBSANADO'];
  const jefe=r=>String(r||'').startsWith('JEFE_');
  let activo='sNmp', mes=null, ultimoPerfil='', vuelta=0;
  const nmp=()=>$('bandejaNotasAmbito'), cert=()=>$('certBox');
  function perfil(){return S.sesion?.rol||'';}
  function unidad(){return ['UNIDAD','AREA'].includes(perfil());}
  function texto(id,nombre){
    return (unidad()&&['sNmp','sCert','sSm2'].includes(id)?'Mis '+nombre.charAt(0).toLowerCase()+nombre.slice(1):nombre);
  }
  function subtitulo(id){
    if(id==='sSm1')return unidad()?'Enviados y observados':jefe(perfil())?'Solo consulta':'Por revisar';
    if(id==='sSm3')return unidad()?'Estado del SM3 del mes':jefe(perfil())?'Solo consulta':'SM3 por revisar';
    return '';
  }
  function sincronizar(){
    if(!S.sesion)return;
    if(ultimoPerfil!==perfil()){ultimoPerfil=perfil();activo='sNmp';mes=null;}
    document.querySelector('nav button[data-t="nmp"]').textContent=unidad()?'Mis Solicitudes':'Bandeja';
    if(!$('tNmp').classList.contains('hidden'))pintar();
  }
  function pintar(){
    if(!S.data||!S.sesion)return;
    const t=++vuelta, rol=perfil(), org=unidad(), ambito=String(S.cc||''), d=S.data, periodo=S.per, token=S.token;
    const vigente=()=>t===vuelta && S.data===d && S.cc===ambito && S.per===periodo && S.token===token && !$('tNmp').classList.contains('hidden');
    $('bandejaTitulo').textContent=org?'Mis Solicitudes':'Bandeja';
    $('bandejaAmbito').textContent=(ambito||'Vista institucional')+' · '+periodo+(jefe(rol)?' · Solo consulta':'');
    grupos.forEach(([id])=>$(id).classList.toggle('hidden',id!==activo));
    const nav=$('bandejaGrupos');
    if(!nav.children.length||nav.dataset.perfil!==rol){
      nav.dataset.perfil=rol;
      nav.innerHTML=grupos.map(([id,n],i)=>'<button type="button" data-bandeja-grupo="'+id+'" aria-controls="'+id+'"><span class="bandeja-num">'+(i+1)+'</span><span>'+esc(texto(id,n))+(subtitulo(id)?'<small>'+esc(subtitulo(id))+'</small>':'')+'</span></button>').join('');
      nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{activo=b.dataset.bandejaGrupo;pintar();});
    }
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bandejaGrupo===activo)));
    $('nmpPropias').classList.toggle('hidden',!org && !ambito);
    $('nmpPropiasTitulo').textContent=org?'Mis solicitudes de notas de modificación presupuestal':'Historial de notas del centro';
    $('nmpPropiasAyuda').classList.toggle('hidden',!org);
    nmp().classList.toggle('hidden',org||esAdminPoi());
    if(activo==='sNmp' && (org||esAdminPoi()))consultarBorradoresNmp();
    if(activo==='sNmp'||activo==='sCert'){
      if(!org&&!esAdminPoi())presupuesto(activo==='sNmp'?nmp():cert(),activo,vigente);
      return;
    }
    if(activo==='sSm2'){
      const habilitado=disponiblesLotesSm2(ambito,YS[0]);
      $('bandejaSm2Aviso').classList.toggle('hidden',habilitado);
      $('bandejaSm2Aviso').textContent=!ambito?'Selecciona un centro autorizado para consultar las solicitudes.':'SM2 no está disponible para este perfil o periodo.';
      cargarBandejaSm2Prueba();return;
    }
    if(mes===null)mes=Number.isInteger(S.inicioMes)?S.inicioMes+1:1;
    const raiz=$(activo==='sSm1'?'bandejaFisico':'bandejaFinanciero'), fisico=activo==='sSm1';
    raiz.innerHTML='<h2>'+esc(texto(activo,grupos.find(x=>x[0]===activo)[1]))+'</h2><div class="bandeja-filtros"><label>Mes del reporte<select class="inp" data-bandeja-mes>'+POIFisico.meses.map((x,i)=>'<option value="'+(i+1)+'" '+(i+1===mes?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><button class="btn sec sm" type="button" data-bandeja-refrescar>Actualizar</button></div><div data-bandeja-lista aria-live="polite"></div>';
    raiz.querySelector('select').onchange=e=>{mes=Number(e.target.value);pintar();$(activo).querySelector('[data-bandeja-mes]')?.focus();};
    raiz.querySelector('[data-bandeja-refrescar]').onclick=()=>pintar();
    const lista=raiz.querySelector('[data-bandeja-lista]');
    if(fisico)fis(lista,vigente,ambito,rol,mes);else fin(lista,vigente,ambito,rol,mes);
  }
  function vacio(el,s){el.innerHTML='<p class="empty">'+esc(s)+'</p>';}
  async function presupuesto(host,id,vigente){
    host.classList.remove('hidden');
    if(!S.cc){vacio(host,'Selecciona un centro autorizado.');return;}
    const n=id==='sNmp';
    if(n)host.innerHTML='<h2>Notas de modificación presupuestal por revisar</h2><div data-resultado-proceso></div>';
    const target=n?host.querySelector('[data-resultado-proceso]'):host;
    vacio(target,'Consultando solicitudes del centro…');
    try{
      const j=await api('bandejaProcesos',{op:'presupuesto'});
      if(!vigente())return;
      if(!j?.ok){vacio(target,'La bandeja de este proceso requiere el servicio de revisión por centro.');return;}
      if(!n){
        S.data.bandejaCertAmbito=j.cert||[];
        target.innerHTML='<section class="panel" data-bandeja-presupuesto><h2>Solicitudes de certificación</h2><div class="lst">'+(j.cert?.length?j.cert.map(c=>certItemHtml(c,j.puedeAtender===true && c.estado==='ENVIADO')).join(''):'<p class="empty">No hay solicitudes en este grupo.</p>')+'</div></section>';
        enlazarCertLista(target);return;
      }
      if(!j.nmp?.length){vacio(target,'No hay notas por revisar en este centro.');return;}
      target.innerHTML='<ul class="bandeja-lista">'+j.nmp.map(x=>'<li><div><strong>'+esc(x.numero)+'</strong><p>'+esc(x.fecha)+' · '+esc(x.estado)+' · S/ '+fmt(x.credito)+'</p>'+(x.avisos||[]).map(a=>'<p class="hint">'+esc(a)+'</p>').join('')+'</div><div class="acts"><button class="btn sec sm" type="button" data-xls="'+esc(x.numero)+'">Anexos</button>'+(j.puedeAtender===true?['OBSERVADO','APROBADO'].map(e=>'<button type="button" class="btn '+(e==='OBSERVADO'?'sec ':'')+'sm" data-nota="'+esc(x.numero)+'" data-estado="'+e+'">'+(e==='OBSERVADO'?'Observar':'Aprobar')+'</button>').join(''):'')+'</div></li>').join('')+'</ul><p data-bandeja-msg role="status"></p>';
      enlazarXls(target);
      target.querySelectorAll('[data-nota]').forEach(b=>b.onclick=async()=>{
        const estado=b.dataset.estado, numero=b.dataset.nota;
        const observacion=estado==='OBSERVADO'?prompt('Motivo de observación para '+numero,''):'';
        if(observacion===null || (estado==='APROBADO'&&!confirm('¿Aprobar '+numero+'? Se actualizarán los saldos y la programación aplicable.')))return;
        const msg=target.querySelector('[data-bandeja-msg]');b.disabled=true;
        try{
          const r=await api('bandejaProcesos',{op:'resolverNMP',numero,estado,observacion});
          if(!vigente())return;
          if(r?.ok)cargar();else msg.textContent=r?.error||'No se confirmó el cambio.';
        }catch{if(vigente())msg.textContent='No se confirmó el cambio. Actualiza antes de reintentar.';}
        finally{b.disabled=false;}
      });
    }catch{if(vigente())vacio(target,'No se pudo consultar la bandeja.');}
  }
  function filtrosFisicos(rol){return ['UNIDAD','AREA'].includes(rol)?[...enviados,...obs]:enviados;}
  async function fis(el,vigente,cc,rol,m){
    if(!cc){vacio(el,'Selecciona un centro de costo autorizado para ver las fichas.');return;}
    if(!S.data.sm1_disponible){vacio(el,'El servicio de fichas SM1/SM4 no está habilitado.');return;}
    vacio(el,'Consultando fichas SM1/SM4…');
    try{
      const j=await api('sm1Datos',{mes:m});
      if(!vigente())return;
      if(!j?.ok){vacio(el,j?.error||'No se pudieron consultar las fichas.');return;}
      const fs=filtrosFisicos(rol), filas=(j.fichas||[]).filter(x=>fs.includes(x.estado));
      if(!filas.length){vacio(el,'No hay fichas '+(unidad()?'enviadas ni observadas':'por revisar')+' para este mes.');return;}
      const base=new Map(POIFisico.arboles(j.gestionado?(j.baseCorte||{}):S.data,String(YS[0]),j.metas_contribucion===true).map(x=>[x.id,x.nombre]));
      el.innerHTML='<ul class="bandeja-lista">'+filas.map(x=>'<li><div><strong>'+esc(base.get(x.aoi)||x.aoi)+'</strong><p>'+esc(x.aoi)+' · '+esc(unidad()?(obs.includes(x.estado)?'Observado':'Enviado'):POIFisico.estados[x.estado])+'</p>'+(x.observacion?'<p>'+esc(x.observacion)+'</p>':'')+'</div><button class="btn sec sm" type="button" data-bandeja-ficha="'+esc(x.aoi)+'">'+(obs.includes(x.estado)&&unidad()?'Abrir para subsanar':'Abrir ficha')+'</button></li>').join('')+'</ul>';
      el.querySelectorAll('[data-bandeja-ficha]').forEach(b=>b.onclick=()=>{
        if(!vigente())return;
        SM1.mes=m-1;SM1.ficha=b.dataset.bandejaFicha;SM1.datos=null;SM1.error='';SM1.hist=null;irTab('sgm');
      });
    }catch{if(vigente())vacio(el,'No se pudieron consultar las fichas.');}
  }
  async function fin(el,vigente,cc,rol,m){
    const nota='El SM3 se alimenta del SIAF. Las unidades no envían ejecución financiera desde esta bandeja.';
    const enlace='<button class="btn sec sm" type="button" data-ir-fin>Ver ejecución financiera</button>';
    const mostrar=(html)=>{
      el.innerHTML='<p class="hint">'+esc(nota)+'</p>'+html+'<div class="acts">'+enlace+'<button class="btn sec sm" type="button" data-ir-corte>Ver corte mensual</button></div>';
      el.querySelector('[data-ir-fin]').onclick=()=>irTab('seg');
      el.querySelector('[data-ir-corte]').onclick=()=>{S.inicioMes=m-1;irTab('inicio');};
    };
    if(!cc&&!esAdminPoi()){mostrar('<p>Selecciona un centro autorizado.</p>');return;}
    vacio(el,'Consultando el SM3 del mes…');
    try{
      const j=await api('corteMensual',{op:'estado',mes:m,institucional:!cc});
      if(!vigente())return;
      if(!j?.ok){mostrar('<p>No se pudo consultar el corte mensual.</p>');return;}
      if(!j.activo){mostrar('<p>No hay un corte mensual iniciado para este mes.</p>');return;}
      const u=j.unidades||[];
      mostrar(u.length?'<ul class="bandeja-lista">'+u.map(x=>'<li><div><strong>'+esc(x.cc)+'</strong><p>'+esc(x.sm3?'SM3 confirmado · '+x.sm3.referencia:(rol==='SEC_UP'?'Por revisar · Falta confirmar SM3':'Pendiente de confirmación por Presupuesto'))+'</p></div></li>').join('')+'</ul>':'<p>El corte no tiene unidades en el ámbito seleccionado.</p>');
    }catch{if(vigente())mostrar('<p>No se pudo consultar el corte mensual.</p>');}
  }
  return {sincronizar,pintar,filtrosFisicos};
})();
