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
        n.key='tar:'+a.id_ao+':'+c; n.ao=a.id_ao; n.codigo=c; n.propio=si(t.propio);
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
  function validar(n,val,modalidad,fecha,anio,inicio,fin) {
    var hoy=/^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha || '');
    if(!hoy || !Number.isFinite(Date.parse(fecha+'T00:00:00Z')) || Number(hoy[1])!==Number(anio) || +hoy[2]<1 || +hoy[2]>12 || +hoy[3]<inicio || +hoy[3]>fin || new Date(fecha+'T00:00:00Z').toISOString().slice(0,10)!==fecha) return 'Fecha fuera de la ventana de simulación o del año de programación.';
    if(!n || n.automatico || !completo(n.valores) || n.acum==null) return 'La fila no tiene meta directa completa y regla de acumulación verificable.';
    if(val.some(function(v){return v===null;})) return 'Ingresa valores no negativos, con máximo dos decimales.';
    if(val.some(function(v,i){return i < +hoy[2]-1 && cent(v)!==cent(n.valores[i]);})) return 'Los meses anteriores no pueden cambiar.';
    if(val.every(function(v,i){return cent(v)===cent(n.valores[i]);})) return 'No hay cambios respecto de la meta vigente.';
    if(modalidad==='traslado' && (cent(anual(val,n.acum))!==cent(n.anual) ||
      !val.some(function(v,i){return cent(v)>cent(n.valores[i]);}) || !val.some(function(v,i){return cent(v)<cent(n.valores[i]);}) ||
      cent(anual(val,true))!==cent(anual(n.valores,true)))) return 'Un traslado requiere disminución y aumento en distintos meses y debe conservar la cantidad trasladada y la meta anual.';
    return '';
  }
  return {meses:meses,arbol:arbol,calcular:calcular,lista:lista,proponer:proponer,validar:validar,monto:monto,anual:anual,completo:completo,ruta:ruta};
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
function pintarMatrizPa2(slot,x,aos,y) {
  if(!aos.length){slot.textContent='No hay secuencias en el PA2.';return;}
  var modelo=POIMat.calcular(POIMat.arbol(x,aos,S.data.tareas,y,YS[0]));
  var mesActual=Number(matHoy().slice(0,4))===Number(y)?Number(matHoy().slice(5,7))-1:0;
  var vinculos=new Map();
  var clave=function(id,c){return id+'|'+String(c || '').split('.').map(POIMat.ruta).join('.');};
  (S.data.plan || []).filter(function(v){return v.estado==='OK';}).forEach(function(v){
    var k=clave(v.id_ao,v.codigo), info=vinculos.get(k) || {pg:new Set(),pei:new Set()};
    if(v.numero) info.pg.add(v.numero);
    if(v.pei) info.pei.add(v.aei || 'Sí');
    vinculos.set(k,info);
  });
  function filas(n,l,p) {
    var info=vinculos.get(clave(n.ao,n.codigo));
    var tags=n.tipo==='Acción' && info ? (info.pei.size?'<span class="mat-tag" title="'+esc('Contribución PEI: '+Array.from(info.pei).join(', '))+'">PEI</span>':'')+
      (info.pg.size?'<span class="mat-tag" title="'+esc('Intervención del Plan de Gestión: '+Array.from(info.pg).join(', '))+'">PG</span>':'') : '';
    var acceso=l===0 && modelo.ficha?'<button class="mat-btn" type="button" data-mat-ficha>Ver ficha</button>':'';
    return '<tr data-mat-path="'+p+'" class="mat-n'+Math.min(l,3)+'"><th scope="row"><div class="mat-nivel" style="--nivel:'+Math.min(l,4)+'">'+
      (n.hijos.length?'<button class="mat-abrir" type="button" aria-label="'+esc('Plegar '+n.tipo+' '+n.id)+'" aria-expanded="true" data-mat-toggle="'+p+'">−</button>':'<span class="mat-punto" aria-hidden="true">•</span>')+
      '<div><small>'+esc(n.tipo+' '+n.id)+'</small><b>'+esc(n.nombre || 'Sin denominación')+'</b>'+
      (l===0 && n.unidad?'<small>'+esc(n.unidad)+'</small>':'')+tags+acceso+'</div></div></th>'+
      '<td>'+esc(n.um || '—')+'</td><td>'+ (n.contribuye==null?'—':n.contribuye?'SÍ':'NO')+'</td><td><span class="mat-metodo" title="'+esc(n.detalle || n.metodo)+'">'+esc(n.metodo)+'</span></td>'+
      n.valores.map(function(v,i){return '<td class="mat-num'+(i===mesActual?' mat-mes':'')+'">'+numeroMat(v)+'</td>';}).join('')+
      '<td class="mat-num" title="'+(n.acum==null?'Acumulación no informada':n.acum?'Suma de los meses':'Mayor valor mensual')+'"><b>'+numeroMat(n.anual)+'</b></td></tr>'+
      n.hijos.map(function(t,i){return filas(t,l+1,p+'/'+i);}).join('');
  }
  slot.innerHTML='<div class="mat-desborde" role="region" tabindex="0" aria-label="Programación física PA2, solo lectura"><table class="mat-tabla"><thead><tr><th scope="col">Nivel y descripción</th><th scope="col">UM</th><th scope="col">Contribuye</th><th scope="col">Método</th>'+
    POIMat.meses.map(function(m,i){return '<th scope="col" class="'+(i===mesActual?'mat-mes':'')+'">'+m+'</th>';}).join('')+
    '<th scope="col">Anual</th></tr></thead><tbody>'+filas(modelo,0,'0')+'</tbody></table></div>';
  var cerrados=new Set();
  slot.onclick=function(e){
    var b=e.target.closest('[data-mat-toggle]');
    if(b){
      var p=b.dataset.matToggle, abierto=cerrados.has(p);
      if(abierto) cerrados.delete(p); else cerrados.add(p);
      b.setAttribute('aria-expanded',String(abierto));
      b.setAttribute('aria-label',b.getAttribute('aria-label').replace(/^\S+/,abierto?'Plegar':'Desplegar'));b.textContent=abierto?'−':'+';
      slot.querySelectorAll('[data-mat-path]').forEach(function(t){t.hidden=Array.from(cerrados).some(function(k){return t.dataset.matPath.startsWith(k+'/');});});
    } else if(e.target.closest('[data-mat-ficha]')){
      var area=$('aoi-'+modelo.id), pa1=area?.querySelector('details.pa1d');
      if(pa1){var full=area.querySelector('details.pa2d.full'); if(full)pa3Full(full,false); pa1.open=true;}
      var ficha=$('ao-'+modelo.ficha);
      if(ficha){var cuerpo=ficha.querySelector('.ao-b'); if(cuerpo?.classList.contains('hidden')) ficha.querySelector('.ao-h').click();
        ficha.scrollIntoView({block:'start'});}
    }
  };
}

