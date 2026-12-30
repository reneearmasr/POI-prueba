/* PA2/SM2: cálculo sin mutar los registros recibidos ni emitir operaciones de escritura. */
var POIMat = (function () {
  'use strict';
  var meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Set','Oct','Nov','Dic'];
  function si(v) { return /^(si|sí|true|1|x)$/i.test(String(v).trim()); }
  function texto(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase(); }
  function um(v) { return texto(v).replace(/^\d+[ _-]+/, '').replace(/[_\s]+/g, ' '); }
  function cent(v) { return Math.round((v + Number.EPSILON) * 100); }
  function mesesDe(v) {
    return meses.map(function (_, i) {
      var q = Array.isArray(v) ? v[i] : null;
      if ((typeof q !== 'number' && typeof q !== 'string') || String(q).trim() === '' || !Number.isFinite(Number(q)) || Number(q) < 0) return null;
      return Number(q);
    });
  }
  function completo(v) { return v.every(function (n) { return n !== null; }); }
  function anual(v, acum) {
    if (!completo(v) || acum == null) return null;
    return acum ? v.reduce(function (a,b) {return a + cent(b);},0) / 100 : Math.max.apply(null,v);
  }
  function acum(v) { return v === '' || v == null ? null : si(v); }
  function monto(t) { return /^\d+(?:[.,]\d{1,2})?$/.test(String(t).trim()) && Number.isSafeInteger(cent(Number(String(t).replace(',','.')))) ? Number(String(t).replace(',','.')) : null; }
  function ruta(s) { return String(s || '').trim().replace(/^0+(?=\d)/,''); }
  function nodo(tipo,cod,nom,unidad,acc,v,h,participa) {
    return {id: cod, tipo:tipo, nombre:nom, um:unidad, acum:acum(acc), fuente:mesesDe(v), hijos:h || [], contribuye:participa};
  }
  function arbol(x,aos,tareas,y,y1) {
    var a0=aos[0] || {};
    var raiz=nodo('Actividad',x ? x.codigo : a0.aoi || a0.id_ao,x ? x.nombre : a0.nombre_aoi || a0.nombre_ao || a0.finalidad,
      x ? x.unidad_medida : a0.aoi_um || a0.unidad_medida,x && (x.acum ?? x.pa_acum),x && ((x.y || {})[y] || (String(y)===String(y1) && x.pa_m)),[]);
    raiz.ficha=a0.id_ao; raiz.unidad=(x && (x.uo || x.cc)) || a0.uo || a0.cc;
    aos.forEach(function(a){
      var sf=String(a.sec_func || a.id_ao), seq=nodo('Secuencia',sf,a.nombre_ao || a.finalidad,a.pa_um || a.unidad_medida,a.pa_acum,
        (a.pa_y || {})[y] || (String(y)===String(y1) && a.pa_m),[]);
      seq.key='seq:'+a.id_ao; seq.ao=a.id_ao; seq.representativa=a.pa_repr;
      var ix=new Map();
      (tareas || []).filter(function(t){return t.id_ao===a.id_ao && !t.eliminar;}).sort(function(a,b){return String(a.codigo).localeCompare(String(b.codigo),'es',{numeric:true});}).forEach(function(t){
        var c=String(t.codigo), trozos=c.split('.');
        var n=nodo(trozos.length===1?'Tarea':'Acción',sf+'.'+c,t.nombre,t.um,t.acum,(t.y || {})[y],[],
          Object.prototype.hasOwnProperty.call(t,'contribuye') ? si(t.contribuye) : si(t.repr));
        n.representativa=t.repr; n.key='tar:'+a.id_ao+':'+c; n.ao=a.id_ao; n.codigo=c; n.propio=si(t.propio);
        var padre=ix.get(trozos.slice(0,-1).join('.'));
        if(trozos.length>1 && !padre) n.huerfano=true;
        (padre || seq).hijos.push(n); ix.set(c,n);
      });
      raiz.hijos.push(seq);
    });
    raiz.key='aoi:'+raiz.id; return raiz;
  }
  function sumas(h) { return meses.map(function(_,i){return h.reduce(function(v,n){return v+cent(n.valores[i]);},0)/100;}); }
  function calcular(n, vigente, cambio) {
    var h=n.hijos.map(function(k){return calcular(k,vigente,cambio);});
    var r=Object.assign({},n,{hijos:h,valores:n.fuente.slice(),metodo:'Registro directo',automatico:false,detalle:''});
    var aplicables=n.tipo==='Actividad' ?
      (h.some(function(a){return si(a.representativa);})?h.filter(function(a){return si(a.representativa);}):h)
      :h.filter(function(a){return a.contribuye && !a.huerfano;});
    if(h.length){
      if(n.propio) r.metodo='Registro directo';
      else if(!aplicables.length) r.metodo='Directo · Sin hijos contribuyentes';
      else if(!um(n.um) || aplicables.some(function(k){return um(k.um)!==um(n.um);})) r.metodo='Directo · Revisar UM';
      else if(aplicables.some(function(k){return !completo(k.valores) || k.metodo==='Directo · Metas incompletas';})) r.metodo='Directo · Metas incompletas';
      else {
        var sum=sumas(aplicables);
        if(vigente ? vigente.get(n.key)?.automatico : completo(n.fuente) && sum.every(function(v,i){return cent(v)===cent(n.fuente[i]);})){
          r.valores=sum; r.metodo='Suma · PA2'; r.automatico=true;
        } else if (!completo(n.fuente)) r.metodo='Directo · Metas incompletas';
        else {
          r.metodo='Directo · Diferencia con el PA2';
          r.detalle=meses.filter(function(_,i){return cent(sum[i])!==cent(n.fuente[i]);}).join(', ');
        }
      }
    }
    if(n.huerfano) r.metodo='Directo · Revisar jerarquía';
    if(cambio && cambio.key === n.key && !r.automatico) r.valores=cambio.valores.slice();
    r.anual=anual(r.valores,n.acum);
    return r;
  }
  function lista(n) { return [n].concat(n.hijos.flatMap(lista)); }
  function proponer(raiz,key,v) {
    var base=calcular(raiz); var m=new Map(lista(base).map(function(n){return [n.key,n];}));
    return calcular(raiz,m,{key:key,valores:v});
  }
  // Comparación SM2: reconstruir solo la rama afectada, sin cambiar el PA2 recibido.
  // La base calculada y la simulación usan exactamente las mismas reglas.
  function comparacion(base, key, v, cambios) {
    var avisos=[];
    function recorrer(n) {
      var hijos=n.hijos.map(recorrer), antes=n.valores, despues=antes, afectado=false;
      var cambio=cambios?.get(n.key) || (n.key===key ? v : null);
      var aplicables=n.tipo==='Actividad'
        ? (hijos.some(function(h){return si(h.n.representativa);}) ? hijos.filter(function(h){return si(h.n.representativa);}) : hijos)
        : hijos.filter(function(h){return h.n.contribuye && !h.n.huerfano;});
      var cambianHijos=aplicables.some(function(h){return h.afectado;});
      var sumarTarea=n.tipo==='Tarea' && cambianHijos;
      if(cambio && !sumarTarea){
        despues=cambio;
        afectado=antes.some(function(x,i){return x!==despues[i];});
      } else if(cambianHijos && (!n.propio || sumarTarea)){
        var unidad=um(n.um);
        if(!unidad || aplicables.some(function(h){return um(h.n.um)!==unidad || !completo(h.antes) || !completo(h.despues) || h.bloqueado;})){
          avisos.push('No se recalculó '+n.tipo+' '+n.id+': faltan metas completas o unidades de medida compatibles.');
          return {n:n,hijos:hijos,antes:antes,despues:despues,afectado:true,bloqueado:true};
        }
        var sumAntes=sumas(aplicables.map(function(h){return {valores:h.antes};}));
        var sumDespues=sumas(aplicables.map(function(h){return {valores:h.despues};}));
        if(sumarTarea && (n.propio || cambio)){
          // Una meta directa no oculta la suma de acciones aportantes en los meses modificados.
          // Los otros meses y la programación de origen conservan sus cifras.
          despues=antes.map(function(x,i){
            return aplicables.some(function(h){return h.antes[i]!==h.despues[i];}) ? sumDespues[i] : (cambio ? cambio[i] : x);
          });
          if(cambio && cambio.some(function(x,i){return x!==antes[i] && x!==despues[i];})){
            avisos.push('En '+n.tipo+' '+n.id+' prevalece la suma de las acciones contribuyentes en los meses reprogramados por acción.');
          }
        } else {
          antes=sumAntes;
          despues=sumDespues;
          if(n.valores.some(function(x,i){return x!==antes[i];})){
            avisos.push('La programación comparativa de '+n.tipo+' '+n.id+' se calculó a partir de sus niveles contribuyentes; puede diferir del valor registrado en PA2.');
          }
        }
        afectado=antes.some(function(x,i){return x!==despues[i];});
      }
      return {n:n,hijos:hijos,antes:antes,despues:despues,afectado:afectado};
    }
    return {raiz:recorrer(base),avisos:avisos};
  }
  function metaEditable(n){
    return !n.automatico && n.anual!==null && !n.huerfano && !!um(n.um) &&
      /^(Registro directo|Directo · Sin hijos contribuyentes)$/.test(n.metodo);
  }
  function mesDesde(fecha,anio,bloqueado) {
    var f=/^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha || '');
    var d=f && new Date(fecha+'T00:00:00Z');
    if(bloqueado || !f || !Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==fecha ||
       Number(f[1])!==Number(anio))return -1;
    return +f[2]-1;
  }
  return {meses:meses,arbol:arbol,calcular:calcular,comparacion:comparacion,lista:lista,proponer:proponer,metaEditable:metaEditable,mesDesde:mesDesde,monto:monto,anual:anual,completo:completo,ruta:ruta,um:um};
})();

