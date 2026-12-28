/* Reporte Gerencial: métricas de solo lectura, sin transformar faltantes en cero. */
'use strict';
var POIGerencial = (() => {
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre'];
  const numero=v=>typeof v==='number' && Number.isFinite(v) ? v : null;
  const razon=(a,b)=>numero(a)===null||numero(b)===null||b<=0?null:100*a/b;
  const valor=(s,k)=>s[k]===null ? null : numero(s[k]);
  const suma=(a,k)=>a.length&&a.every(x=>valor(x,k)!==null)?a.reduce((s,x)=>s+x[k],0):null;
  const moneda=v=>numero(v)===null?'—':'S/ '+new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
  const cantidad=(n,singular,plural)=>n+' '+(n===1?singular:plural);
  const porcentaje=v=>numero(v)===null?'—':new Intl.NumberFormat('es-PE',{maximumFractionDigits:1}).format(v)+' %';
  const fecha=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10).split('-').reverse().join('/'):'No informada';
  const hora=v=>v&&!isNaN(new Date(v).valueOf())?new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'}).format(new Date(v)):'No informada';
  function fisica(filas,mes){
    const validas=filas.filter(f=>f.estado==='VALIDADO');
    const medibles=validas.filter(f=>numero(f.meta)!==null&&f.meta>0&&numero(f.avance)!==null);
    const cumple=medibles.filter(f=>f.avance>=f.meta).length;
    const rezagos=medibles.filter(f=>f.avance<f.meta).map(f=>({...f,pct:razon(f.avance,f.meta),
      persistente:mes>1&&numero(f.metaAnterior)!==null&&f.metaAnterior>0&&numero(f.avanceAnterior)!==null&&f.avanceAnterior<f.metaAnterior}));
    rezagos.sort((a,b)=>Number(b.persistente)-Number(a.persistente)||a.pct-b.pct||a.aoi.localeCompare(b.aoi));
    return {total:filas.length,validas:validas.length,medibles:medibles.length,cumple,rezagos,
      sinRegistro:filas.filter(f=>!f.estado).length,
      revisar:filas.filter(f=>['REMITIDO','SUBSANADO'].includes(f.estado)).length,
      subsanar:filas.filter(f=>['OBSERVADO','EN_CORRECCION'].includes(f.estado)).length,
      borrador:filas.filter(f=>f.estado==='BORRADOR').length,
      otros:filas.filter(f=>f.estado&&!['VALIDADO','REMITIDO','SUBSANADO','OBSERVADO','EN_CORRECCION','BORRADOR'].includes(f.estado)).length,
      metaCero:filas.filter(f=>f.meta===0).length,sinMeta:filas.filter(f=>numero(f.meta)===null).length,
      validadoSinAvance:validas.filter(f=>numero(f.meta)!==null&&f.meta>0&&numero(f.avance)===null).length,
      previoComparable:medibles.filter(f=>mes>1&&numero(f.metaAnterior)!==null&&f.metaAnterior>0&&numero(f.avanceAnterior)!==null).length
    };
  }
  function financiera(fin){
    const a=fin.unidades||[], pares=a.filter(r=>r.comparadas>0), list=a.filter(r=>r.cc&&r.comparadas>0)
      .map(r=>({...r,brecha:r.dev_par-r.prg_par})).filter(r=>r.brecha<0).sort((x,y)=>x.brecha-y.brecha||x.cc.localeCompare(y.cc));
    const tres=list.slice(0,3), rezago=list.reduce((s,r)=>s-r.brecha,0);
    const devPar=suma(pares,'dev_par'), prgPar=suma(pares,'prg_par');
    return {dev:suma(a,'dev'),pim:suma(a,'pim'),pendiente:suma(a,'pendiente'),partidas:a.reduce((s,r)=>s+r.partidas,0),
      comparadas:a.reduce((s,r)=>s+r.comparadas,0), sinCentro:a.filter(r=>!r.cc).reduce((s,r)=>s+r.partidas,0),
      devPar,prgPar,brecha:devPar===null||prgPar===null?null:devPar-prgPar,rank:list,tres,
      concentracion:razon(tres.reduce((s,r)=>s-r.brecha,0),rezago)};
  }
  const titulos={
    financiero:['PIM devengado','Brecha frente a lo programado','Comprometido por devengar','Concentración del rezago'],
    fisico:['Actividades que cumplen su meta','Actividades rezagadas','Cobertura de reporte validado','Rezago persistente']
  };
  function tarjeta(title,value,note){
    return '<article class="rg-kpi"><h4>'+esc(title)+'</h4><strong>'+esc(value)+'</strong><p>'+esc(note)+'</p></article>';
  }
  function tabla(cab,filas,etiqueta){
    return '<div class="rg-scroll" tabindex="0" role="region" aria-label="'+esc(etiqueta)+'"><table><thead><tr>'+
      cab.map(t=>'<th scope="col">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+filas.join('')+'</tbody></table></div>';
  }
  function panel(id,nombre,periodo,tarjetas,extras){
    return '<section class="rg-bloque" aria-labelledby="'+id+'"><div class="rg-titulo"><h3 id="'+id+'">'+esc(nombre)+'</h3><span>'+esc(periodo)+'</span></div>'+
      '<div class="rg-kpis">'+tarjetas.join('')+'</div>'+extras+'</section>';
  }
  function render(d){
    const f=d.financiera, p=fisica(d.fisica,d.mes), q=financiera(f);
    const mes=meses[d.mes-1]+' '+d.periodo, inst=d.ambito===null;
    const problema=f.estado==='otro_mes'?'No hay extracto para el mes seleccionado. Último corte: '+fecha(f.fecha)+'.':
      f.estado!=='disponible'?'No hay un corte del SIAF del mismo año.':'No hay partidas del SIAF para el ámbito.';
    const finV=f.estado==='disponible'&&q.partidas>0;
    const balance=q.brecha===null?'—':(q.brecha<0?'−':q.brecha>0?'+':'')+moneda(Math.abs(q.brecha));
    const obsFin=f.estado!=='disponible'?problema:(!f.finMes?'Corte dentro del mes: se muestra el devengado al día del extracto. La comparación contra todo el mes se habilita con un corte de fin de mes.':
      'La brecha compara SIAF y PA3 solo en partidas con correspondencia. '+q.comparadas+' de '+q.partidas+' partidas SIAF comparables'+
      (f.soloPA3?' · '+cantidad(f.soloPA3,'partida solo en PA3','partidas solo en PA3'):'')+(q.sinCentro?' · '+cantidad(q.sinCentro,'partida SIAF sin centro inequívoco','partidas SIAF sin centro inequívoco'):'')+'.');
    const notas=['Financiero: SIAF y PA3 del mismo año y mes; sin repartir gasto entre actividades.','Físico: avance validado mensual frente a la programación PA2 vigente consultada; no reconstruye versiones históricas.'];
    const finHtml=panel('rgFin','Ejecución financiera','Acumulada al corte',[
      tarjeta(titulos.financiero[0],finV?porcentaje(razon(q.dev,q.pim)):'—',!finV?problema:
        (q.dev===null||q.pim===null?'Devengado o PIM incompletos en el ámbito.':moneda(q.dev)+' de '+moneda(q.pim)+(q.pim<=0?' · PIM no positivo':'') )),
      tarjeta(titulos.financiero[1],balance,q.brecha===null?(finV?(!f.finMes?'Requiere corte de fin de mes.':'Sin partidas conciliadas con PA3.') :problema):
        (q.brecha<0?'Por debajo de la programación':q.brecha>0?'Por encima de la programación':'Al nivel de lo programado')+' · '+moneda(q.prgPar)+' programado'),
      tarjeta(titulos.financiero[2],finV?moneda(q.pendiente):'—',!finV?problema:q.pendiente===null?'Compromiso o devengado incompletos.':
        q.pendiente<0?'Compromiso menor al devengado. Revisar el extracto.':'Compromiso acumulado menos devengado.'),
      tarjeta(titulos.financiero[3],inst?porcentaje(q.concentracion):'—',!inst?'Se evalúa en el consolidado institucional.':
        q.tres.length?q.tres.map(r=>r.cc).join(', ')+' · '+moneda(q.tres.reduce((s,r)=>s-r.brecha,0))+' de brecha negativa':(!finV?problema:'Sin rezagos financieros comparables.'))
    ],'<p class="rg-nota">'+esc(obsFin)+'</p>'+(q.rank.length?'<details class="rg-detalle"><summary>Ver unidades con brecha financiera</summary>'+
      tabla(['Unidad','Devengado comparable','Programado comparable','Brecha','Partidas comparadas'],
        q.rank.map(r=>'<tr><th scope="row">'+esc(r.cc)+'</th>'+[moneda(r.dev_par),moneda(r.prg_par),'−'+moneda(-r.brecha),r.comparadas+' de '+r.partidas].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>'),'Brecha financiera por unidad')+'</details>':''));
    const fisHtml=panel('rgFis','Ejecución física','Meta mensual · '+mes,[
      tarjeta(titulos.fisico[0],porcentaje(razon(p.cumple,p.medibles)),p.medibles?p.cumple+' de '+p.medibles+' actividades con meta positiva y avance validado.':'Sin actividades con meta positiva y avance validado.'),
      tarjeta(titulos.fisico[1],p.medibles?String(p.rezagos.length):'—','Avance validado que no alcanza la meta del mes.'),
      tarjeta(titulos.fisico[2],porcentaje(razon(p.validas,p.total)),p.total?p.validas+' de '+p.total+' fichas esperadas, incluidas las de meta cero.':'Sin fichas esperadas en este ámbito.'),
      tarjeta(titulos.fisico[3],p.previoComparable?String(p.rezagos.filter(r=>r.persistente).length):'—',
        d.mes===1?'Enero no tiene un mes previo en este POI.':p.previoComparable?cantidad(p.previoComparable,'actividad comparable','actividades comparables')+' en ambos meses.':'Sin dos meses comparables con avance validado.')
    ],'<p class="rg-nota">'+esc('Pendientes: '+p.sinRegistro+' sin registro · '+p.borrador+' en borrador · '+p.revisar+' por revisar · '+p.subsanar+' por subsanar'+(p.otros?' · '+p.otros+' en otro estado':'')+'. Metas: '+p.metaCero+' en cero · '+p.sinMeta+' no informadas'+(p.validadoSinAvance?' · '+cantidad(p.validadoSinAvance,'ficha validada sin avance calculable','fichas validadas sin avance calculable'):'')+'.')+'</p>'+
      (p.rezagos.length?'<details class="rg-detalle"><summary>Ver actividades rezagadas y sustento SM4</summary>'+
      tabla(['Actividad operativa','Unidad','Meta del mes','Validado','Avance','Análisis y medidas SM4'],
        p.rezagos.map(r=>'<tr><th scope="row"><small>'+esc(r.aoi)+'</small>'+esc(r.nombre||r.aoi)+(r.persistente?'<small class="rg-alerta">Rezago persistente</small>':'')+'</th>'+
          '<td>'+esc(r.cc)+'</td><td>'+esc(r.meta+(r.um?' '+r.um:''))+'</td><td>'+esc(r.avance)+'</td><td>'+esc(porcentaje(r.pct))+
          '</td><td class="rg-sm4"><strong>Análisis:</strong> '+esc(r.sustento||'No informado')+'<br><strong>Medidas:</strong> '+esc(r.medidas||'No informadas')+'</td></tr>'),'Actividades rezagadas')+'</details>':''));
    const físicos=new Map();
    for(const r of p.rezagos)físicos.set(r.cc,(físicos.get(r.cc)||0)+1);
    const cruce=q.rank.filter(r=>físicos.has(r.cc)).slice(0,5);
    let cruceHtml='';
    if(cruce.length){
      cruceHtml='<section class="rg-bloque rg-prioridad"><h3>Unidades que requieren atención</h3><p>Coinciden rezagos en ambos bloques. Esto no atribuye el gasto a una actividad.</p>'+
        tabla(['Unidad','Brecha financiera comparable','Actividades con rezago físico'],
          cruce.map(r=>'<tr><th scope="row">'+esc(r.cc)+'</th><td>−'+esc(moneda(-r.brecha))+'</td><td>'+físicos.get(r.cc)+'</td></tr>'),'Unidades con ambos rezagos')+'</section>';
    }
    const arch=d.poi?.versionArchivada;
    return '<dl class="rg-meta"><div><dt>Mes de corte</dt><dd>'+esc(mes)+'</dd></div><div><dt>Extracto SIAF</dt><dd>'+esc(fecha(f.fecha))+
      (f.simulado?' <span class="rg-aviso">Simulado</span>':'')+'</dd><dd class="rg-subfecha">Carga: '+esc(hora(f.cargado))+'</dd></div>'+
      '<div><dt>Programación consultada</dt><dd>'+esc((d.poi?.nombre||'POI '+d.periodo)+(d.poi?.estado?' · '+d.poi.estado:''))+'</dd><dd class="rg-subfecha">Último cambio de ficha AO: '+esc(hora(d.poi?.ultimaAO))+'</dd></div></dl>'+
      (arch?'<p class="rg-nota">Última versión archivada: '+esc(arch.nombre)+(arch.etapa?' · '+esc(arch.etapa):'')+' ('+esc(hora(arch.fecha))+'). No se usa como base histórica de este reporte.</p>':'')+
      cruceHtml+finHtml+fisHtml+'<p class="rg-fuentes">'+esc(notas.join(' '))+'</p>';
  }
  let estado, actualiza=0;
  function pintar(root){
    if(!S.data?.roles_v2||!S.sesion||!S.periodo?.anio_ini)return;
    const anio=Number(S.periodo.anio_ini), esGlobal=['ADMIN','JEFE_OPP','JEFE_UPO','JEFE_UP'].includes(S.sesion.rol);
    const token=S.token, key=JSON.stringify([token,S.cc,anio,S.sesion.rol]);
    if(estado?.key!==key){estado={key,mes:'',global:esGlobal,datos:null};}
    const st=estado;
    root.innerHTML='<div class="rg-cab"><div><p>POI INSTITUCIONAL · '+esc(anio)+'</p><h2>Reporte gerencial</h2><span>Dos lecturas del mismo corte: presupuesto y metas físicas.</span></div>'+
      '<div class="rg-filtros"><label>Mes de corte<select class="inp" data-rg-mes><option value="">Último disponible</option>'+
      meses.map((m,i)=>'<option value="'+(i+1)+'">'+esc(m)+'</option>').join('')+'</select></label>'+
      (esGlobal&&S.cc?'<label>Ámbito<select class="inp" data-rg-scope><option value="I">Institucional</option><option value="U">'+esc(S.cc)+'</option></select></label>':
        '<div class="rg-ambito"><small>Ámbito</small><strong>'+esc(esGlobal?'Institucional':(S.cc||'Sin centro'))+'</strong></div>')+
      '<button class="btn sec" type="button" data-rg-actualiza>Actualizar</button></div></div><div class="rg-contenido" data-rg-contenido aria-live="polite"></div>';
    const select=root.querySelector('[data-rg-mes]'), ambito=root.querySelector('[data-rg-scope]'), cont=root.querySelector('[data-rg-contenido]');
    const btn=root.querySelector('[data-rg-actualiza]');
    select.value=st.mes;
    if(ambito)ambito.value=st.global?'I':'U';
    async function carga(){
      if(!esGlobal&&!S.cc){cont.textContent='Selecciona un centro de costo autorizado.';return;}
      const turno=++actualiza;
      cont.innerHTML='<p class="rg-nota">Consultando fuentes del corte…</p>';
      cont.setAttribute('aria-busy','true');
      try{
        const d=await api('reporteGerencial',{periodo:anio,mes:st.mes,institucional:st.global});
        if(!root.isConnected||turno!==actualiza||estado!==st||S.token!==token)return;
        if(!d?.ok)throw Error(d?.error||'No se obtuvo el reporte.');
        st.datos=d;cont.innerHTML=render(d);
      }catch(e){
        if(root.isConnected&&turno===actualiza&&estado===st){
          st.datos=null;
          cont.innerHTML='<p class="rg-nota">Reporte no disponible. '+esc(e.message==='Acción no reconocida.'||e.message==='Tu rol no permite esta operación.'?
            'Verifica que la migración del Reporte Gerencial esté instalada en POI-prueba.':e.message)+'</p>';
        }
      }finally{if(turno===actualiza)cont.removeAttribute('aria-busy');}
    }
    select.onchange=()=>{st.mes=select.value;st.datos=null;carga();};
    if(ambito)ambito.onchange=()=>{st.global=ambito.value==='I';st.datos=null;carga();};
    btn.onclick=carga;
    if(st.datos)cont.innerHTML=render(st.datos);else carga();
  }
  return {fisica,financiera,render,pintar};
})();