function pintarSm2() {
  var box=$('tSm2'), anio=YS[0], ambito=String(S.cc || S.sesion.cc || ''), hoy=matHoy();
  var scope=String(S.sesion.usuario || S.sesion.cc || S.sesion.rol)+'|'+ambito+'|'+anio;
  if(!S.sm2 || S.sm2.scope!==scope) S.sm2={scope:scope,fecha:hoy,inicio:20,fin:25};
  var st=S.sm2;
  var aos=S.data.aos || [], grupos=new Map();
  aos.forEach(function(a){var k=a.aoi || a.id_ao; if(!grupos.has(k))grupos.set(k,[]); grupos.get(k).push(a);});
  box.innerHTML='<section class="panel sm2-panel"><div class="sm2-cab"><div><h2>Reprogramación física · SM2</h2><p class="sub">Simulación de una propuesta para '+esc(anio)+'. La programación vigente no se modifica.</p></div><span class="mat-tag">Copia de prueba</span></div>'+
    '<p class="sm2-aviso">Esta copia no tiene servicio de solicitudes SM2. Puedes simular y descargar el sustento, pero no remitir ni aprobar. La aplicación de cambios requiere validación de la UOP y una versión aprobada. No altera cortes, ejecuciones ni presupuesto.</p>'+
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
      '</select></div><div><label for="sm2-modalidad">Modalidad</label><select class="inp" id="sm2-modalidad"><option value="ajuste">Ajustar metas (puede variar el anual)</option><option value="traslado">Adelantar o postergar (conserva el anual)</option></select></div></div>'+
      (elegibles.length?'':'<p class="hint">No hay filas con unidad, meta y acumulación completas que permitan simular.</p>')+'<div id="sm2-edicion"></div>';
    var nv=$('sm2-nivel');
    if(elegibles.some(function(n){return n.key===st.key;}))nv.value=st.key;
    nv.onchange=editar; editar();
    function editar(){
      var out=$('sm2-edicion'), n=elegibles.find(function(n){return n.key===nv.value;}); st.key=nv.value;
      if(!n){out.replaceChildren();return;}
      var f=/^(\d{4})-(\d{2})-(\d{2})$/.exec(st.fecha || '');
      var abierta=f && +f[1]===+anio && st.inicio>=1 && st.fin<=31 && st.inicio<=st.fin && +f[3]>=st.inicio && +f[3]<=st.fin && S.periodo?.estado!=='CERRADO';
      var encabezado=POIMat.meses.map(function(m){return '<th scope="col">'+m+'</th>';}).join('');
      out.innerHTML='<p class="hint">'+(abierta?'Ventana simulada abierta. Meses anteriores bloqueados.':'Solo consulta: elige una fecha dentro de la ventana del año y un periodo abierto.')+'</p>'+
        '<div class="mat-desborde"><table class="mat-tabla sm2-val"><thead><tr><th scope="col">Meta de '+esc(n.id)+'</th>'+encabezado+'<th scope="col">Anual</th></tr></thead><tbody>'+
        '<tr><th scope="row">Vigente</th>'+n.valores.map(function(v){return '<td class="mat-num">'+numeroMat(v)+'</td>';}).join('')+'<td class="mat-num">'+numeroMat(n.anual)+'</td></tr>'+
        '<tr><th scope="row">Propuesta</th>'+n.valores.map(function(v,i){var bloqueado=!abierta || i < +f[2]-1;
          return '<td><input class="inp sm2-mes" aria-label="Meta propuesta de '+POIMat.meses[i]+'" inputmode="decimal" value="'+esc(v)+'"'+(bloqueado?' readonly':'')+'></td>';}).join('')+'<td class="mat-num" id="sm2-anual">'+numeroMat(n.anual)+'</td></tr>'+
        '<tr><th scope="row">Variación</th>'+n.valores.map(function(){return '<td class="mat-num sm2-dif">0</td>';}).join('')+'<td class="mat-num" id="sm2-da">0</td></tr></tbody></table></div>'+
        '<label for="sm2-sustento">Sustento de la propuesta</label><textarea class="inp" id="sm2-sustento" maxlength="2500" placeholder="Explica qué cambia y por qué."'+(abierta?'':' readonly')+'></textarea>'+
        '<div class="acts"><button class="btn" type="button" id="sm2-preview" '+(abierta?'':'disabled')+'>Ver impacto</button> <button class="btn sec" type="button" id="sm2-exportar" disabled>Descargar simulación</button></div>'+
        '<p id="sm2-mensaje" role="status"></p><div id="sm2-impacto"></div>';
      var ins=Array.from(out.querySelectorAll('.sm2-mes')), ds=Array.from(out.querySelectorAll('.sm2-dif'));
      var reporte=null, boton=$('sm2-exportar'), sust=$('sm2-sustento'), modo=$('sm2-modalidad');
      function valores(){return ins.map(function(i){return POIMat.monto(i.value);});}
      function refrescar(){
        var v=valores(), anual=POIMat.anual(v,n.acum);
        $('sm2-anual').textContent=numeroMat(anual); $('sm2-da').textContent=numeroMat(anual===null?null:r2(anual-n.anual));
        v.forEach(function(q,i){ds[i].textContent=numeroMat(q===null?null:r2(q-n.valores[i]));});
        reporte=null; boton.disabled=true; $('sm2-impacto').replaceChildren(); $('sm2-mensaje').textContent='';
      }
      ins.forEach(function(i){i.oninput=refrescar;}); sust.oninput=refrescar; modo.onchange=refrescar;
      $('sm2-preview').onclick=function(){
        var v=valores(), err=POIMat.validar(n,v,modo.value,st.fecha,anio,st.inicio,st.fin);
        if(!abierta || err || !sust.value.trim()){$('sm2-mensaje').textContent=err || 'Escribe el sustento antes de continuar.';return;}
        var despues=POIMat.lista(POIMat.proponer(raiz,n.key,v)), cambios=[];
        rows.forEach(function(q,i){var z=despues[i]; if(q.valores.some(function(m,j){return m!==z.valores[j];})) cambios.push({nivel:q.tipo,codigo:q.id,nombre:q.nombre,um:q.um,antes:q.valores,propuesta:z.valores,totalAntes:q.anual,totalPropuesta:z.anual});});
        var finAntes=n.tipo==='Secuencia' && (S.data.recursos || []).some(function(r){return r.id_ao===n.ao && !r.eliminar && !r.demanda;}) ? sum12(finMes(n.ao)) : null;
        var a1=POIMat.anual(v,n.acum);
        var costo=finAntes===null || n.anual<=0 || a1<=0 ? null : {antes:finAntes/n.anual,propuesta:finAntes/a1};
        $('sm2-mensaje').textContent='Simulación lista. No se aplicó ningún cambio.';
        $('sm2-impacto').innerHTML='<h3>Impacto físico · metas por mes</h3><div class="mat-desborde"><table class="mat-tabla sm2-val"><thead><tr><th scope="col">Nivel y escenario</th>'+encabezado+'<th scope="col">Anual</th></tr></thead><tbody>'+
          cambios.map(function(c){return ['antes','propuesta'].map(function(k){return '<tr><th scope="row">'+esc(c.nivel+' '+c.codigo+(k==='antes'?' · Vigente':' · Propuesta'))+'</th>'+c[k].map(function(q){return '<td class="mat-num">'+numeroMat(q)+'</td>';}).join('')+'<td class="mat-num">'+numeroMat(k==='antes'?c.totalAntes:c.totalPropuesta)+'</td></tr>';}).join('');}).join('')+
          '</tbody></table></div><p class="hint">'+(cambios.length===1?'El ajuste no cambia las metas superiores.':'Se recalcularon únicamente los niveles superiores con método de suma validado.')+'</p>'+
          '<p class="sm2-aviso">'+(costo?'Costo medio PA3 de la secuencia (referencial): S/ '+fmtS(costo.antes)+' → S/ '+fmtS(costo.propuesta)+'. '+(costo.propuesta>costo.antes*1.2?'Alerta: incremento superior al 20 %. ':''):
            finAntes>0 && a1===0?'Alerta: la secuencia conserva presupuesto PA3 con meta física anual cero. ':
            'No hay base financiera validada para estimar el costo unitario de este nivel. ')+'La programación financiera no cambia. Presupuesto debe revisar cualquier impacto.</p>';
        reporte={tipo:'SIMULACION_SM2_NO_REMITIDA',anio:anio,actividad:st.act,centroCosto:ambito,fechaSimulada:st.fecha,modalidad:modo.value,sustento:sust.value.trim(),cambios:cambios,financiero:{pa3:finAntes,costoMedio:costo,modificaPresupuesto:false}};
        boton.disabled=false;
      };
      boton.onclick=function(){
        if(!reporte)return;
        var u=URL.createObjectURL(new Blob([JSON.stringify(reporte,null,2)],{type:'application/json'}));
        var a=document.createElement('a');a.href=u;a.download='Simulacion-SM2-'+String(reporte.actividad).replace(/[^a-z0-9_-]/gi,'-')+'.json';a.click();
        setTimeout(function(){URL.revokeObjectURL(u);},1000);
      };
    }
  }
  act.onchange=detalle;
  $('sm2-fecha').onchange=function(){st.fecha=this.value;detalle();};
  [['sm2-desde','inicio'],['sm2-hasta','fin']].forEach(function(z){$(z[0]).onchange=function(){st[z[1]]=Number(this.value);detalle();};});
  detalle();
}