function pintarPa2Agrupada(box,x,aos) {
  var slot=box.querySelector('details.pa2d .mat-pa2');
  if(slot) pintarMatrizPa2(slot,x,aos,S.anio[aos[0]?.id_ao] || YS[0]);
}
function matHoy() {
  var f=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'});
  var p=Object.fromEntries(f.formatToParts(new Date()).map(function(x){return [x.type,x.value];}));
  return p.year+'-'+p.month+'-'+p.day;
}
function numeroMat(v) { return v===null ? '—' : fmt2(v); }
function puedeAltaLote() {
  return S.data?.pa2_lotes === true && S.sesion?.rol === 'UNIDAD' &&
    S.periodo?.estado === 'ACTIVO' && ['EN REGISTRO','OBSERVADO','ENVIADO','VALIDADO'].includes((S.data.registro?.estado || 'EN REGISTRO'));
}
function pintarMatrizPa2(slot,x,aos,y) {
  var altas = !!(x && S.token && puedeAltaLote());
  var revisar = !!(x && S.token && S.data.pa2_lotes === true && ['UNIDAD','SEC_UPO'].includes(S.sesion?.rol));
  if(!aos.length && !altas && !revisar){slot.textContent='No hay secuencias en el PA2.';return;}
  var ctxAlta = {data:S.data, token:S.token, per:S.per, cc:S.cc, years:YS.slice(), x:x};
  var idAlta = 'mat-alta-' + (x && x.codigo || '');
  var idRev = 'mat-rev-' + (x && x.codigo || '');
  var modelo=POIMat.calcular(POIMat.arbol(x,aos,S.data.tareas,y,YS[0]));
  var mesActual=Number(matHoy().slice(0,4))===Number(y)?Number(matHoy().slice(5,7))-1:0;
  var vinculos=new Map();
  var clave=function(id,c){return id+'|'+String(c || '').split('.').map(POIMat.ruta).join('.');};
  (S.data.vinculos_accion || []).forEach(function(v){
    var k=clave(v.id_ao,v.codigo), info=vinculos.get(k) || {pg:new Set(),pei:new Set()};
    if(v.pg) info.pg.add('Vínculo registrado para esta acción');
    if(v.pei) info.pei.add('Vínculo registrado para esta acción');
    vinculos.set(k,info);
  });
  function filas(n,l,p) {
    var info=vinculos.get(clave(n.ao,n.codigo));
    var tags=n.tipo==='Acción' && info ? (info.pg.size?badgeMat('Plan de Gestión','Intervenciones: '+Array.from(info.pg).join(', '),'pg'):'')+
      (info.pei.size?badgeMat('PEI','Contribuye a un indicador del PEI: '+Array.from(info.pei).join(', '),'pei'):'') : '';
    var acceso=l===0 && modelo.ficha?'<button class="mat-btn" type="button" data-mat-ficha>Ver ficha</button>':'';
    if(window.POIContribucion && n.tipo==='Acción') acceso+=POIContribucion.boton(n);
    if(altas && n.tipo==='Secuencia') acceso+='<button class="mat-btn mat-alta-btn" type="button" data-alta-modo="tarea" data-alta-ao="'+esc(n.ao)+'" aria-controls="'+esc(idAlta)+'">+ Tareas</button>';
    if(altas && n.tipo==='Tarea') acceso+='<button class="mat-btn mat-alta-btn" type="button" data-alta-modo="accion" data-alta-ao="'+esc(n.ao)+'" data-alta-padre="'+esc(n.codigo)+'" aria-controls="'+esc(idAlta)+'">+ Acciones</button>';
    return '<tr data-mat-path="'+p+'" class="mat-n'+Math.min(l,3)+'"><th scope="row"><div class="mat-nivel" style="--nivel:'+Math.min(l,4)+'">'+
      (n.hijos.length?'<button class="mat-abrir" type="button" aria-label="'+esc('Plegar '+n.tipo+' '+n.id)+'" aria-expanded="true" data-mat-toggle="'+p+'">−</button>':'<span class="mat-punto" aria-hidden="true">•</span>')+
      '<div><small>'+esc(n.tipo+' '+n.id)+'</small><b>'+esc(n.nombre || 'Sin denominación')+'</b>'+
      (l===0 && n.unidad?'<small>'+esc(n.unidad)+'</small>':'')+tags+acceso+'</div></div></th>'+
      '<td>'+esc(n.um || '—')+'</td><td title="Contribución a la meta física del nivel superior">'+ (n.contribuye==null?'—':n.contribuye?'SÍ':'NO')+'</td>'+
      n.valores.map(function(v,i){return '<td class="mat-num'+(i===mesActual?' mat-mes':'')+'">'+numeroMat(v)+'</td>';}).join('')+
      '<td class="mat-num" title="'+(n.acum==null?'Acumulación no informada':n.acum?'Suma de los meses':'Mayor valor mensual')+'"><b>'+numeroMat(n.anual)+'</b></td></tr>'+
      n.hijos.map(function(t,i){return filas(t,l+1,p+'/'+i);}).join('');
  }
  slot.innerHTML=(altas ? '<div class="mat-alta-top"><button class="btn sec sm" type="button" data-alta-modo="secuencia" aria-controls="'+esc(idAlta)+'">+ Secuencias</button></div><section id="'+esc(idAlta)+'" class="mat-alta" hidden></section>' : '')+
    '<div class="mat-desborde" role="region" tabindex="0" aria-label="Programación física PA2, solo lectura"><table class="mat-tabla"><thead><tr><th scope="col">Nivel y descripción</th><th scope="col">UM</th><th scope="col">Contribuye</th>'+
    POIMat.meses.map(function(m,i){return '<th scope="col" class="'+(i===mesActual?'mat-mes':'')+'">'+m+'</th>';}).join('')+
    '<th scope="col">Anual</th></tr></thead><tbody>'+filas(modelo,0,'0')+'</tbody></table></div>';
  if(revisar)slot.insertAdjacentHTML('beforeend','<div class="mat-alta-top"><button type="button" class="btn sec sm" data-ver-altas aria-controls="'+esc(idRev)+'">Altas PA2 · '+(S.sesion.rol==='SEC_UPO'?'Revisión UPO':'Mis solicitudes')+'</button></div><section hidden class="mat-alta" id="'+esc(idRev)+'"></section>');
  const ccSm2=String(S.cc || S.sesion?.cc || '');
  if(ambitoFolioSm2(modelo,ccSm2,y)){
    const d=document.createElement('details');
    d.className='sm2-anexo-folio';
    d.innerHTML='<summary>Simulación de la versión reprogramada · SM2</summary><div role="status" class="sm2-carga">Abre para consultar el folio.</div>';
    d.ontoggle=()=>{if(d.open)mostrarFolioAnexoSm2(d.lastElementChild,modelo,ccSm2,y,true);};
    slot.append(d);
  }
  vistaLotesSm2(slot,modelo,ccSm2,y,true);
  var cerrados=new Set();
  slot.onclick=function(e){
    var b=e.target.closest('[data-mat-toggle]');
    if(b){
      var p=b.dataset.matToggle, abierto=cerrados.has(p);
      if(abierto) cerrados.delete(p); else cerrados.add(p);
      b.setAttribute('aria-expanded',String(abierto));
      b.setAttribute('aria-label',b.getAttribute('aria-label').replace(/^\S+/,abierto?'Plegar':'Desplegar'));b.textContent=abierto?'−':'+';
      slot.querySelectorAll('[data-mat-path]').forEach(function(t){t.hidden=Array.from(cerrados).some(function(k){return t.dataset.matPath.startsWith(k+'/');});});
    } else if(revisar && e.target.closest('[data-ver-altas]')){
      mostrarRevisionPa2(document.getElementById(idRev),ctxAlta);
    } else if(altas && e.target.closest('[data-alta-modo]')){
      var altaBtn=e.target.closest('[data-alta-modo]');
      abrirAltaLoteMat(document.getElementById(idAlta),altaBtn,ctxAlta,y);
    } else if(e.target.closest('[data-mat-ficha]')){
      var area=$('aoi-'+modelo.id), pa1=area?.querySelector('details.pa1d');
      if(pa1){var full=area.querySelector('details.pa2d.full'); if(full)pa3Full(full,false); pa1.open=true;}
      var ficha=$('ao-'+modelo.ficha);
      if(ficha){var cuerpo=ficha.querySelector('.ao-b'); if(cuerpo?.classList.contains('hidden')) ficha.querySelector('.ao-h').click();
        ficha.scrollIntoView({block:'start'});}
    }
  };
}

function badgeMat(etiqueta, detalle, clase) {
  return '<span class="mat-etiqueta"><button type="button" class="mat-tag mat-tag-'+clase+
    '" aria-label="'+esc(etiqueta+'. '+detalle)+'">'+etiqueta+'</button>'+
    '<span class="mat-etiqueta-det" aria-hidden="true">'+esc(detalle)+'</span></span>';
}
// Exportación sin persistencia ni remisión. Los valores del usuario se escapan.
function descargarFormatoPoi(serie, id, campos, tabla, anexo) {
  const pares=campos.map(([etiqueta,valor])=>'<dt>'+esc(etiqueta)+'</dt><dd>'+esc(String(valor??'')||'—')+'</dd>').join('');
  const filas=tabla?.map((fila,i)=>'<tr>'+fila.map(c=>i===0?'<th scope="col">'+esc(String(c??'—'))+'</th>':'<td>'+esc(String(c??'—'))+'</td>').join('')+'</tr>').join('');
  const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(serie)+'</title>'+
    '<style>body{font:14px system-ui,sans-serif;color:#123657;margin:24px}h1,dt{color:#004c97}dt{font-weight:700}dd{margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}th,td{border:1px solid #b9cde4;padding:6px;overflow-wrap:anywhere}th{background:#e8f2ff}.sm2-titulo{background:#18375e;color:white;padding:8px;text-align:center;font-weight:bold}.sm2-anexo-tabla td{text-align:center}.sm2-anexo-tabla small,.sm2-anexo-tabla b{display:block}.sm2-n0>.sm2-jerarquia{background:#d2e3f8}.sm2-n1>.sm2-jerarquia,.sm2-n2>.sm2-jerarquia{background:#e8f2ff}.sm2-anexo-tabla .sm2-cambio{background:#ffe196;font-weight:bold}.sm2-total{font-weight:bold}@media print{@page{size:landscape}body{margin:0}thead{display:table-header-group}tr{break-inside:avoid}}</style><body>'+
    '<h1>POI · Formato '+esc(serie)+'</h1><dl>'+pares+'</dl>'+(filas?'<table>'+filas+'</table>':'')+(anexo||'')+'</body></html>';
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download=serie+'-'+String(id).replace(/[^a-z0-9_-]/gi,'-')+'.html';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const casoSm2={aoi:'AOI00171700169',accion:'0089.1.2',cc:'DAAS',anio:'2027',mes:5,folio:'SM2-PRUEBA-2027-06-DAAS-001'};
function ambitoFolioSm2(base,cc,anio){
  return base.id===casoSm2.aoi && cc===casoSm2.cc && String(anio)===casoSm2.anio &&
    !!S.token && ['UNIDAD','SEC_UPO','ADMIN','JEFE_UPO','JEFE_OPP'].includes(S.sesion?.rol);
}
function resolverFolioSm2(base,s){
  const coinciden=POIMat.lista(base).filter(n=>n.tipo==='Acción' && n.id===casoSm2.accion);
  const n=coinciden.length===1?coinciden[0]:null, m=casoSm2.mes;
  const valor=POIMat.monto(s.meta_propuesta);
  if(!n || s.folio!==casoSm2.folio || !POIMat.completo(n.valores) || valor===null ||
    n.valores[m]!==POIMat.monto(s.meta_vigente) || n.anual!==POIMat.monto(s.anual_vigente))return null;
  const v=n.valores.slice();v[m]=valor;
  return POIMat.anual(v,n.acum)===POIMat.monto(s.anual_propuesta)?{n:n,v:v}:null;
}
const sm2TituloAnexo='ANEXO SM2: REPROGRAMACIÓN FÍSICA';
const sm2LeyendaAnexo='Repr.: representatividad registrada en PA2. Acum.: meta acumulable. Las metas superiores se calculan solo con los niveles que contribuyen y tienen unidades compatibles. Programación: meta PA2 de referencia. Reprogramación: propuesta SM2 de prueba, sin aplicación sobre la meta vigente, incluso si UPO dio conformidad. Las celdas resaltadas muestran cambios. «—» indica un dato no disponible.';
function marcaAnexoSm2(v){return v==null||v===''?'—':(/^(si|sí|true|1|x)$/i.test(String(v).trim())?'Sí':'No');}

// La pantalla y el Excel comparten los mismos datos numéricos y reglas del Anexo.
function armarExcelAnexoSm2(Biblioteca,base,cc,anio,opciones,campos){
  const {key,v,mes,desde,cambios,previos}=opciones||{};
  const cmp=POIMat.comparacion(base,key,v,cambios), wb=new Biblioteca.Workbook();
  const ws=wb.addWorksheet('Anexo SM2',{
    pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,
      margins:{left:0.25,right:0.25,top:0.3,bottom:0.3,header:0.15,footer:0.15}}
  });
  wb.creator='Portal POI · ATU';
  wb.calcProperties.fullCalcOnLoad=true;
  const C={azul:'FF18375E',foco:'FF174674',cab:'FFDCEAFA',borde:'FFCADCF0',pasado:'FFEDF1F6',
    blanco:'FFFFFFFF',cambio:'FFFFE196',cambioTexto:'FF3A2907',anterior:'FFCDEEE7',anteriorTexto:'FF084C43',aviso:'FFFFF8E7'};
  const niveles=[C.azul,'FFC9DDF6',C.cab,'FFEFF5FC'];
  const anchos=[52,7,7,18,19,...Array(12).fill(8.3),11];
  anchos.forEach((w,i)=>ws.getColumn(i+1).width=w);
  const lado={style:'thin',color:{argb:C.borde}};
  const borde={top:lado,bottom:lado,left:lado,right:lado};
  function pintar(c,fondo=C.blanco,color=C.azul,{negrita=false,tam=10,izq=false,indent=0,numero=false}={}){
    c.font={name:'Aptos',size:tam,bold:negrita,color:{argb:color}};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:fondo}};
    c.alignment={vertical:'middle',horizontal:izq?'left':'center',wrapText:true,indent};
    c.border=borde;
    if(numero)c.numFmt='General';
  }
  function linea(r,texto,fondo,color,estilo,alto){
    ws.mergeCells(r,1,r,18);
    const c=ws.getCell(r,1);
    c.value=texto;pintar(c,fondo,color,estilo);
    ws.getRow(r).height=alto;
  }
  linea(1,sm2TituloAnexo,C.azul,C.blanco,{negrita:true,tam:14},29);
  linea(2,'Centro de costo: '+(cc||base.unidad||'—')+' · Año: '+anio,C.blanco,C.azul,{negrita:true,izq:true},21);
  let r=3;
  (campos||[]).forEach(([nombre,valor])=>{
    const texto=nombre+': '+String(valor??'—');
    const alto=Math.min(245,Math.max(20,texto.split(/\r?\n/).reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/135)),0)*15+5));
    linea(r++,texto,C.blanco,C.azul,{izq:true},alto);
  });
  const encabezado=r, inicio=r+2;
  ws.pageSetup.printTitlesRow=encabezado+':'+(encabezado+1);
  ws.views=[{state:'frozen',xSplit:1,ySplit:encabezado+1,showGridLines:false}];
  ['Actividad / Secuencias / Tareas / Acciones','Repr.','Acum.','Unidad de medida','Tipo de medida'].forEach((k,i)=>{
    ws.mergeCells(r,i+1,r+1,i+1);
    const c=ws.getCell(r,i+1);c.value=k;pintar(c,C.cab,C.azul,{negrita:true});
  });
  ws.mergeCells(r,6,r,18);
  const meses=ws.getCell(r,6);meses.value='Programación y reprogramación física';
  pintar(meses,C.cab,C.azul,{negrita:true});
  [...POIMat.meses,'Total'].forEach((m,i)=>{
    const c=ws.getCell(r+1,i+6),foco=i===(desde??mes),pasado=desde>=0&&i<desde;
    c.value=m;pintar(c,foco?C.foco:pasado?C.pasado:C.cab,foco?C.blanco:C.azul,{negrita:true});
  });
  ws.getRow(r).height=21;ws.getRow(r+1).height=19;r=inicio;
  function nivel(f,prof){
    const n=f.n, d=Math.min(prof,3), fondo=niveles[d], texto=d?C.azul:C.blanco,
      nombre=n.nombre||'Sin denominación';
    const etiquetas=[n.tipo+' '+n.id+'\n'+nombre,marcaAnexoSm2(n.representativa),marcaAnexoSm2(n.acum),n.um||'—'];
    etiquetas.forEach((k,i)=>{
      ws.mergeCells(r,i+1,r+1,i+1);
      const c=ws.getCell(r,i+1);c.value=k;pintar(c,fondo,texto,{negrita:i===0,izq:i===0,indent:i===0?d:0});
    });
    const alto=Math.min(105,Math.max(20,Math.ceil(nombre.length/(49-d*3))*8+10));
    [f.antes,f.despues].forEach((metas,prop)=>{
      const fila=r+prop, fondoFila=prop?C.blanco:fondo, textoFila=prop?C.azul:texto;
      ws.getRow(fila).height=alto;
      const tipo=ws.getCell(fila,5);tipo.value=prop?'Reprogramación':'Programación';
      pintar(tipo,fondoFila,textoFila,{negrita:true,izq:true});
      metas.forEach((q,i)=>{
        const c=ws.getCell(fila,i+6), marca=estiloCeldaSm2(prop,q,f.antes[i],previos?.get(n.key)?.[i],!!previos);
        const cambio=marca==='sm2-cambio', anterior=marca==='sm2-anterior';
        c.value=q===null?'—':q;
        pintar(c,cambio?C.cambio:anterior?C.anterior:prop && desde>=0 && i<desde?C.pasado:fondoFila,
          cambio?C.cambioTexto:anterior?C.anteriorTexto:textoFila,{negrita:cambio||anterior,numero:q!==null});
      });
      const total=ws.getCell(fila,18), anual=POIMat.anual(metas,n.acum), rango='F'+fila+':Q'+fila;
      total.value=n.acum==null?'—':{formula:'IF(COUNT('+rango+')=12,'+(n.acum?'ROUND(SUM('+rango+'),2)':'MAX('+rango+')')+',"—")',result:anual??'—'};
      pintar(total,fondoFila,textoFila,{negrita:true,numero:true});
    });
    r+=2;
    f.hijos.forEach(h=>nivel(h,prof+1));
  }
  nivel(cmp.raiz,0);
  linea(r++,sm2LeyendaAnexo,C.blanco,C.azul,{izq:true},32);
  cmp.avisos.forEach(a=>linea(r++,a,C.aviso,C.azul,{izq:true},30));
  ws.pageSetup.printArea='A1:R'+(r-1);
  return wb;
}

