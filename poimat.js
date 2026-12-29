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
  function comparacion(base, key, v) {
    var avisos=[];
    function recorrer(n) {
      var hijos=n.hijos.map(recorrer), antes=n.valores, despues=antes, afectado=false;
      if(n.key===key && v){
        despues=v;
        afectado=antes.some(function(x,i){return x!==v[i];});
      } else if (!n.propio && hijos.some(function(h){return h.afectado;})){
        var aplicables=n.tipo==='Actividad'
          ? (hijos.some(function(h){return si(h.n.representativa);}) ? hijos.filter(function(h){return si(h.n.representativa);}) : hijos)
          : hijos.filter(function(h){return h.n.contribuye && !h.n.huerfano;});
        if(aplicables.some(function(h){return h.afectado;})){
          var unidad=um(n.um);
          if(!unidad || aplicables.some(function(h){return um(h.n.um)!==unidad || !completo(h.antes) || !completo(h.despues) || h.bloqueado;})){
            avisos.push('No se recalculó '+n.tipo+' '+n.id+': faltan metas completas o unidades de medida compatibles.');
            return {n:n,hijos:hijos,antes:antes,despues:despues,afectado:true,bloqueado:true};
          }
          antes=sumas(aplicables.map(function(h){return {valores:h.antes};}));
          despues=sumas(aplicables.map(function(h){return {valores:h.despues};}));
          afectado=antes.some(function(x,i){return x!==despues[i];});
          if(n.valores.some(function(x,i){return x!==antes[i];})){
            avisos.push('La programación comparativa de '+n.tipo+' '+n.id+' se calculó a partir de sus niveles contribuyentes; puede diferir del valor registrado en PA2.');
          }
        }
      }
      return {n:n,hijos:hijos,antes:antes,despues:despues,afectado:afectado};
    }
    return {raiz:recorrer(base),avisos:avisos};
  }
  function mesEditable(fecha,anio,inicio,fin,cerrado) {
    var f=/^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha || '');
    var d=f && new Date(fecha+'T00:00:00Z');
    if(cerrado || !f || !Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==fecha ||
       Number(f[1])!==Number(anio) || !Number.isInteger(inicio) || !Number.isInteger(fin) ||
       inicio<1 || fin>31 || inicio>fin || +f[3]<inicio || +f[3]>fin) return -1;
    return +f[2]-1;
  }
  function validar(n,val,fecha,anio,inicio,fin,cerrado) {
    var mes=mesEditable(fecha,anio,inicio,fin,cerrado);
    if(mes<0) return 'Fecha fuera de la ventana de simulación, año incorrecto o periodo cerrado.';
    if(!n || n.automatico || !Array.isArray(n.valores) || n.valores.length!==12 || !completo(n.valores) || n.acum==null) return 'La fila no tiene meta directa completa y regla de acumulación verificable.';
    if(!Array.isArray(val) || val.length!==12 || val.some(function(v){return typeof v!=='number' || monto(v)===null;})) return 'Ingresa valores no negativos, con máximo dos decimales.';
    if(val.some(function(v,i){return i!==mes && v!==n.valores[i];})) return 'Solo se puede modificar la meta del mes en que se abrió la ventana.';
    if(cent(val[mes])===cent(n.valores[mes])) return 'No hay cambios respecto de la meta vigente.';
    return '';
  }
  return {meses:meses,arbol:arbol,calcular:calcular,comparacion:comparacion,lista:lista,proponer:proponer,validar:validar,mesEditable:mesEditable,monto:monto,anual:anual,completo:completo,ruta:ruta,um:um};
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
function anexoSm2(base,cc,anio,opciones){
  const {key,v,mes,input}=opciones || {};
  const cmp=POIMat.comparacion(base,key,v);
  function marca(v){return v==null||v===''?'—':(/^(si|sí|true|1|x)$/i.test(String(v).trim())?'Sí':'No');}
  function filas(r,prof){
    const n=r.n, clase='sm2-n'+Math.min(prof,3);
    function celdas(vector,prop){
      return vector.map((q,i)=>{
        const edit=prop && input && n.key===key && i===mes;
        const cambio=prop && r.antes[i]!==q && q!==null;
        const bloqueado=prop && input && n.key===key && i!==mes;
        return '<td data-sm2-mes="'+i+'" class="mat-num'+(cambio?' sm2-cambio':'')+(bloqueado?' sm2-fijo':'')+'">'+
          (edit?'<input class="inp sm2-mes" aria-label="Meta propuesta de '+POIMat.meses[i]+'" inputmode="decimal" value="'+esc(q??'')+'">':numeroMat(q))+'</td>';
      }).join('')+'<td class="mat-num sm2-total">'+numeroMat(POIMat.anual(vector,n.acum))+'</td>';
    }
    return '<tr class="'+clase+'" data-sm2-nivel="'+esc(n.id)+'" data-sm2-tipo="'+esc(n.tipo)+'"><th scope="rowgroup" rowspan="2" class="sm2-jerarquia">'+
      '<small>'+esc(n.tipo+' '+n.id)+'</small><b>'+esc(n.nombre||'Sin denominación')+'</b></th>'+
      '<td rowspan="2">'+marca(n.representativa)+'</td><td rowspan="2">'+marca(n.acum)+'</td><td rowspan="2">'+esc(n.um||'—')+'</td>'+
      '<th scope="row">Programación</th>'+celdas(r.antes,false)+'</tr>'+
      '<tr class="'+clase+' sm2-propuesta" data-sm2-nivel="'+esc(n.id)+'" data-sm2-tipo="'+esc(n.tipo)+'"><th scope="row">Reprogramación</th>'+celdas(r.despues,true)+'</tr>'+
      r.hijos.map(h=>filas(h,prof+1)).join('');
  }
  return '<div class="sm2-anexo"><div class="sm2-titulo">ANEXO SM2: REPROGRAMACIÓN FÍSICA</div>'+
    '<p class="sm2-centro"><strong>Centro de costo:</strong> '+esc(cc||base.unidad||'—')+' · <strong>Año:</strong> '+esc(anio)+'</p>'+
    '<div class="mat-desborde" role="region" tabindex="0" aria-label="Anexo SM2: programación y reprogramación por mes">'+
    '<table class="sm2-anexo-tabla"><thead><tr><th scope="col" rowspan="2">Actividad / Secuencias / Tareas / Acciones</th>'+
    '<th scope="col" rowspan="2" title="Representatividad registrada en PA2">Repr.</th><th scope="col" rowspan="2" title="Meta acumulable">Acum.</th>'+
    '<th scope="col" rowspan="2">Unidad de medida</th><th scope="col" rowspan="2">Tipo de medida</th>'+
    '<th scope="colgroup" colspan="13">Programación y reprogramación física</th></tr><tr>'+
    POIMat.meses.map((m,i)=>'<th scope="col"'+(i===mes?' class="sm2-mes-foco"':'')+'>'+m+'</th>').join('')+
    '<th scope="col">Total</th></tr></thead><tbody>'+filas(cmp.raiz,0)+'</tbody></table></div>'+
    '<p class="hint">Repr.: representatividad registrada en PA2. Acum.: meta acumulable. Las metas superiores se calculan solo con los niveles que contribuyen y tienen unidades compatibles. Las celdas resaltadas muestran cambios. «—» indica un dato no disponible.</p>'+
    (cmp.avisos.length?'<ul class="sm2-anexo-avisos">'+cmp.avisos.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>':'')+'</div>';
}
const turnosAnexoSm2=new WeakMap();
async function mostrarFolioAnexoSm2(host,base,cc,anio,soloConforme){
  if(!ambitoFolioSm2(base,cc,anio))return;
  const token=S.token, ambito=S.cc, datos=S.data;
  const turno=(turnosAnexoSm2.get(host)||0)+1;turnosAnexoSm2.set(host,turno);
  const vigente=()=>host.isConnected && S.token===token && S.cc===ambito && S.data===datos && turnosAnexoSm2.get(host)===turno;
  host.textContent='Consultando el folio SM2…';
  try{
    const j=await api('sm2Prueba',{op:'consultar',cc:casoSm2.cc});
    if(!vigente())return;
    const s=j.ok && j.solicitud;
    if(!s){host.textContent=j.ok?'No hay un folio SM2 remitido para esta actividad.':'No se pudo consultar el servicio SM2 de prueba.';return;}
    if(soloConforme && s.estado!=='CONFORME'){host.textContent='La simulación estará disponible aquí cuando UPO registre la conformidad técnica.';return;}
    const datosFolio=resolverFolioSm2(base,s);
    if(!datosFolio){host.textContent='La base vigente no coincide con la versión del folio. Revisa el historial en Bandeja.';return;}
    const anexo=anexoSm2(base,cc,anio,{key:datosFolio.n.key,v:datosFolio.v,mes:casoSm2.mes});
    host.innerHTML='<p class="sm2-aviso"><strong>'+esc(s.folio)+'</strong> · '+esc(etiquetaSm2Prueba(s))+
      '. Simulación de solo lectura; no modifica la programación vigente.</p>'+anexo+
      '<p><strong>Sustento del folio:</strong> '+esc(s.sustento)+'</p>'+
      '<button class="btn sec sm" type="button" data-sm2-exportar-folio>Descargar Anexo SM2 del folio</button>';
    host.querySelector('[data-sm2-exportar-folio]').onclick=()=>{
      if(vigente())descargarFormatoPoi('SM2',s.folio,[
        ['Folio',s.folio],['Estado',etiquetaSm2Prueba(s)+' · prueba, sin aplicación al POI vigente'],
        ['Sustento',s.sustento]
      ],null,anexo);
    };
  }catch(e){if(vigente())host.textContent='No se pudo consultar el folio SM2.';}
}
function pintarSm2() {
  var box=$('tSm2'), anio=YS[0], ambito=String(S.cc || S.sesion.cc || ''), hoy=matHoy();
  var scope=String(S.sesion.usuario || S.sesion.cc || S.sesion.rol)+'|'+ambito+'|'+anio;
  if(!S.sm2 || S.sm2.scope!==scope) S.sm2={scope:scope,fecha:hoy,inicio:20,fin:25,borradores:new Map()};
  var st=S.sm2;
  if(!st.borradores)st.borradores=new Map();
  var aos=S.data.aos || [], grupos=new Map();
  aos.forEach(function(a){var k=a.aoi || a.id_ao; if(!grupos.has(k))grupos.set(k,[]); grupos.get(k).push(a);});
  box.innerHTML='<section class="panel sm2-panel"><div class="sm2-cab"><div><h2>Reprogramación física · SM2</h2><p class="sub">Simulación de una propuesta para '+esc(anio)+'. La programación vigente no se modifica.</p></div><span class="mat-tag">Copia de prueba</span></div>'+
    '<p class="sm2-aviso">En esta copia de prueba puedes guardar un borrador temporal o descargar el formato. El borrador se pierde al recargar la página o al cambiar de sesión o ámbito. <span id="sm2-sin-envio">El envío de prueba solo está disponible para el caso DAAS de junio de 2027, si se habilitó en la base de pruebas.</span> La aplicación de cambios requiere validación de la UOP y una versión aprobada. No altera cortes, ejecuciones ni presupuesto.</p>'+
    (S.periodo?.estado==='CERRADO'?'<p class="sm2-aviso">Periodo cerrado: solo consulta.</p>':'')+
    '<div class="sm2-campos"><div><label for="sm2-actividad">Actividad o inversión</label><select class="inp" id="sm2-actividad"><option value="">Elige una actividad…</option>'+
    Array.from(grupos).map(function(pair){return '<option value="'+esc(pair[0])+'">'+esc(pair[0]+' · '+(aoiDe(pair[0])?.nombre || pair[1][0].nombre_ao || 'Sin denominación'))+'</option>';}).join('')+
    '</select></div><div><label for="sm2-fecha">Fecha simulada (Lima)</label><input class="inp" type="date" id="sm2-fecha" value="'+esc(st.fecha)+'" min="'+esc(anio)+'-01-01" max="'+esc(anio)+'-12-31"></div>'+
    '<div><label>Ventana simulada</label><div class="sm2-rango"><input class="inp" type="number" min="1" max="31" id="sm2-desde" aria-label="Día de inicio de la ventana" value="'+st.inicio+'"><span>a</span><input class="inp" type="number" min="1" max="31" id="sm2-hasta" aria-label="Día de fin de la ventana" value="'+st.fin+'"></div><small>Predeterminada: días 20–25 de cada mes.</small></div></div>'+
    (grupos.size?'':'<p class="empty">No hay actividades cargadas en este ámbito. Si estás en OPP, selecciona un centro de costo arriba.</p>')+
    '<div id="sm2-detalle"></div></section>';
  var det=$('sm2-detalle'), act=$('sm2-actividad');
  if(grupos.has(st.act)) act.value=st.act;
  function detalle(){
    st.act=act.value;
    if(!grupos.has(st.act)){det.replaceChildren();return;}
    var raiz=POIMat.arbol(aoiDe(st.act),grupos.get(st.act),S.data.tareas,anio,anio);
    var base=POIMat.calcular(raiz), rows=POIMat.lista(base);
    var elegibles=rows.filter(function(n){return !n.automatico && n.anual!==null && !n.huerfano && n.um && /^Registro directo$|^Directo · Sin hijos/.test(n.metodo);});
    det.innerHTML='<div class="sm2-campos sm2-campos-2"><div><label for="sm2-nivel">Nivel con meta directa</label><select class="inp" id="sm2-nivel"><option value="">Selecciona el nivel…</option>'+
      elegibles.map(function(n){return '<option value="'+esc(n.key)+'">'+esc(n.tipo+' '+n.id+' · '+(n.nombre || 'Sin denominación'))+'</option>';}).join('')+
      '</select></div><div><p class="hint">Ajuste de meta mensual. El total anual se recalcula según la regla de acumulación.</p></div></div>'+
      (elegibles.length?'':'<p class="hint">No hay filas con unidad, meta y acumulación completas que permitan simular.</p>')+'<div id="sm2-edicion"></div>'+
      (ambitoFolioSm2(base,ambito,anio)?'<details class="sm2-anexo-folio" id="sm2-ver-folio"><summary>Ver folio remitido y meta reprogramada</summary><div role="status" class="sm2-carga"></div></details>':'');
    const d=$('sm2-ver-folio');
    if(d)d.ontoggle=()=>{if(d.open)mostrarFolioAnexoSm2(d.lastElementChild,base,ambito,anio,false);};
    var nv=$('sm2-nivel');
    if(elegibles.some(function(n){return n.key===st.key;}))nv.value=st.key;
    nv.onchange=editar; editar();
    function editar(){
      var out=$('sm2-edicion'), n=elegibles.find(function(n){return n.key===nv.value;}); st.key=nv.value;
      if(!n){out.innerHTML=anexoSm2(base,ambito,anio);return;}
      var cerrado=S.periodo?.estado==='CERRADO', permitido=!(typeof perfilConsultaPoi==='function' && perfilConsultaPoi());
      var mes=POIMat.mesEditable(st.fecha,anio,st.inicio,st.fin,cerrado || !permitido), abierta=mes>=0;
      out.innerHTML='<p class="hint">'+(abierta?'Ventana simulada abierta. Solo es editable '+POIMat.meses[mes]+' en el nivel seleccionado.':'Solo consulta: elige una fecha dentro de la ventana del año y un periodo abierto.')+'</p>'+
        '<div id="sm2-matriz">'+anexoSm2(base,ambito,anio,{key:n.key,mes:mes,input:abierta})+'</div>'+
        '<label for="sm2-sustento">Sustento de la propuesta</label><textarea class="inp" id="sm2-sustento" maxlength="2500" placeholder="Explica qué cambia y por qué."'+(abierta?'':' readonly')+'></textarea>'+
        '<div class="acts"><button class="btn sec" type="button" id="sm2-preview" '+(abierta?'':'disabled')+'>Ver impacto</button></div>'+
        '<div class="poi-form-actions"><button class="btn sec" type="button" id="sm2-cancelar">Cancelar</button><button class="btn sec" type="button" id="sm2-exportar">Descargar formato</button><button class="btn sec" type="button" id="sm2-guardar" '+(abierta?'':'disabled')+'>Guardar borrador</button><button class="btn" type="button" id="sm2-enviar" disabled aria-describedby="sm2-sin-envio">Enviar a UPO</button></div>'+
        '<p id="sm2-mensaje" role="status"></p><div id="sm2-folio" role="status"></div><div id="sm2-impacto"></div>';
      var ins=Array.from(out.querySelectorAll('.sm2-mes'));
      var sust=$('sm2-sustento'), llave=JSON.stringify([st.act,n.key,mes]), anterior=st.borradores.get(llave);
      if(abierta&&anterior){ins[0].value=anterior.meta;sust.value=anterior.sustento;}
      var captura=()=>JSON.stringify([ins[0]?.value??'',sust.value]), guardado=captura();
      $('sm2-cancelar').onclick=function(){
        if(captura()!==guardado&&!window.confirm('¿Descartar los cambios que no guardaste?'))return;
        nv.value='';editar();nv.focus();
      };
      $('sm2-guardar').onclick=function(){
        if(!abierta||!ins[0])return;
        if(ins[0].value.trim()&&POIMat.monto(ins[0].value)===null){
          $('sm2-mensaje').textContent='Ingresa una meta no negativa con hasta dos decimales.';ins[0].focus();return;
        }
        st.borradores.set(llave,{meta:ins[0].value,sustento:sust.value});
        guardado=captura();$('sm2-mensaje').textContent='Borrador temporal guardado. Puedes retomarlo en esta misma sesión. Descarga el formato si necesitas conservar una copia.';
      };
      function valores(){return n.valores.map(function(v,i){return i===mes && ins[0] ? POIMat.monto(ins[0].value) : v;});}
      const enviar=$('sm2-enviar'), folio=$('sm2-folio'), token=S.token;
      const mismo=()=>enviar.isConnected && S.token===token;
      const piloto=S.sesion.rol==='UNIDAD' && ambito==='DAAS' && String(anio)==='2027' &&
        st.act===casoSm2.aoi && n.id===casoSm2.accion && mes===casoSm2.mes && st.fecha==='2027-06-22';
      const mostrarEnvio=x=>{folio.textContent=x.folio+' · '+etiquetaSm2Prueba(x)+' (prueba). Consulta el historial en Bandeja. Meta vigente sin cambios.';enviar.disabled=true;};
      if(piloto){
        folio.textContent='Comprobando si el envío de prueba está habilitado…';
        api('sm2Prueba',{op:'consultar'}).then(j=>{
          if(!mismo())return;
          if(j.ok && j.solicitud){mostrarEnvio(j.solicitud);return;}
          enviar.disabled=!(j.ok && j.habilitado);
          folio.textContent=enviar.disabled?'Envío no disponible para este caso en la base de pruebas.':'Caso de prueba habilitado: propone 35 para junio y registra el sustento.';
        }).catch(()=>{if(mismo())folio.textContent='No se pudo consultar el servicio de prueba.';});
        enviar.onclick=async function(){
          if(!mismo() || enviar.disabled)return;
          if(valores()[5]!==35 || !sust.value.trim()){
            folio.textContent='Para enviar la prueba, ingresa 35 como meta de junio y completa el sustento.';return;
          }
          if(!window.confirm('¿Enviar a revisión UPO la solicitud SM2 de prueba de DAAS? No se aplicará a la programación vigente.'))return;
          enviar.disabled=true;
          try{
            const j=await api('sm2Prueba',{op:'enviar',fecha:st.fecha,aoi:st.act,accion_sm2:n.id,meta:35,sustento:sust.value});
            if(!mismo())return;
            if(j.ok && j.solicitud) mostrarEnvio(j.solicitud);
            else {folio.textContent=j.error || 'No se pudo confirmar el envío.';enviar.disabled=false;}
          }catch(e){if(mismo()){folio.textContent='No se pudo confirmar el envío. Puedes volver a consultar o reintentar sin duplicar el folio.';enviar.disabled=false;}}
        };
      }

      function refrescar(){
        // Mantener el input existente (foco, selección y edición) al repintar el resto del anexo.
        const destino=$('sm2-matriz'), pos=destino.querySelector('.mat-desborde')?.scrollLeft || 0;
        const entrada=ins[0], activa=document.activeElement===entrada, inicio=entrada?.selectionStart, fin=entrada?.selectionEnd;
        const tmp=document.createElement('div'), v=valores();
        tmp.innerHTML=anexoSm2(base,ambito,anio,{key:n.key,v:POIMat.completo(v)?v:null,mes:mes,input:abierta});
        if(entrada)tmp.querySelector('.sm2-mes').replaceWith(entrada);
        destino.replaceChildren(tmp.firstChild);
        destino.querySelector('.mat-desborde').scrollLeft=pos;
        if(activa){entrada.focus({preventScroll:true});entrada.setSelectionRange(inicio,fin);}
        $('sm2-impacto').replaceChildren(); $('sm2-mensaje').textContent='';
      }
      ins.forEach(function(i){i.oninput=refrescar;}); sust.oninput=()=>{$('sm2-mensaje').textContent='';};refrescar();
      $('sm2-preview').onclick=function(){
        var v=valores(), err=POIMat.validar(n,v,st.fecha,anio,st.inicio,st.fin,cerrado || !permitido);
        if(!abierta || err || !sust.value.trim()){$('sm2-mensaje').textContent=err || 'Escribe el sustento antes de continuar.';return;}
        refrescar();
        var finAntes=n.tipo==='Secuencia' && (S.data.recursos || []).some(function(r){return r.id_ao===n.ao && !r.eliminar && !r.demanda;}) ? sum12(finMes(n.ao)) : null;
        var a1=POIMat.anual(v,n.acum);
        var costo=finAntes===null || n.anual<=0 || a1<=0 ? null : {antes:finAntes/n.anual,propuesta:finAntes/a1};
        $('sm2-mensaje').textContent='Simulación lista. No se aplicó ningún cambio.';
        $('sm2-impacto').innerHTML='<p class="sm2-aviso">'+(costo?'Costo medio PA3 de la secuencia (referencial): S/ '+fmtS(costo.antes)+' → S/ '+fmtS(costo.propuesta)+'. '+(costo.propuesta>costo.antes*1.2?'Alerta: incremento superior al 20 %. ':''):
            finAntes>0 && a1===0?'Alerta: la secuencia conserva presupuesto PA3 con meta física anual cero. ':
            'No hay base financiera validada para estimar el costo unitario de este nivel. ')+'La programación financiera no cambia. Presupuesto debe revisar cualquier impacto.</p>';
      };
      $('sm2-exportar').onclick=function(){
        const propuesta=valores();
        if(!POIMat.completo(propuesta)){$('sm2-mensaje').textContent='Ingresa una meta válida antes de descargar.';return;}
        descargarFormatoPoi('SM2',st.act+'-'+anio,[
          ['Estado','Simulación no remitida. No modifica la programación vigente.'],
          ['Año',anio],['Centro de costo',ambito],['Actividad',base.nombre],
          ['Nivel',n.tipo+' '+n.id+' · '+n.nombre],['Unidad de medida',n.um],
          ['Fecha simulada (Lima)',st.fecha],['Sustento',sust.value]
        ],null,anexoSm2(base,ambito,anio,{key:n.key,v:propuesta,mes:mes}));
      };
    }
  }
  act.onchange=detalle;
  $('sm2-fecha').onchange=function(){st.fecha=this.value;detalle();};
  [['sm2-desde','inicio'],['sm2-hasta','fin']].forEach(function(z){$(z[0]).onchange=function(){st[z[1]]=Number(this.value);detalle();};});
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
function cargarBandejaSm2Prueba(){
  const host=$('poiBandejaSm2Prueba'), rol=S.sesion?.rol, token=S.token, cc=S.cc;
  const turno=++turnoBandejaSm2;
  host.classList.add('hidden');host.replaceChildren();
  if(!S.data?.roles_v2 || !['ADMIN','UNIDAD','SEC_UPO','JEFE_OPP','JEFE_UPO'].includes(rol))return;
  const centros=S.data.centros || [];
  if(!centros.includes('DAAS') || (cc && cc!=='DAAS'))return;
  host.innerHTML='<section class="panel"><h2>'+ (rol==='UNIDAD'?'Mis solicitudes · SM2':'Bandeja UPO · solicitudes SM2')+
    '</h2><p class="sub">Caso de prueba · DAAS · Junio 2027. No modifica la programación vigente.</p>'+
    '<div class="acts"><button class="btn sec sm" type="button">Actualizar</button></div><div role="status" id="poiSm2Lista">Consultando…</div></section>';
  host.classList.remove('hidden');
  host.querySelector('button').onclick=cargarBandejaSm2Prueba;
  const lista=$('poiSm2Lista'), vigente=()=>turno===turnoBandejaSm2 && S.token===token && S.cc===cc && lista.isConnected;
  api('sm2Prueba',{op:'consultar',cc:'DAAS'}).then(j=>{
    if(!vigente())return;
    if(!j.ok){lista.textContent='El servicio de envío SM2 de prueba no está disponible.';return;}
    if(!j.solicitud){lista.textContent='Aún no hay una solicitud SM2 enviada para este caso.';return;}
    const s=j.solicitud;
    const hist=j.historial || [{evento:'ENVIADA',actor:s.solicitante,fecha:s.fecha_envio}];
    const puedeAtender=rol==='SEC_UPO' && j.puede_atender===true;
    const esObservada=rol==='UNIDAD' && s.estado==='OBSERVADA';
    const puedeReenviar=esObservada && j.puede_reenviar===true && j.subsanacion_meta===true;
    lista.innerHTML='<details open><summary><strong>'+esc(s.folio)+'</strong> · '+esc(etiquetaSm2Prueba(s))+' (prueba)</summary>'+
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
        '</div><p role="status" class="msg"></p></form>':'')+'</details>';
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
        if(r.ok && r.solicitud){cargarBandejaSm2Prueba();return;}
        msg.textContent=r.error || 'No se pudo confirmar el cambio. Actualiza y verifica el historial.';
      }catch(err){if(vigente())msg.textContent='No se pudo confirmar el cambio. Actualiza y verifica el historial.';}
      finally{if(vigente()){delete f.dataset.enCurso;botones.forEach(b=>b.disabled=false);}}
    };
  }).catch(()=>{if(vigente())lista.textContent='No se pudo consultar la bandeja de prueba.';});
}