function descargarExcelAnexoSm2(btn,autoriza,id,base,cc,anio,opciones,campos){
  if(!autoriza() || btn.disabled)return;
  const etiqueta=btn.textContent;
  btn.disabled=true;btn.textContent='Preparando Excel…';
  const fin=e=>{
    if(!btn.isConnected)return;
    btn.disabled=false;btn.textContent=etiqueta;
    if(e && autoriza())window.alert('No se pudo descargar el Anexo SM2. Revisa tu conexión e inténtalo de nuevo.');
  };
  cargarExcelJS(async()=>{
    try{
      if(!autoriza()){fin();return;}
      const buffer=await armarExcelAnexoSm2(window.ExcelJS,base,cc,anio,opciones,campos).xlsx.writeBuffer();
      if(!autoriza()){fin();return;}
      const url=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');
      a.href=url;a.download=(String(id).startsWith('SM2-')?'':'SM2-')+String(id).replace(/[^a-z0-9_-]/gi,'-')+'.xlsx';
      document.body.appendChild(a);a.click();
      setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},1000);
    }catch(e){fin(e);return;}
    fin();
  },fin);
}
function anexoSm2(base,cc,anio,opciones){
  const {key,v,mes,desde,editables,cambios,previos}=opciones || {};
  const cmp=POIMat.comparacion(base,key,v,cambios);
  function filas(r,prof){
    const n=r.n, clase='sm2-n'+Math.min(prof,3);
    function celdas(vector,prop){
      return vector.map((q,i)=>{
        const edit=prop && desde>=0 && i>=desde && editables?.has(n.key);
        const marca=estiloCeldaSm2(prop,q,r.antes[i],previos?.get(n.key)?.[i],!!previos);
        const bloqueado=prop && desde>=0 && i<desde;
        return '<td data-sm2-mes="'+i+'" class="mat-num'+(marca?' '+marca:'')+(bloqueado?' sm2-fijo':'')+'">'+
          (edit?'<input class="inp sm2-mes" data-sm2-key="'+esc(n.key)+'" data-sm2-edit="'+i+'" aria-label="'+esc('Meta propuesta de '+POIMat.meses[i]+' · '+n.tipo+' '+n.id)+'" inputmode="decimal" maxlength="12" value="'+esc(q??'')+'">':numeroMat(q))+'</td>';
      }).join('')+'<td class="mat-num sm2-total">'+numeroMat(POIMat.anual(vector,n.acum))+'</td>';
    }
    return '<tr class="'+clase+'" data-sm2-nivel="'+esc(n.id)+'" data-sm2-tipo="'+esc(n.tipo)+'"><th scope="rowgroup" rowspan="2" class="sm2-jerarquia">'+
      '<small>'+esc(n.tipo+' '+n.id)+'</small><b>'+esc(n.nombre||'Sin denominación')+'</b></th>'+
      '<td rowspan="2">'+marcaAnexoSm2(n.representativa)+'</td><td rowspan="2">'+marcaAnexoSm2(n.acum)+'</td><td rowspan="2">'+esc(n.um||'—')+'</td>'+
      '<th scope="row">Programación</th>'+celdas(r.antes,false)+'</tr>'+
      '<tr class="'+clase+' sm2-propuesta" data-sm2-nivel="'+esc(n.id)+'" data-sm2-tipo="'+esc(n.tipo)+'"><th scope="row">Reprogramación</th>'+celdas(r.despues,true)+'</tr>'+
      r.hijos.map(h=>filas(h,prof+1)).join('');
  }
  return '<div class="sm2-anexo"><div class="sm2-titulo">'+sm2TituloAnexo+'</div>'+
    '<p class="sm2-centro"><strong>Centro de costo:</strong> '+esc(cc||base.unidad||'—')+' · <strong>Año:</strong> '+esc(anio)+'</p>'+
    '<div class="mat-desborde" role="region" tabindex="0" aria-label="Anexo SM2: programación y reprogramación por mes">'+
    '<table class="sm2-anexo-tabla"><thead><tr><th scope="col" rowspan="2">Actividad / Secuencias / Tareas / Acciones</th>'+
    '<th scope="col" rowspan="2" title="Representatividad registrada en PA2">Repr.</th><th scope="col" rowspan="2" title="Meta acumulable">Acum.</th>'+
    '<th scope="col" rowspan="2">Unidad de medida</th><th scope="col" rowspan="2">Tipo de medida</th>'+
    '<th scope="colgroup" colspan="13">Programación y reprogramación física</th></tr><tr>'+
    POIMat.meses.map((m,i)=>'<th scope="col"'+(i===(desde??mes)?' class="sm2-mes-foco"':desde>=0 && i<desde?' class="sm2-mes-pasado" title="Mes anterior: solo consulta"':'')+'>'+m+'</th>').join('')+
    '<th scope="col">Total</th></tr></thead><tbody>'+filas(cmp.raiz,0)+'</tbody></table></div>'+
    '<p class="hint">'+sm2LeyendaAnexo+'</p>'+
    '<ul class="sm2-anexo-avisos"'+(cmp.avisos.length?'':' hidden')+'>'+cmp.avisos.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>'+'</div>';
}
const turnosAnexoSm2=new WeakMap();
async function mostrarFolioAnexoSm2(host,base,cc,anio,soloConforme,sinFolio){
  if(!ambitoFolioSm2(base,cc,anio))return;
  const token=S.token, ambito=S.cc, datos=S.data;
  const turno=(turnosAnexoSm2.get(host)||0)+1;turnosAnexoSm2.set(host,turno);
  const vigente=()=>host.isConnected && S.token===token && S.cc===ambito && S.data===datos && turnosAnexoSm2.get(host)===turno;
  host.textContent='Consultando el folio SM2…';
  try{
    const j=await api('sm2Prueba',{op:'consultar',cc:casoSm2.cc});
    if(!vigente())return;
    const s=j.ok && j.solicitud;
    if(!s){
      if(sinFolio){sinFolio(!!j.ok);return;}
      host.textContent=j.ok?'No hay un folio SM2 remitido para esta actividad.':'No se pudo consultar el servicio SM2 de prueba.';return;
    }
    if(soloConforme && s.estado!=='CONFORME'){host.textContent='La simulación estará disponible aquí cuando UPO registre la conformidad técnica.';return;}
    const datosFolio=resolverFolioSm2(base,s);
    if(!datosFolio){host.textContent='La base vigente no coincide con la versión del folio. Revisa el historial en Bandeja.';return;}
    const opciones={key:datosFolio.n.key,v:datosFolio.v,mes:casoSm2.mes};
    const anexo=anexoSm2(base,cc,anio,opciones);
    host.innerHTML='<p class="sm2-aviso"><strong>'+esc(s.folio)+'</strong> · '+esc(etiquetaSm2Prueba(s))+
      '. Simulación de solo lectura; no modifica la programación vigente.</p>'+anexo+
      '<p><strong>Sustento del folio:</strong> '+esc(s.sustento)+'</p>'+
      '<button class="btn sec sm" type="button" data-sm2-exportar-folio>Descargar Anexo SM2 del folio</button>';
    const btn=host.querySelector('[data-sm2-exportar-folio]');
    btn.onclick=()=>descargarExcelAnexoSm2(btn,vigente,s.folio,base,cc,anio,opciones,[
      ['Folio',s.folio],['Estado',etiquetaSm2Prueba(s)+' · prueba, sin aplicación al POI vigente'],
      ['Sustento',s.sustento]
    ]);
  }catch(e){if(vigente()){if(sinFolio)sinFolio(false);else host.textContent='No se pudo consultar el folio SM2.';}}
}
function etiquetaBandejaSm2(f,propia=false){
  const estado=f.estado || 'EN_REVISION';
  const tono=estado==='CONFORME'?'verde':estado==='OBSERVADA'?'rojo':estado==='EN_REVISION'?'amarillo':'neutro';
  const clase=propia?'chip '+({verde:'ok',rojo:'bad',amarillo:'warn',neutro:'neu'}[tono]):'sm2-estado sm2-estado--'+tono;
  return '<span class="'+clase+'">'+esc(estado==='CONFORME'?'Atendido':etiquetaSm2Prueba(f))+'</span>';
}
function fechaRegistroSm2(valor){
  const d=valor?new Date(valor):null;
  return d && !Number.isNaN(d.getTime())?'<time class="hint" title="Fecha de registro (Lima)" aria-label="Fecha de registro: '+
    esc(fechaSm2Prueba(valor))+'" datetime="'+esc(d.toISOString())+'">'+
    esc(new Intl.DateTimeFormat('es-PE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Lima'}).format(d))+'</time>':'';
}
function fichaPropiaSm2(f,folio,boton){
  // La fecha del folio es la de registro; la fecha simulada se conserva solo en el detalle.
  return '<li class="it"><div class="top"><b>'+esc(folio)+'</b><span data-sm2-fecha-registro>'+fechaRegistroSm2(f.creado)+'</span>'+etiquetaBandejaSm2(f,true)+
    '<span class="sp" aria-hidden="true"></span><span class="num">'+esc(f.celdas)+' '+(Number(f.celdas)===1?'cambio':'cambios')+
    '</span><span class="acc2">'+boton+'</span></div><p class="hint" data-sm2-actividad>'+esc(f.aoi)+'</p>'+
    '<div class="sm2-traza hint" data-sm2-traza>Consultando trazabilidad…</div></li>';
}
function mostrarTrazaSm2(tarjeta,j,fila){
  const salida=tarjeta.querySelector('[data-sm2-traza]');
  const f=j?.solicitud;
  if(!j?.ok || String(f?.folio)!==String(fila.folio)){
    salida.textContent='No se pudo consultar la trazabilidad. Usa Actualizar para reintentar.';
    return;
  }
  if(f.estado!==fila.estado){
    salida.textContent='El estado cambió. Usa Actualizar para ver la trazabilidad vigente.';
    return;
  }
  // El API devuelve el historial del folio autorizado ordenado por versión.
  const h=Array.isArray(j.historial)?j.historial:[], alta=h.find(x=>x.evento==='ENVIADA');
  const revision=h.findLast(x=>x.evento==='OBSERVADA'||x.evento==='CONFORME');
  const observacion=h.findLast(x=>x.evento==='OBSERVADA');
  const fecha=tarjeta.querySelector('[data-sm2-fecha-registro]');
  if(!fecha.firstChild)fecha.innerHTML=fechaRegistroSm2(f.creado)||fechaRegistroSm2(alta?.fecha);
  const etiqueta=revision?.evento==='OBSERVADA'?
    (f.estado==='OBSERVADA'?'Observó':'Última revisión (observó)'):'Revisó';
  const pendientes=f.estado==='EN_REVISION' || !f.estado;
  salida.innerHTML='<p><strong>Registró:</strong> '+esc(alta?.actor||f.solicitante||'No registrado')+
    ' <span aria-hidden="true">·</span> <strong>'+etiqueta+':</strong> '+
    esc(revision?.actor||(revision || !pendientes?'No registrado':'Pendiente de revisión'))+
    (revision && pendientes?' <span aria-hidden="true">·</span> Pendiente de nueva revisión':'')+'</p>'+
    (observacion||f.estado==='OBSERVADA'?'<p><strong>'+
      (f.estado==='OBSERVADA'?'Motivo de observación':'Motivo de la observación anterior')+
      ':</strong> '+esc(observacion?.comentario?.trim()||'No registrado')+'</p>':'');
}
function formularioAplicacionSm2(f,j){
  if(j.aplicacion)return '<p class="hint"><strong>Aplicado al PA2 de prueba:</strong> '+esc(j.aplicacion.referencia)+
    ' · Vigencia: '+esc(j.aplicacion.vigencia)+' · Registrado por '+esc(j.aplicacion.actor)+'.</p>';
  if(S.sesion?.rol!=='ADMIN'||!j.puede_preparar_aplicacion||f.estado!=='CONFORME')return '';
  return '<section class="alt-f" data-sm2-aplica><h4>Aplicar versión al PA2 de prueba</h4>'+
    '<p class="hint">Primero valida las metas por contribución. La aplicación requiere una referencia de aprobación de prueba y no cambia cortes congelados, fichas registradas ni presupuesto.</p>'+
    '<div class="acts"><label>Fecha de vigencia <input class="inp" type="date" min="2027-01-01" max="2027-12-31" required></label>'+
    '<button class="btn sec sm" type="button" data-prevalidar>Prevalidar metas</button></div>'+
    '<p class="msg" role="status"></p><div data-plan></div></section>';
}
function enlazarAplicacionSm2(area,id,cc,anio,vigente){
  const fecha=area.querySelector('input[type=date]'), boton=area.querySelector('[data-prevalidar]');
  const salida=area.querySelector('[data-plan]'), estado=area.querySelector('[role=status]');
  const pedir=(op,p)=>api('sm2AplicacionPrueba',{...p,op,folio:id,cc,periodo:anio});
  let intento=0;
  fecha.oninput=()=>{intento++;salida.replaceChildren();estado.textContent='';boton.disabled=false;};
  boton.onclick=async()=>{
    if(!fecha.reportValidity()||!vigente())return;
    const turno=++intento, vigencia=fecha.value, ver=()=>vigente()&&turno===intento;
    boton.disabled=true;salida.replaceChildren();estado.textContent='Validando las metas del folio…';
    try{
      const r=await pedir('prevalidar',{vigencia});
      if(!ver())return;
      if(!r.ok){estado.textContent=r.error||'La prevalidación no está disponible.';return;}
      if(r.estado==='APLICADO'){estado.textContent='El folio ya está aplicado al PA2 de prueba. Actualiza la bandeja.';return;}
      const diferencias=Array.isArray(r.diferencias)?r.diferencias:[], plan=Array.isArray(r.plan)?r.plan:[];
      const listo=r.estado==='LISTO'&&plan.length>0&&diferencias.length===0;
      estado.textContent=listo?'Prevalidación conforme. Aún no se modificó la programación.':'Aplicación bloqueada. Corrige las diferencias en un nuevo folio; el original se conserva.';
      const mes=m=>POIMat.meses[Number(m)-1]||'';
      salida.innerHTML=(diferencias.length?'<ul>'+diferencias.map(d=>'<li>'+esc([d.codigo,mes(d.mes)].filter(Boolean).join(' · '))+
        ': '+esc(d.mensaje)+(d.tipo==='CONTRIBUCION'?' Propuesta: '+esc(d.propuesto)+'; cálculo: '+esc(d.calculado??'Sin dato')+'.':'')+'</li>').join('')+'</ul>':'')+
        (plan.length?'<div class="mat-desborde"><table class="sm2-folio-tabla"><thead><tr><th scope="col">Nivel</th><th scope="col">Mes</th>'+
          '<th scope="col">Meta vigente</th><th scope="col">Meta calculada</th></tr></thead><tbody>'+plan.map(p=>'<tr><th scope="row">'+esc(p.codigo)+
          (p.derivada?' (derivada)':'')+'</th><td>'+esc(mes(p.mes))+'</td><td>'+esc(p.antes)+'</td><td>'+esc(p.despues)+'</td></tr>').join('')+
          '</tbody></table></div>':'')+(listo?'<form class="acts"><label>Referencia de aprobación de prueba <input class="inp" name="referencia" required maxlength="300" minlength="3"></label>'+
          '<button class="btn" type="submit">Aplicar al PA2 de prueba</button></form>':'');
      const forma=salida.querySelector('form');
      if(forma)forma.onsubmit=async e=>{
        e.preventDefault();
        if(!ver()||!forma.reportValidity())return;
        const referencia=forma.elements.referencia.value.trim();
        if(referencia.length<3){estado.textContent='Registra la referencia de aprobación de prueba.';return;}
        if(!window.confirm('¿Aplicar esta versión a las metas de los meses indicados en POI-prueba?'))return;
        const enviar=forma.querySelector('button');
        enviar.disabled=true;estado.textContent='Aplicando al PA2 de prueba…';
        try{
          const v=await pedir('aplicar',{vigencia,referencia,version:r.version,plan});
          if(!ver())return;
          if(v.ok&&v.estado==='APLICADO'){
            salida.replaceChildren();boton.disabled=true;fecha.disabled=true;
            estado.textContent='Aplicado al PA2 de prueba. Seguimiento físico usará la nueva meta en los meses aplicados.';
            if(typeof cargar==='function')cargar();
          }else{estado.textContent=v.error||'No se confirmó la aplicación. Prevalida de nuevo.';salida.replaceChildren();}
        }catch(err){if(ver()){estado.textContent='No se confirmó la aplicación. Prevalida antes de reintentar.';salida.replaceChildren();}}
      };
    }catch(err){if(ver())estado.textContent='No se pudo prevalidar el folio. Intenta de nuevo.';}
    finally{if(ver())boton.disabled=false;}
  };
}
function consultarLotesSm2(host,base,cc,anio,soloConforme,unico){
  if(!host || !cc || String(anio)!=='2027' || !S.token ||
     !['UNIDAD','SEC_UPO','JEFE_UPO','JEFE_OPP','ADMIN'].includes(S.sesion?.rol))return;
  const token=S.token, datos=S.data, ambito=S.cc, periodo=S.per;
  const turno=(turnosAnexoSm2.get(host)||0)+1;turnosAnexoSm2.set(host,turno);
  const vigente=()=>host.isConnected && S.token===token && S.data===datos && S.cc===ambito && S.per===periodo && turnosAnexoSm2.get(host)===turno;
  const pedir=(op,param)=>api('sm2Prueba',{op,cc,periodo:anio,...param});
  const consulta={...(base?{aoi:base.id}:{}),solo_conforme:!!soloConforme};
  const etiqueta=f=>'SM2-'+anio+'-'+f.folio;
  const propia=!base && !unico && S.sesion?.rol==='UNIDAD';
  const botonDetalle=f=>'<button class="btn sec sm" type="button" data-folio-sm2="'+esc(f.folio)+
    '" aria-expanded="false" aria-label="Ver '+esc(etiqueta(f))+'">Ver detalle</button>';
  const enCurso=new Map();
  function consultarFolio(id){
    const clave=String(id);
    if(!enCurso.has(clave)){
      const consulta=Promise.resolve().then(()=>pedir('loteVer',{folio:id})).finally(()=>enCurso.delete(clave));
      enCurso.set(clave,consulta);
    }
    return enCurso.get(clave);
  }
  let listaTurno=0;
  const pag=(antes,preferido)=>{
    const intento=++listaTurno;
    const listaVigente=()=>vigente() && listaTurno===intento;
    host.textContent='Consultando solicitudes SM2…';
    pedir('loteListar',{...consulta,antes}).then(j=>{
      if(!listaVigente())return;
      if(!j.ok || !Array.isArray(j.solicitudes)){
        if(unico){unico.sinFolios(false);return;}
        host.textContent='El servicio de solicitudes SM2 de varios meses no está habilitado.';return;
      }
      const filas=j.solicitudes.slice(0,20);
      if(unico && !filas.length && !antes){unico.sinFolios(true);return;}
      if(unico){
        // Solo se monta un anexo. Cambiar de folio sustituye sus datos en el mismo lugar.
        host.innerHTML='<div class="acts sm2-folio-selector"><label for="sm2-folio-selector">Folio de reprogramación</label>'+
          '<select class="inp" id="sm2-folio-selector">'+filas.map(f=>'<option value="'+esc(f.folio)+'">'+esc(etiqueta(f)+' · '+etiquetaSm2Prueba(f))+'</option>').join('')+'</select>'+
          (antes?'<button class="btn sec sm" type="button" data-lista-sm2>Ir a los más recientes</button>':'')+
          (j.solicitudes.length>20?'<button class="btn sec sm" type="button" data-pag-sm2>Ver folios anteriores</button>':'')+'</div>'+
          '<section data-detalle-sm2 aria-live="polite"></section>';
        const sel=host.querySelector('select'),slot=host.querySelector('[data-detalle-sm2]');
        if(preferido && filas.some(f=>String(f.folio)===String(preferido)))sel.value=String(preferido);
        sel.onchange=()=>abrir(slot,sel.value);
        if(sel.value)abrir(slot,sel.value);else slot.textContent='No hay más folios.';
      } else {
        host.innerHTML=(antes || j.solicitudes.length>20?'<div class="acts">'+
          (antes?'<button class="btn sec sm" type="button" data-lista-sm2>Ver las más recientes</button>':'')+
          (j.solicitudes.length>20?'<button class="btn sec sm" type="button" data-pag-sm2>Solicitudes anteriores</button>':'')+'</div>':'')+
          (filas.length?'<ul class="sm2-lista-folios'+(propia?' lst sm2-lista-propia':'')+'">'+filas.map(f=>propia?
            fichaPropiaSm2(f,etiqueta(f),botonDetalle(f)):'<li><div><strong>'+esc(etiqueta(f))+
            '</strong><p>'+esc(f.aoi)+' · '+(!base?etiquetaBandejaSm2(f):esc(etiquetaSm2Prueba(f)))+' · '+esc(f.celdas)+' '+(Number(f.celdas)===1?'cambio':'cambios')+
            '</p></div>'+botonDetalle(f)+'</li>').join('')+
            '</ul><section class="sm2-bandeja-detalle" data-detalle-sm2 hidden aria-live="polite"></section>':'<p>No hay solicitudes '+(soloConforme?'con conformidad técnica ':'')+'en este ámbito.</p>');
        if(!base && typeof POIBandeja!=='undefined')POIBandeja.filtrarEstados(host.querySelector('.sm2-lista-folios'),
          filas.map(f=>f.estado==='CONFORME'?'Atendido':etiquetaSm2Prueba(f)));
        if(propia && filas.length){
          const tarjetas=host.querySelectorAll('.sm2-lista-propia > li');
          let pendiente=0;
          const completar=async()=>{
            while(listaVigente() && pendiente<filas.length){
              const i=pendiente++, fila=filas[i];
              const r=await consultarFolio(fila.folio).catch(()=>null);
              if(listaVigente() && tarjetas[i].isConnected)mostrarTrazaSm2(tarjetas[i],r,fila);
            }
          };
          // Reutiliza el detalle autorizado, como máximo tres consultas de fondo simultáneas.
          for(let i=0;i<Math.min(3,filas.length);i++)void completar();
        }
        const slot=host.querySelector('[data-detalle-sm2]'), botones=host.querySelectorAll('[data-folio-sm2]');
        botones.forEach(b=>{b.onclick=()=>{
          const abrirDetalle=b.getAttribute('aria-expanded')!=='true';
          botones.forEach(x=>{x.setAttribute('aria-expanded','false');x.textContent='Ver detalle';});
          if(!abrirDetalle){++detalleTurno;slot.hidden=true;slot.replaceChildren();return;}
          b.setAttribute('aria-expanded','true');b.textContent='Cerrar detalle';slot.hidden=false;
          abrir(slot,b.dataset.folioSm2);
        };});
      }
      const inicio=host.querySelector('[data-lista-sm2]');
      if(inicio)inicio.onclick=()=>pag();
      const mas=host.querySelector('[data-pag-sm2]');
      if(mas)mas.onclick=()=>pag(String(filas.at(-1).folio));
    }).catch(()=>{if(listaVigente()){if(unico)unico.sinFolios(false);else host.textContent='No se pudieron consultar las solicitudes SM2.';}});
  };
  let detalleTurno=0;
  async function abrir(slot,id){
    const intento=++detalleTurno;
    const ver=()=>vigente() && slot.isConnected && intento===detalleTurno;
    slot.textContent='Consultando el folio…';
    try{
      const j=await consultarFolio(id);
      if(!ver())return;
      if(!j.ok || !j.solicitud || (soloConforme && j.solicitud.estado!=='CONFORME')){
        slot.textContent='Este folio no está disponible.';return;
      }
      const f=j.solicitud, celdas=f.cambios, edita=!unico && !soloConforme && j.puede_reenviar===true,
        atiende=!unico && !soloConforme && j.puede_atender===true;
      const cambioAnexo=base?recrearAnexoLoteSm2(base,celdas):null;
      const cuerpo=celdas.map((c,i)=>'<tr><th scope="row">'+esc(c.codigo+' · '+c.nombre)+'</th><td>'+esc(c.um)+'</td>'+
        '<td>'+esc(POIMat.meses[c.mes-1])+'</td><td>'+esc(c.base)+'</td><td>'+(
          edita?'<input class="inp sm2-mes" inputmode="decimal" maxlength="12" data-sm2-corregir="'+i+'" aria-label="'+
          esc(c.codigo+' · '+POIMat.meses[c.mes-1])+'" value="'+esc(c.meta)+'">':esc(c.meta))+'</td></tr>').join('');
      const bloqueHist=(j.historial||[]).map(h=>'<li><strong>'+esc(eventoSm2Prueba[h.evento] || 'Movimiento')+'</strong> · '+esc(h.actor)+' · '+esc(fechaSm2Prueba(h.fecha))+
        (h.comentario?'<p>'+esc(h.comentario)+'</p>':'')+(h.sustento?'<p>'+esc(h.sustento)+'</p>':'')+
        (h.cambios?.length?'<ul>'+h.cambios.map(c=>'<li>'+esc(c.codigo)+' · '+esc(POIMat.meses[c.mes-1])+': '+esc(c.base)+' → '+esc(c.meta)+'</li>').join('')+'</ul>':'')+'</li>').join('');
      const opciones={cambios:cambioAnexo,desde:Number(f.fecha_sim.slice(5,7))-1};
      const anexo=cambioAnexo?anexoSm2(base,cc,anio,opciones):'';
      slot.innerHTML='<h3>'+esc(etiqueta(f))+' · '+esc(etiquetaSm2Prueba(f))+'</h3><p>'+esc(f.aoi)+' · Fecha simulada: '+esc(f.fecha_sim)+
        (j.aplicacion?'. Versión de prueba aplicada.':'. Este folio no modifica por sí solo la programación vigente.')+'</p><p><strong>Sustento:</strong> '+esc(f.sustento)+'</p>'+
        (anexo?(unico?anexo:'<details open><summary>Ver Anexo SM2 del folio</summary>'+anexo+'</details>'):base?'<p class="hint">La base vigente ya no coincide con el folio; se muestran las metas registradas en el envío.</p>':'')+
        (unico && anexo?'':'<div class="mat-desborde"><table class="sm2-folio-tabla"><thead><tr><th scope="col">Nivel</th><th scope="col">UM</th><th scope="col">Mes</th>'+
        '<th scope="col">Base</th><th scope="col">Propuesta</th></tr></thead><tbody>'+cuerpo+'</tbody></table></div>')+
        '<details><summary>Historial</summary><ol>'+bloqueHist+'</ol></details>'+
        (!unico&&!soloConforme?formularioAplicacionSm2(f,j):'')+
        (anexo?'<button type="button" class="btn sec sm" data-descarga-sm2>Descargar Anexo SM2</button>':'')+
        (edita||atiende?'<div data-atencion-sm2><label>'+ (edita?'Sustento corregido':'Comentario (obligatorio para observar)')+
          '<textarea class="inp" maxlength="2500"></textarea></label><div class="acts">'+(edita?
          '<button class="btn" type="button" data-op-sm2="loteReenviar">Reenviar a UPO</button>':
          '<button class="btn sec" type="button" data-op-sm2="loteObservar">Observar</button><button class="btn" type="button" data-op-sm2="loteConformar">Dar conformidad técnica</button>')+
          '</div><p class="msg" role="status"></p></div>':'');
      const descargar=slot.querySelector('[data-descarga-sm2]');
      if(descargar)descargar.onclick=()=>descargarExcelAnexoSm2(descargar,ver,etiqueta(f),base,cc,anio,opciones,[
        ['Folio',etiqueta(f)],['Estado',etiquetaSm2Prueba(f)],['Fecha simulada (Lima)',f.fecha_sim],['Sustento',f.sustento]
      ]);
      const aplica=slot.querySelector('[data-sm2-aplica]');
      if(aplica)enlazarAplicacionSm2(aplica,id,cc,anio,ver);
      const area=slot.querySelector('[data-atencion-sm2]');
      if(!area)return;
      const nota=area.querySelector('textarea'), msg=area.querySelector('.msg'), botones=Array.from(area.querySelectorAll('button'));
      if(edita)nota.value=f.sustento;
      botones.forEach(b=>b.onclick=async()=>{
        if(!ver() || b.disabled)return;
        const op=b.dataset.opSm2,texto=nota.value.trim();
        if(op!=='loteConformar' && !texto){msg.textContent=edita?'Completa el sustento corregido.':'Indica el motivo de observación.';nota.focus();return;}
        const params={folio:id,version:f.version,comentario:edita?'':texto};
        if(edita){
          const entradas=Array.from(slot.querySelectorAll('[data-sm2-corregir]'));
          let malos=false;
          params.sustento=texto;
          params.cambios=celdas.map((c,i)=>{
            const meta=POIMat.monto(entradas[i].value);
            if(meta===null || meta>999999999.99){if(!malos)entradas[i].focus();malos=true;}
            return {nivel:c.nivel,mes:c.mes,base:c.base,meta};
          });
          if(malos){msg.textContent='Ingresa metas no negativas con hasta dos decimales.';return;}
        }
        const aviso=edita?'¿Reenviar este folio a UPO?':op==='loteObservar'?'¿Devolver este folio a la unidad?':'¿Registrar conformidad técnica? El POI vigente no se modificará.';
        if(!window.confirm(aviso))return;
        botones.forEach(x=>x.disabled=true);
        try{
          const r=await pedir(op,params);
          if(!ver())return;
          if(r.ok){pag();return;}
          msg.textContent=r.error || 'No se pudo guardar. Verifica el estado del folio.';
        }catch(e){if(ver())msg.textContent='No se pudo confirmar. Consulta el historial antes de reintentar.';}
        finally{if(ver())botones.forEach(x=>x.disabled=false);}
      });
    }catch(e){if(ver())slot.textContent='No se pudo consultar el folio.';}
  }
  pag(undefined,unico?.folio);
}
function recrearAnexoLoteSm2(base,celdas){
  const nodos=new Map(POIMat.lista(base).map(n=>[n.key,n])), cambios=new Map();
  for(const c of celdas){
    const n=nodos.get(c.nivel), i=c.mes-1;
    if(!n || i<0 || i>11 || n.valores[i]!==c.base || POIMat.monto(c.meta)===null)return null;
    if(!cambios.has(n.key))cambios.set(n.key,n.valores.slice());
    cambios.get(n.key)[i]=c.meta;
  }
  return cambios;
}
// Los folios guardan cambios por celda, no una copia completa del PA2. La primera
// aparición de cada celda (folios de mayor a menor) gana. Nunca se suma un folio a otro.
async function leerArrastreSm2(base,pedir,vigente,legado){
  const nodos=new Map(POIMat.lista(base).map(n=>[n.key,n]));
  const cambios=new Map(), origen=new Map(), vistos=new Set();
  let descartados=0, antes;
  const continua=()=>{if(!vigente())throw new Error('La consulta dejó de ser vigente.');};
  const activa=f=>['EN_REVISION','CONFORME'].includes(f?.estado);
  function incorporar(f,celdas){
    if(!activa(f))return;
    for(const c of celdas){
      const m=Number(c.mes)-1,n=nodos.get(c.nivel), k=JSON.stringify([c.nivel,m]);
      if(vistos.has(k))continue;vistos.add(k);
      const meta=POIMat.monto(c.meta);
      if(!n || !Number.isInteger(m) || m<0 || m>11 || n.valores[m]!==POIMat.monto(c.base) || meta===null){
        descartados++;continue;
      }
      if(!cambios.has(n.key))cambios.set(n.key,n.valores.slice());
      cambios.get(n.key)[m]=meta;
      origen.set(k,{folio:String(f.folio),estado:f.estado});
    }
  }
  while(true){
    const j=await pedir('loteListar',{aoi:base.id,...(antes?{antes}:{})});
    continua();
    if(!j?.ok || !Array.isArray(j.solicitudes))throw new Error('No se pudo verificar el historial de reprogramaciones.');
    const pagina=j.solicitudes.slice(0,20);
    for(let i=0;i<pagina.length;i+=4){
      const grupo=pagina.slice(i,i+4).filter(activa);
      const detalles=await Promise.all(grupo.map(f=>pedir('loteVer',{folio:String(f.folio)})));
      continua();
      detalles.forEach((r,i)=>{
        const f=r?.solicitud;
        if(!r?.ok || !f || f.aoi!==base.id || String(f.folio)!==String(grupo[i].folio) || !Array.isArray(f.cambios))
          throw new Error('No se pudo comprobar uno de los folios de la actividad.');
        incorporar(f,f.cambios);
      });
    }
    if(j.solicitudes.length<=20)break;
    const siguiente=String(pagina.at(-1)?.folio);
    if(!/^[1-9][0-9]{0,17}$/.test(siguiente) || (antes && BigInt(siguiente)>=BigInt(antes)))
      throw new Error('No se pudo consultar todo el historial.');
    antes=siguiente;
  }
  if(legado){
    const j=await legado();continua();
    if(!j?.ok)throw new Error('No se pudo verificar el folio piloto anterior.');
    const f=j.solicitud;
    if(activa(f)){
      const r=resolverFolioSm2(base,f);
      if(r)incorporar(f,[{nivel:r.n.key,mes:casoSm2.mes+1,base:r.n.valores[casoSm2.mes],meta:r.v[casoSm2.mes]}]);
      else descartados++;
    }
  }
  return {cambios,origen,descartados};
}
function indicePropuestaSm2(comparacion){
  const m=new Map();
  (function visita(f){m.set(f.n.key,f.despues);f.hijos.forEach(visita);})(comparacion.raiz);
  return m;
}
function estiloCeldaSm2(prop,actual,programada,anterior,usaArrastre){
  if(!prop || actual===null)return '';
  if(!usaArrastre)return actual!==programada?'sm2-cambio':'';
  if(actual!==anterior)return 'sm2-cambio';
  return anterior!==programada?'sm2-anterior':'';
}
function disponiblesLotesSm2(cc,anio){
  return !!cc && String(anio)==='2027' && !!S.token && !!S.data?.roles_v2 &&
    ['UNIDAD','SEC_UPO','ADMIN','JEFE_UPO','JEFE_OPP'].includes(S.sesion?.rol) &&
    (S.data.centros || []).includes(cc);
}
function vistaLotesSm2(host,base,cc,anio,programacion){
  if(!disponiblesLotesSm2(cc,anio))return;
  const d=document.createElement('details');
  d.className='sm2-anexo-folio';
  d.innerHTML='<summary>'+(programacion?'Simulaciones con conformidad técnica · SM2':'Solicitudes remitidas de esta actividad · SM2')+
    '</summary><div class="sm2-carga" role="status"></div>';
  d.ontoggle=()=>{if(d.open)consultarLotesSm2(d.lastElementChild,base,cc,anio,programacion);};
  host.append(d);
}
function pintarSm2() {
  const box=$('tSm2'),anio=YS[0],ambito=String(S.cc || S.sesion.cc || ''),hoy=matHoy();
  const scope=JSON.stringify([S.token,S.per,S.sesion.usuario,S.sesion.rol,ambito,anio]);
  if(!S.sm2 || S.sm2.scope!==scope) S.sm2={scope,fecha:hoy,borradores:new Map(),idsEnvio:new Map()};
  const st=S.sm2, grupos=new Map();
  (S.data.aos || []).forEach(a=>{
    const k=a.aoi || a.id_ao;
    if(!grupos.has(k))grupos.set(k,[]);
    grupos.get(k).push(a);
  });
  box.innerHTML='<section class="panel sm2-panel"><div class="sm2-cab"><div><h2>Reprogramación física · SM2</h2>'+
    '<p class="sub">Compara la programación vigente con la propuesta del folio · '+esc(anio)+'. La consulta no modifica el POI vigente.</p></div><span class="mat-tag">Copia de prueba</span></div>'+
    '<p class="sm2-aviso">Puedes guardar un borrador temporal o descargar el formato. El borrador se pierde al recargar o cambiar de sesión o ámbito. '+
    '<span id="sm2-sin-envio">El envío registra una solicitud para revisión de UPO. No aplica los cambios al POI vigente.</span></p>'+
    '<div class="sm2-campos sm2-campos-2"><div><label for="sm2-actividad">Actividad o inversión</label><select class="inp" id="sm2-actividad"><option value="">Elige una actividad…</option>'+
    Array.from(grupos).map(([id,v])=>'<option value="'+esc(id)+'">'+esc(id+' · '+(aoiDe(id)?.nombre || v[0].nombre_ao || 'Sin denominación'))+'</option>').join('')+
    '</select></div><div id="sm2-fecha-campo"><label for="sm2-fecha">Fecha simulada (Lima)</label><input class="inp" type="date" id="sm2-fecha" value="'+esc(st.fecha)+'" min="'+esc(anio)+'-01-01" max="'+esc(anio)+'-12-31"></div></div>'+
    (grupos.size?'':'<p class="empty">No hay actividades en este ámbito. Selecciona un centro de costo si corresponde.</p>')+
    '<div id="sm2-detalle"></div></section>';
  const det=$('sm2-detalle'), act=$('sm2-actividad'), fecha=$('sm2-fecha');
  if(grupos.has(st.act)) act.value=st.act;
  let cambiosSinGuardar=()=>false, turnoDetalle=0;
  const arrastres=new Map();
  function detalle(modo,preferido,consultaFallida){
    const turno=++turnoDetalle;
    st.act=act.value;
    cambiosSinGuardar=()=>false;
    if(!grupos.has(st.act)){$('sm2-fecha-campo').hidden=false;det.replaceChildren();return;}
    const base=POIMat.calcular(POIMat.arbol(aoiDe(st.act),grupos.get(st.act),S.data.tareas,anio,anio));
    const puedeVer=disponiblesLotesSm2(ambito,anio);
    const soloConsulta=(typeof perfilConsultaPoi==='function' && perfilConsultaPoi()) || S.periodo?.estado==='CERRADO';
    if(puedeVer && modo!=='editar'){
      $('sm2-fecha-campo').hidden=true;
      det.innerHTML=(soloConsulta?'':'<div class="acts"><button class="btn" type="button" id="sm2-nueva">Nueva reprogramación</button></div>')+
        '<div id="sm2-vista-folio" role="region" aria-label="Folio de reprogramación física"></div>';
      const slot=$('sm2-vista-folio'), nueva=$('sm2-nueva');
      if(nueva)nueva.onclick=async()=>{
        if(nueva.disabled)return;
        const token=S.token,datos=S.data,cc=S.cc,ficha=st.act;
        const vigente=()=>nueva.isConnected && turno===turnoDetalle && S.token===token && S.data===datos && S.cc===cc && st.act===ficha;
        let aviso=nueva.parentElement.querySelector('[data-sm2-arrastre-msg]');
        if(!aviso){aviso=document.createElement('p');aviso.dataset.sm2ArrastreMsg='';aviso.setAttribute('role','status');nueva.after(aviso);}
        nueva.disabled=true;aviso.textContent='Consultando la última propuesta por acción y mes…';
        try{
          const pedir=(op,p)=>api('sm2Prueba',{op,cc:ambito,periodo:anio,...p});
          const anterior=await leerArrastreSm2(base,pedir,vigente,ambitoFolioSm2(base,ambito,anio)?()=>pedir('consultar',{}):null);
          if(!vigente())return;
          arrastres.set(ficha,anterior);detalle('editar');fecha.focus();
        }catch(err){if(vigente()){aviso.textContent=err.message+' Reintenta antes de iniciar una nueva propuesta.';nueva.disabled=false;}}
      };
      const sinFolios=ok=>{
        if(!slot.isConnected)return;
        if(ambitoFolioSm2(base,ambito,anio)){
          mostrarFolioAnexoSm2(slot,base,ambito,anio,false,okLegacy=>{
            if(slot.isConnected)detalle('editar',null,!ok && !okLegacy);
          });
        }else detalle('editar',null,!ok);
      };
      consultarLotesSm2(slot,base,ambito,anio,false,{sinFolios,folio:preferido});
      return;
    }
    $('sm2-fecha-campo').hidden=false;
    const rows=POIMat.lista(base);
    const arrastre=arrastres.get(st.act), heredados=arrastre?.cambios || new Map();
    const previos=arrastre?indicePropuestaSm2(POIMat.comparacion(base,null,null,heredados)):null;
    const elegibles=new Map(rows.filter(POIMat.metaEditable).map(n=>[n.key,n]));
    const cerrado=S.periodo?.estado==='CERRADO', permitido=!(typeof perfilConsultaPoi==='function' && perfilConsultaPoi());
    const mes=POIMat.mesDesde(st.fecha,anio,cerrado || !permitido);
    const abierta=mes>=0 && elegibles.size>0, mesLabel=POIMat.meses[mes];

    det.innerHTML=(puedeVer?'<div class="acts"><button class="btn sec" type="button" id="sm2-ver-remitidas">Ver solicitudes remitidas</button></div>':'')+
      (consultaFallida?'<p class="hint">No se pudieron verificar los folios remitidos. Puedes trabajar el borrador y volver a consultar.</p>':'')+
      '<p class="hint">'+(cerrado?'Periodo cerrado: solo consulta.':!permitido?'Tu perfil es de solo consulta.':mes<0?'Selecciona una fecha válida del año para simular.':!elegibles.size?
      'No hay metas directas completas para editar.': 'Edita tu propuesta en la fila Reprogramación desde '+mesLabel+' hasta Dic. Los meses anteriores están bloqueados y los niveles calculados se actualizan automáticamente.')+'</p>'+
      (arrastre?.origen.size?'<p class="hint"><b class="sm2-muestra-anterior">Verde: valor de una propuesta anterior</b> · <b class="sm2-muestra-nueva">Amarillo: cambio de este borrador</b>. Los folios en revisión o con conformidad técnica no modifican el POI vigente. Consulta el folio y el estado de origen en la celda resaltada cuando estén disponibles.</p>':'')+
      (arrastre?.descartados?'<p class="hint">No se arrastraron '+arrastre.descartados+' cambios cuya base ya no coincide con la programación vigente.</p>':'')+
      '<div id="sm2-matriz">'+anexoSm2(base,ambito,anio,{desde:mes,editables:abierta?elegibles:null,cambios:heredados,previos})+'</div>'+
      '<label for="sm2-sustento">Sustento de la propuesta</label><textarea class="inp" id="sm2-sustento" maxlength="2500" placeholder="Explica qué cambia y por qué."'+(abierta?'':' readonly')+'></textarea>'+
      '<div class="acts"><button class="btn sec" type="button" id="sm2-preview" '+(abierta?'':'disabled')+'>Ver impacto</button></div>'+
      '<div class="poi-form-actions"><button class="btn sec" type="button" id="sm2-cancelar">Cancelar</button><button class="btn sec" type="button" id="sm2-exportar">Descargar formato</button>'+
      '<button class="btn sec" type="button" id="sm2-guardar" '+(abierta?'':'disabled')+'>Guardar borrador</button>'+
      '<button class="btn" type="button" id="sm2-enviar" disabled aria-describedby="sm2-sin-envio">Enviar a UPO</button></div>'+
      '<p id="sm2-mensaje" role="status"></p><div id="sm2-folio" role="status"></div><div id="sm2-impacto"></div>';
    const remitidas=$('sm2-ver-remitidas');
    if(remitidas)remitidas.onclick=()=>{
      if(act.disabled || (cambiosSinGuardar() && !window.confirm('¿Consultar los folios sin guardar estos cambios?')))return;
      detalle('folios');
    };

    const matriz=$('sm2-matriz'), ins=Array.from(matriz.querySelectorAll('.sm2-mes')),
      sust=$('sm2-sustento'), mensaje=$('sm2-mensaje'), impacto=$('sm2-impacto'),
      enviar=$('sm2-enviar'), folio=$('sm2-folio'), token=S.token, datos=S.data, centro=S.cc, periodo=S.per;
    const pares=Array.from(matriz.querySelectorAll('[data-sm2-nivel]')).map(tr=>({
      c:Array.from(tr.querySelectorAll('[data-sm2-mes]')), total:tr.querySelector('.sm2-total')
    }));
    const mismo=()=>enviar.isConnected && S.token===token && S.data===datos && S.cc===centro && S.per===periodo;
    const llave=st.act, anterior=st.borradores.get(llave);
    const codigo=(i)=>JSON.stringify([i.dataset.sm2Key,Number(i.dataset.sm2Edit)]);
    if(abierta && anterior){
      ins.forEach(i=>{if(anterior.valores.has(codigo(i)))i.value=anterior.valores.get(codigo(i));});
      sust.value=anterior.sustento;
    }
    const captura=()=>JSON.stringify([ins.map(i=>i.value),sust.value]);
    let guardado=captura();
    cambiosSinGuardar=()=>abierta && captura()!==guardado;
    function valores(){
      const cambios=new Map(Array.from(heredados,([k,v])=>[k,v.slice()])), celdas=new Map();
      let invalido=null;
      for(const i of ins){
        const key=i.dataset.sm2Key, m=Number(i.dataset.sm2Edit), n=elegibles.get(key), v=POIMat.monto(i.value);
        if(!n || m<mes || m>11 || v===null || v>999999999.99){
          invalido ||= i;
          i.setAttribute('aria-invalid','true');
          continue;
        }
        i.removeAttribute('aria-invalid');
        const previo=heredados.get(key)?.[m] ?? n.valores[m];
        if(v!==previo){
          if(!cambios.has(key))cambios.set(key,n.valores.slice());
          cambios.get(key)[m]=v;
          celdas.set(codigo(i),v);
        }
      }
      return {cambios,celdas,invalido};
    }
    function refrescar(){
      const actual=valores(), modelo=POIMat.comparacion(base,null,null,actual.cambios);
      let pos=0;
      function repintar(f){
        [f.antes,f.despues].forEach((v,prop)=>{
          const destino=pares[pos++];
          destino.c.forEach((c,i)=>{
            const marca=estiloCeldaSm2(prop,v[i],f.antes[i],previos?.get(f.n.key)?.[i],!!previos);
            c.classList.toggle('sm2-cambio',marca==='sm2-cambio');
            c.classList.toggle('sm2-anterior',marca==='sm2-anterior');
            const o=prop && marca==='sm2-anterior' && arrastre?.origen.get(JSON.stringify([f.n.key,i]));
            c.title=o?(o.folio.startsWith('SM2-')?o.folio:'SM2-'+anio+'-'+o.folio)+' · '+etiquetaSm2Prueba(o):
              marca==='sm2-anterior'?'Valor derivado de una propuesta anterior':marca==='sm2-cambio'&&previos?'Cambio nuevo':'';
            if(!c.firstElementChild)c.textContent=numeroMat(v[i]);
          });
          destino.total.textContent=numeroMat(POIMat.anual(v,f.n.acum));
        });
        f.hijos.forEach(repintar);
      }
      repintar(modelo.raiz);
      const avisos=matriz.querySelector('.sm2-anexo-avisos');
      avisos.hidden=!modelo.avisos.length;
      avisos.replaceChildren(...modelo.avisos.map(a=>{const li=document.createElement('li');li.textContent=a;return li;}));
      mensaje.textContent='';impacto.replaceChildren();
      return modelo;
    }
    function revisar(){
      const actual=valores();
      if(actual.invalido){mensaje.textContent='Ingresa metas no negativas con hasta dos decimales.';actual.invalido.focus();return null;}
      return actual;
    }
    matriz.oninput=e=>{if(e.target.matches('.sm2-mes'))refrescar();};
    sust.oninput=()=>{mensaje.textContent='';};
    refrescar();
    $('sm2-cancelar').onclick=()=>{
      if(act.disabled)return;
      if(cambiosSinGuardar() && !window.confirm('¿Descartar los cambios que no guardaste?'))return;
      act.value='';detalle();act.focus();
    };
    $('sm2-guardar').onclick=()=>{
      if(!abierta || !mismo())return;
      const actual=revisar();
      if(!actual)return;
      const prev=st.borradores.get(llave);
      const guardados=new Map(prev?.valores || []);
      // Conserva las celdas de otro corte, pero no las aplica cuando quedan bloqueadas.
      ins.forEach(i=>guardados.delete(codigo(i)));
      actual.celdas.forEach((v,k)=>guardados.set(k,String(v)));
      st.borradores.set(llave,{valores:guardados,sustento:sust.value});
      guardado=captura();
      mensaje.textContent='Borrador temporal guardado. Puedes retomarlo en esta misma sesión o descargar el formato.';
    };
    $('sm2-preview').onclick=()=>{
      const actual=revisar();
      if(!actual)return;
      if(!actual.celdas.size || !sust.value.trim()){
        mensaje.textContent=!actual.celdas.size?'No hay cambios nuevos respecto de la última propuesta.':'Escribe el sustento antes de continuar.';
        return;
      }
      const modelo=refrescar();
      const costos=[];
      modelo.raiz.hijos.forEach(r=>{
        if(!r.afectado || r.bloqueado ||
           !(S.data.recursos || []).some(q=>q.id_ao===r.n.ao && !q.eliminar && !q.demanda))return;
        const gasto=sum12(finMes(r.n.ao)), anterior=POIMat.anual(r.antes,r.n.acum), nuevo=POIMat.anual(r.despues,r.n.acum);
        if(!(gasto>0 && anterior>0 && nuevo>=0 && nuevo!==null))return;
        costos.push('Secuencia '+r.n.id+': '+(nuevo===0?'conserva presupuesto PA3 con meta física anual cero.':
          'costo medio PA3 referencial S/ '+fmtS(gasto/anterior)+' → S/ '+fmtS(gasto/nuevo)+(gasto/nuevo>gasto/anterior*1.2?' (incremento superior al 20 %).':'.')));
      });
      mensaje.textContent='Simulación lista: '+actual.celdas.size+' '+(actual.celdas.size===1?'celda modificada.':'celdas modificadas.')+' No se aplicó ningún cambio.';
      const aviso=document.createElement('p');aviso.className='sm2-aviso';
      aviso.textContent=(costos.length?costos.join(' ')+' ':'')+'La programación financiera no cambia. Presupuesto debe revisar cualquier impacto.';
      impacto.append(aviso);
    };
    $('sm2-exportar').onclick=()=>{
      const actual=revisar();
      if(!actual)return;
      descargarExcelAnexoSm2($('sm2-exportar'),mismo,st.act+'-'+anio,base,ambito,anio,{desde:mes,cambios:actual.cambios,previos},[
        ['Estado','Simulación no remitida. No modifica la programación vigente.'],
        ...(arrastre?.origen.size?[['Colores','Verde: valor de una reprogramación anterior. Amarillo: cambio nuevo.']]:[]),
        ['Actividad',base.nombre],['Fecha simulada (Lima)',st.fecha],['Sustento',sust.value]
      ]);
    };

    if(abierta && S.sesion.rol==='UNIDAD' && disponiblesLotesSm2(ambito,anio)){
      const original=()=>enviarPiloto();
      folio.textContent='Comprobando si el envío a UPO está habilitado…';
      api('sm2Prueba',{op:'loteEstado',cc:ambito,periodo:anio}).then(j=>{
        if(!mismo())return;
        if(!j.ok || j.version_sm2!==1){original();return;}
        if(!j.enviar){folio.textContent='El periodo está cerrado o el perfil es de solo consulta.';return;}
        enviar.disabled=false;
        folio.textContent='Puedes enviar en un solo folio los cambios de los meses habilitados.';
        enviar.onclick=async()=>{
          if(!mismo() || enviar.disabled)return;
          const actual=revisar();
          if(!actual)return;
          if(!actual.celdas.size || !sust.value.trim()){
            mensaje.textContent=!actual.celdas.size?'Registra por lo menos un cambio nuevo respecto de la última propuesta.':'Completa el sustento antes de enviar.';
            return;
          }
          if(actual.celdas.size>400){mensaje.textContent='Envía como máximo 400 celdas modificadas por solicitud.';return;}
          const cambios=Array.from(actual.celdas,([k,meta])=>{
            const [nivel,m]=JSON.parse(k);
            return {nivel,mes:m+1,base:elegibles.get(nivel).valores[m],meta};
          });
          // Este servidor descarta metas iguales a la programación original. No
          // permite representar una reversión de un folio previo como una celda.
          if(cambios.some(c=>c.base===c.meta)){
            mensaje.textContent='Un cambio vuelve al valor de la programación original. El servicio de prueba no admite revertir un folio previo desde un nuevo envío. Coordina con UPO antes de continuar.';
            return;
          }
          const firma=JSON.stringify([st.act,st.fecha,sust.value.trim(),cambios]);
          if(!window.confirm('¿Enviar a UPO los '+cambios.length+' cambios de esta actividad? No se aplicarán al POI vigente.'))return;
          if(!st.idsEnvio.has(firma))st.idsEnvio.set(firma,crypto.randomUUID());
          enviar.disabled=true;
          [act,fecha,sust,...ins].forEach(el=>el.disabled=true);
          try{
            const res=await api('sm2Prueba',{op:'loteEnviar',cc:ambito,periodo:anio,aoi:st.act,fecha:st.fecha,
              cambios,sustento:sust.value.trim(),clave:st.idsEnvio.get(firma)});
            if(!mismo())return;
            if(!res.ok || !res.solicitud){folio.textContent=res.error || 'No se confirmó el envío.';enviar.disabled=false;return;}
            st.idsEnvio.delete(firma);
            st.borradores.delete(llave);arrastres.delete(llave);
            act.disabled=false;fecha.disabled=false;
            detalle('folios',res.solicitud.folio);
            const ms=document.createElement('p');
            ms.className='sm2-aviso';ms.setAttribute('role','status');
            ms.textContent='Solicitud SM2-'+anio+'-'+res.solicitud.folio+' enviada a UPO.';
            det.prepend(ms);
          }catch(e){if(mismo()){enviar.disabled=false;folio.textContent='No se confirmó el envío. Reintenta sin cambiar la propuesta para evitar duplicar el folio.';}}
          finally{if(mismo())[act,fecha,sust,...ins].forEach(el=>el.disabled=false);}
        };
      }).catch(()=>{if(mismo())original();});
    }
    function enviarPiloto(){
      folio.textContent='El envío de varios meses aún no está habilitado en la base de prueba.';
      const nPiloto=Array.from(elegibles.values()).find(n=>n.id===casoSm2.accion && n.tipo==='Acción');
      const piloto=abierta && nPiloto && S.sesion.rol==='UNIDAD' && ambito===casoSm2.cc && String(anio)===casoSm2.anio &&
         st.act===casoSm2.aoi && st.fecha==='2027-06-22';
      if(!piloto)return;
      const mostrarEnvio=x=>{folio.textContent=x.folio+' · '+etiquetaSm2Prueba(x)+' (prueba). Consulta el historial en Bandeja. Meta vigente sin cambios.';enviar.disabled=true;};
      folio.textContent='Comprobando si el envío de prueba está habilitado…';
      api('sm2Prueba',{op:'consultar'}).then(j=>{
        if(!mismo())return;
        if(j.ok && j.solicitud){mostrarEnvio(j.solicitud);return;}
        enviar.disabled=!(j.ok && j.habilitado);
        folio.textContent=enviar.disabled?'Envío no disponible para este caso en la base de pruebas.':
          'Caso piloto habilitado: cambia únicamente junio de la acción '+casoSm2.accion+' a 35 y registra el sustento.';
      }).catch(()=>{if(mismo())folio.textContent='No se pudo consultar el servicio de prueba.';});
      enviar.onclick=async()=>{
        if(!mismo() || enviar.disabled)return;
        const actual=revisar();
        if(!actual)return;
        if(actual.celdas.size!==1 || actual.celdas.get(JSON.stringify([nPiloto.key,casoSm2.mes]))!==35 || !sust.value.trim()){
          folio.textContent='El envío piloto admite solo 35 en junio para la acción '+casoSm2.accion+' y exige sustento. Guarda o descarga por separado los demás cambios.';
          return;
        }
        if(!window.confirm('¿Enviar a revisión UPO la solicitud SM2 de prueba de DAAS? No se aplicará a la programación vigente.'))return;
        enviar.disabled=true;
        try{
          const j=await api('sm2Prueba',{op:'enviar',fecha:st.fecha,aoi:st.act,accion_sm2:nPiloto.id,meta:35,sustento:sust.value});
          if(!mismo())return;
          if(j.ok && j.solicitud)mostrarEnvio(j.solicitud);
          else {folio.textContent=j.error || 'No se pudo confirmar el envío.';enviar.disabled=false;}
        }catch(e){if(mismo()){folio.textContent='No se pudo confirmar el envío. Puedes volver a consultar o reintentar sin duplicar el folio.';enviar.disabled=false;}}
      };
    }
  }
  act.onchange=()=>{
    if(cambiosSinGuardar() && !window.confirm('¿Cambiar de actividad sin guardar los cambios?')){act.value=st.act;return;}
    detalle();
  };
  fecha.onchange=()=>{
    if(cambiosSinGuardar() && !window.confirm('¿Cambiar la fecha sin guardar los cambios?')){fecha.value=st.fecha;return;}
    st.fecha=fecha.value;detalle('editar');
  };
  detalle();
}

/* Alta masiva PA2: la UI propone el árbol, el servidor resuelve códigos y guarda toda la operación. */
function abrirAltaLoteMat(panel, origen, ctx, anio) {
  const vigente=()=>S.data===ctx.data && S.token===ctx.token && S.per===ctx.per && S.cc===ctx.cc && puedeAltaLote();
  if(!vigente() || S.altaMatEnCurso || panel.dataset.revisar) return;
  const remitido=['ENVIADO','VALIDADO'].includes(ctx.data.registro?.estado);
  const tipos={secuencia:'Secuencia',tarea:'Tarea',accion:'Acción'};
  const plurales={secuencia:'secuencias',tarea:'tareas',accion:'acciones'};
  const el=origen.dataset, nivel=el.altaModo;
  if(!Object.hasOwn(tipos,nivel)) return;
  const raiz=(ctx.data.aos||[]).find(a=>a.id_ao===el.altaAo && a.aoi===ctx.x.codigo);
  const padre=(ctx.data.tareas||[]).find(t=>t.id_ao===raiz?.id_ao && t.codigo===el.altaPadre && !t.eliminar);
  if((nivel!=='secuencia'&&!raiz)||(nivel==='accion'&&!padre)) return;
  panel.hidden=false;
  panel.innerHTML='<h3>Agregar '+plurales[nivel]+'</h3><p class="hint">'+esc(ctx.x.codigo+
    (raiz?' · Secuencia '+raiz.sec_func:'')+(padre?' · Tarea '+padre.codigo:''))+
    '</p><p class="hint">Puedes agregar varias filas y sus niveles hijos. Las secuencias nuevas son temporales y no tienen asignación presupuestal. Los meses en blanco se registran en cero.'+(remitido?' UPO revisará el lote; no se modificará el PA2 vigente.':'')+'</p>'+
    '<form><div class="mat-lote-lista"></div><div class="acts"><button type="button" class="btn sec" data-sumar>+ Agregar '+plurales[nivel]+
    '</button><button class="btn" type="submit">'+(remitido?'Enviar a UPO':'Guardar lote')+'</button><button class="btn sec" type="button" data-cerrar>Cancelar</button>'+
    '<button class="btn sec" type="button" data-recargar hidden>Actualizar PA2</button></div><p role="status" class="msg"></p></form>';
  const f=panel.querySelector('form'), lista=f.firstElementChild, msg=f.querySelector('[role=status]'), recarga=f.querySelector('[data-recargar]');
  function agrega(destino,tipo,um) {
    if(panel.querySelectorAll('fieldset[data-nivel]').length>=60){msg.textContent='Agrega como máximo 60 filas por lote.';return;}
    const hijo=tipo==='secuencia'?'tarea':tipo==='tarea'?'accion':null;
    const item=document.createElement('fieldset'); item.dataset.nivel=tipo;
    item.innerHTML='<legend>'+tipos[tipo]+'</legend><div class="mat-alta-grid">'+
      '<label>Nombre<input class="inp" required maxlength="250" data-nombre></label>'+
      '<label>Unidad de medida<input class="inp" required maxlength="60" data-um value="'+esc(um||'')+'"></label></div>'+
      (tipo==='secuencia'?'':('<div class="mat-alta-opciones"><label><input type="checkbox" data-aporta> Contribuye al nivel superior</label>'+
      '<label><input type="checkbox" data-acumula checked> Meta acumulable</label></div>'+
      ctx.years.map(yy=>'<details'+(String(yy)===String(anio)?' open':'')+'><summary>Metas mensuales · '+esc(yy)+'</summary>'+
      '<div class="mat-alta-meses" data-year="'+esc(yy)+'">'+POIMat.meses.map(m=>'<label>'+m+
      '<input class="inp" inputmode="decimal" placeholder="0" aria-label="'+tipos[tipo]+' '+m+' '+esc(yy)+'"></label>').join('')+'</div></details>').join('')))+
      '<div class="acts">'+(hijo?'<button type="button" class="btn sec sm" data-agrega-hijo>+ '+tipos[hijo]+'</button>':'')+
      '<button type="button" class="btn sec sm" data-quitar>Quitar '+tipos[tipo].toLowerCase()+'</button></div>'+
      '<div class="mat-lote-lista"></div>';
    destino.append(item);
    item.querySelector('[data-quitar]').onclick=()=>{item.remove();f.querySelector('[data-sumar]').focus();};
    if(hijo) item.querySelector('[data-agrega-hijo]').onclick=()=>agrega(item.lastElementChild,hijo,item.querySelector('[data-um]').value);
    item.querySelector('[data-nombre]').focus();
  }
  function datos(destino) {
    return Array.from(destino.children).map(item=>{
      const get=k=>item.querySelector('[data-'+k+']'), nombre=get('nombre').value.trim(), um=get('um').value.trim();
      if(!nombre || !um) throw Error('Completa el nombre y la unidad de medida de cada fila.');
      const res={nombre,um,hijos:datos(item.lastElementChild)};
      if(item.dataset.nivel!=='secuencia'){
        res.repr=get('aporta').checked; res.acum=get('acumula').checked;res.y={};
        item.querySelectorAll(':scope > details [data-year]').forEach(g=>{
          res.y[g.dataset.year]=Array.from(g.querySelectorAll('input')).map(i=>{
            const v=i.value.trim()?POIMat.monto(i.value):0;
            if(v===null){g.parentNode.open=true;i.focus();throw Error('Usa metas no negativas con hasta dos decimales.');}
            return v;
          });
        });
      }
      return res;
    });
  }
  const um=padre?.um || raiz?.pa_um || raiz?.unidad_medida || ctx.x.unidad_medida;
  f.querySelector('[data-sumar]').onclick=()=>agrega(lista,nivel,um);
  f.querySelector('[data-cerrar]').onclick=()=>{panel.hidden=true;panel.replaceChildren();origen.focus();};
  recarga.onclick=()=>cargar();
  f.onsubmit=async ev=>{
    ev.preventDefault();
    if(!vigente() || S.altaMatEnCurso || panel.dataset.revisar)return;
    let filas;
    try{filas=datos(lista);if(!filas.length)throw Error('Agrega al menos una fila.');}
    catch(e){msg.className='msg bad';msg.textContent=e.message;return;}
    if(!confirm((remitido?'¿Enviar a UPO las altas de ':'¿Guardar las nuevas filas del PA2 para ')+ctx.x.codigo+'?'))return;
    S.altaMatEnCurso=true;
    const controles=Array.from(f.querySelectorAll('input,button'));
    controles.forEach(b=>b.disabled=true);msg.className='msg';msg.textContent='Guardando…';
    try{
      const r=await api('pa2AltaLote',{aoi:ctx.x.codigo,nivel,id_ao:el.altaAo,padre:el.altaPadre,destino:remitido?'REVISION':'EDICION',filas});
      if(!r.ok)throw Error(r.error||'No se confirmó el resultado.');
      msg.className='msg ok';msg.textContent=r.remitido?'Solicitud #'+r.id+' enviada a UPO con '+r.filas+' fila(s). El PA2 vigente no cambió.':r.filas+' fila(s) registradas. Actualiza el PA2 para verlas.';
      panel.dataset.revisar='1';recarga.hidden=false;recarga.disabled=false;recarga.focus();
    }catch(e){
      msg.className='msg bad';msg.textContent=(e.message||'No se pudo verificar el resultado.')+' Actualiza el PA2 antes de volver a intentar.';
      panel.dataset.revisar='1';recarga.hidden=false;recarga.disabled=false;recarga.focus();
    }finally{S.altaMatEnCurso=false;}
  };
  agrega(lista,nivel,um);panel.scrollIntoView({block:'nearest'});
}

async function mostrarRevisionPa2(panel,ctx) {
  if(panel.dataset.carga)return;
  const misma=()=>S.token===ctx.token && S.per===ctx.per && S.cc===ctx.cc && S.data===ctx.data;
  const revisor=S.sesion.rol==='SEC_UPO';
  panel.hidden=false;panel.dataset.carga='1';panel.textContent='Consultando altas PA2…';
  const niveles=['Secuencia','Tarea','Acción'];
  const modo={secuencia:0,tarea:1,accion:2};
  const etiqueta={PENDIENTE:'Pendiente UPO',CONFORME:'Conforme',OBSERVADO:'Observado'};
  function nodos(filas,nivel) {
    if(!filas?.length)return '';
    return '<ul>'+filas.map(f=>'<li><strong>'+niveles[nivel]+': '+esc(f.nombre)+'</strong> · '+esc(f.um)+
      (nivel===0?'':(' · Contribuye: '+(f.repr?'Sí':'No')+' · Acumulable: '+(f.acum?'Sí':'No')+
      Object.entries(f.y||{}).map(([a,v])=>'<p>'+esc(a)+': '+v.map((x,i)=>POIMat.meses[i]+' '+esc(x)).join(' · ')+'</p>').join('')))+
      nodos(f.hijos,nivel+1)+'</li>').join('')+'</ul>';
  }
  try{
    const j=await api('pa2AltasRevision',{aoi:ctx.x.codigo});
    if(!misma())return;
    if(!j.ok)throw Error(j.error||'No se pudieron consultar los lotes.');
    panel.innerHTML='<h3>'+(revisor?'Lotes para revisión UPO':'Mis solicitudes de alta')+'</h3>'+
      '<p class="hint">La conformidad de UPO no incorpora por sí sola las filas al PA2 vigente.</p>'+
      (!j.lotes.length?'<p>No hay solicitudes para esta actividad.</p>':'')+
      j.lotes.map(l=>'<details class="mat-lote-revision"><summary>#'+esc(l.id)+' · '+esc(etiqueta[l.estado])+' · '+esc(l.actor)+'</summary>'+
      '<p>Remitido: '+esc(new Date(l.fecha).toLocaleString('es-PE',{timeZone:'America/Lima'}))+
      (l.id_ao?' · Secuencia: '+esc(ctx.data.aos?.find(a=>a.id_ao===l.id_ao)?.sec_func||l.id_ao):'')+
      (l.padre?' · Tarea padre: '+esc(l.padre):'')+'</p>'+nodos(l.filas,modo[l.nivel])+
      (l.revisor?'<p>Revisado por '+esc(l.revisor)+' · '+esc(new Date(l.fecha_revision).toLocaleString('es-PE',{timeZone:'America/Lima'}))+'</p>':'')+
      (l.comentario?'<p>Comentario: '+esc(l.comentario)+'</p>':'')+
      (revisor&&l.estado==='PENDIENTE'&&S.periodo?.estado==='ACTIVO'?'<form data-resolver-lote="'+esc(l.id)+'"><label>Comentario (obligatorio para observar)<textarea class="inp" maxlength="500" name="comentario"></textarea></label>'+
      '<div class="acts"><button type="submit" class="btn" value="CONFORME">Dar conformidad</button><button type="submit" class="btn sec" value="OBSERVADO">Observar</button></div><p role="status" class="msg"></p></form>':'')+
      '</details>').join('');
    panel.querySelectorAll('[data-resolver-lote]').forEach(f=>f.onsubmit=async e=>{
      e.preventDefault();if(!misma())return;
      const estado=e.submitter?.value, comentario=f.elements.comentario.value.trim(), msg=f.querySelector('[role=status]');
      if(!['CONFORME','OBSERVADO'].includes(estado))return;
      if(estado==='OBSERVADO'&&!comentario){msg.textContent='Indica el motivo de la observación.';return;}
      const bs=Array.from(f.querySelectorAll('button'));bs.forEach(b=>b.disabled=true);
      try{
        const r=await api('pa2ResolverLote',{aoi:ctx.x.codigo,id:f.dataset.resolverLote,estado,comentario});
        if(!r.ok)throw Error(r.error||'No se confirmó la revisión.');
        await mostrarRevisionPa2(panel,ctx);
      }catch(err){msg.textContent=err.message;bs.forEach(b=>b.disabled=false);}
    });
  }catch(e){if(misma())panel.textContent=e.message;}
  finally{delete panel.dataset.carga;}
}

const estadoSm2Prueba={EN_REVISION:'En revisión UPO',OBSERVADA:'Observada por UPO',CONFORME:'Conformidad técnica UPO'};
const eventoSm2Prueba={ENVIADA:'Envío',OBSERVADA:'Observación',CONFORME:'Conformidad técnica',REENVIADA:'Reenvío con sustento corregido'};
function etiquetaSm2Prueba(s){return estadoSm2Prueba[s.estado || 'EN_REVISION'] || 'Estado no disponible';}
function fechaSm2Prueba(f){
  const d=new Date(f);
  return Number.isNaN(d.getTime())?'Fecha no disponible':new Intl.DateTimeFormat('es-PE',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Lima'}).format(d);
}
// Bandeja separada del circuito presupuestario. No permite aplicar la reprogramación.
let turnoBandejaSm2=0;
function cargarBandejaSm2Prueba(abrirAnterior=false){
  const host=$('poiBandejaLotesSm2'), rol=S.sesion?.rol, token=S.token, cc=String(S.cc || S.sesion?.cc || ''), anio=YS[0];
  const turno=++turnoBandejaSm2;
  if(!host)return;
  host.classList.add('hidden');host.replaceChildren();
  if(!disponiblesLotesSm2(cc,anio))return;
  host.innerHTML='<section class="panel sm2-bandeja"><div class="sm2-cab"><div><h2>'+
    (rol==='UNIDAD'?'Mis solicitudes de reprogramación física (SM2)':'Bandeja · Reprogramación física (SM2)')+
    '</h2><p class="sub">Centro de costo: '+esc(cc)+' · Periodo '+esc(anio)+'</p></div>'+
    '<button class="btn sec sm" type="button" data-sm2-actualizar>Actualizar</button></div>'+
    '<div data-sm2-folios></div><details class="sm2-bandeja-anterior" hidden>'+
    '<summary>Folio piloto anterior</summary><div id="poiSm2Lista"></div></details></section>';
  host.classList.remove('hidden');
  host.querySelector('[data-sm2-actualizar]').onclick=()=>cargarBandejaSm2Prueba(host.querySelector('.sm2-bandeja-anterior').open);
  consultarLotesSm2(host.querySelector('[data-sm2-folios]'),null,cc,anio,false);
  if(cc!=='DAAS')return;
  const lista=$('poiSm2Lista'), anterior=lista.parentElement, datos=S.data, periodo=S.per,
    vigente=()=>turno===turnoBandejaSm2 && S.token===token && String(S.cc || S.sesion?.cc || '')===cc &&
      S.data===datos && S.per===periodo && lista.isConnected;
  api('sm2Prueba',{op:'consultar',cc}).then(j=>{
    if(!vigente() || !j.ok || !j.solicitud)return;
    anterior.hidden=false;anterior.open=abrirAnterior;
    anterior.querySelector('summary').textContent='Folio piloto anterior: '+j.solicitud.folio;
    const s=j.solicitud;
    const hist=j.historial || [{evento:'ENVIADA',actor:s.solicitante,fecha:s.fecha_envio}];
    const puedeAtender=rol==='SEC_UPO' && j.puede_atender===true;
    const esObservada=rol==='UNIDAD' && s.estado==='OBSERVADA';
    const puedeReenviar=esObservada && j.puede_reenviar===true && j.subsanacion_meta===true;
    lista.innerHTML='<p><strong>'+esc(etiquetaSm2Prueba(s))+'</strong> · Junio 2027. No modifica la programación vigente.</p>'+
      '<p>AOI00171700169 · Acción 0089.1.2 · PMIAP, etapa 2</p>'+
      '<p>Junio: '+esc(s.meta_vigente)+' → '+esc(s.meta_propuesta)+' · Anual: '+esc(s.anual_vigente)+' → '+esc(s.anual_propuesta)+'</p>'+
      '<p><strong>Sustento:</strong> '+esc(s.sustento)+'</p><h3>Historial de la solicitud</h3><ol>'+
      hist.map(h=>'<li><strong>'+esc(eventoSm2Prueba[h.evento] || 'Movimiento')+'</strong> · '+esc(h.actor)+' · '+esc(fechaSm2Prueba(h.fecha))+
        ' (Lima)'+(h.comentario?'<p>'+esc(h.comentario)+'</p>':'')+
        (h.cambio_meta?'<p><strong>Meta corregida:</strong> junio '+esc(h.cambio_meta.mes_anterior)+' → '+esc(h.cambio_meta.mes_nuevo)+
          ' · Anual '+esc(h.cambio_meta.anual_anterior)+' → '+esc(h.cambio_meta.anual_nuevo)+'</p>':'')+
        (h.sustento_anterior?'<p><strong>Sustento anterior:</strong> '+esc(h.sustento_anterior)+'</p>':'')+'</li>').join('')+'</ol>'+
      (esObservada && !puedeReenviar && !j.subsanacion_meta?'<p class="hint">La subsanación de metas requiere activar la nueva migración SM2.</p>':'')+
      (puedeAtender || puedeReenviar ?
        '<form id="sm2AtencionForm">'+(puedeReenviar?
          '<h3>Subsanar reprogramación física</h3><label for="sm2MetaCorregida">Meta propuesta de junio</label>'+
          '<input class="inp" id="sm2MetaCorregida" name="meta" type="text" inputmode="decimal" maxlength="12" required value="'+esc(s.meta_propuesta)+'">'+
          '<p class="hint" id="sm2MetaAnual" aria-live="polite"></p>':'')+'<label for="sm2AtencionTexto">'+(puedeAtender?'Comentario (obligatorio para observar)':'Sustento corregido')+
        '</label><textarea id="sm2AtencionTexto" class="inp" maxlength="2500" name="comentario"'+(puedeReenviar?' required':'')+'></textarea>'+
        '<p class="hint">'+(puedeReenviar?'Solo se puede ajustar junio en este folio. Los demás meses y la meta vigente no cambian.':
          'Dar conformidad técnica no aprueba ni aplica el cambio a la programación vigente.')+'</p><div class="acts">'+
        (puedeReenviar?'<button type="submit" class="btn" value="reenviar">Reenviar a UPO</button>':
          '<button type="submit" class="btn sec" value="observar">Observar</button>'+
          '<button type="submit" class="btn" value="conformar">Dar conformidad técnica</button>')+
        '</div><p role="status" class="msg"></p></form>':'');
    const f=$('sm2AtencionForm');
    if(!f)return;
    if(puedeReenviar){
      f.elements.comentario.value=s.sustento;
      const estimar=()=>{
        const m=POIMat.monto(f.elements.meta.value);
        const anual=m===null||m>999999999.99?null:(Math.round(Number(s.anual_vigente)*100)-
          Math.round(Number(s.meta_vigente)*100)+Math.round(m*100))/100;
        $('sm2MetaAnual').textContent='Meta anual propuesta: '+(anual===null?'—':String(anual));
      };
      f.elements.meta.addEventListener('input',estimar);
      estimar();
    }
    f.onsubmit=async e=>{
      e.preventDefault(); if(!vigente() || f.dataset.enCurso)return;
      const op=e.submitter?.value;
      if(!(puedeAtender && ['observar','conformar'].includes(op)) && !(puedeReenviar && op==='reenviar'))return;
      const comentario=f.elements.comentario.value.trim(), msg=f.querySelector('[role=status]');
      if(op!=='conformar' && !comentario){msg.textContent=op==='observar'?'Indica el motivo de la observación.':'Indica el sustento corregido.';f.elements.comentario.focus();return;}
      const meta=op==='reenviar'?POIMat.monto(f.elements.meta.value):null;
      if(op==='reenviar'){
        if(meta===null || meta>999999999.99 || meta===Number(s.meta_vigente)){
          msg.textContent='Ingresa una meta distinta de la vigente, no negativa y con hasta dos decimales.';f.elements.meta.focus();return;
        }
        if(meta===Number(s.meta_propuesta) && comentario===String(s.sustento).trim()){
          msg.textContent='Corrige la meta propuesta o el sustento antes de reenviar.';return;
        }
      }
      const confirma={observar:'¿Devolver el folio a la unidad con esta observación?',conformar:'¿Registrar la conformidad técnica? No se aplicará la reprogramación.',reenviar:'¿Reenviar el mismo folio a revisión de UPO?'};
      if(!window.confirm(confirma[op]))return;
      f.dataset.enCurso='1';
      const botones=Array.from(f.querySelectorAll('button'));botones.forEach(b=>b.disabled=true);
      try{
        const r=await api('sm2Prueba',{op,cc:'DAAS',folio:s.folio,version:s.version,comentario,...(op==='reenviar'?{meta}: {})});
        if(!vigente())return;
        if(r.ok && r.solicitud){cargarBandejaSm2Prueba(true);return;}
        msg.textContent=r.error || 'No se pudo confirmar el cambio. Actualiza y verifica el historial.';
      }catch(err){if(vigente())msg.textContent='No se pudo confirmar el cambio. Actualiza y verifica el historial.';}
      finally{if(vigente()){delete f.dataset.enCurso;botones.forEach(b=>b.disabled=false);}}
    };
  }).catch(()=>{if(vigente())anterior.hidden=true;});
}
