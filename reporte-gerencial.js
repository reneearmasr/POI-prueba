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
    return '<section class="rg-bloque" aria-labelledby="'+id+'"><div class="rg-titulo"><h3 tabindex="-1" id="'+id+'">'+esc(nombre)+'</h3><span>'+esc(periodo)+'</span></div>'+
      '<div class="rg-kpis">'+tarjetas.join('')+'</div>'+extras+'</section>';
  }
  const colores=['#095fa4','#9a4c12','#18765e'];
  const compac=new Intl.NumberFormat('es-PE',{notation:'compact',maximumFractionDigits:1});
  function semaforo(tasa){
    return tasa===null?{c:'gris',t:'Sin base suficiente'}:tasa>=100?{c:'verde',t:'En meta'}:
      tasa>=80?{c:'ambar',t:'En riesgo'}:{c:'rojo',t:'Rezagado'};
  }
  function chip(tasa){
    const s=semaforo(tasa);
    return '<span class="rg-chip rg-'+s.c+'">'+s.t+'</span>';
  }
  function grafico(titulo,detalle,total,filas,lineas,tipo,mesMax){
    const lista=Array.from({length:Math.max(1,mesMax)},(_,i)=>{
      const f=filas.find(x=>x.m===i+1);
      return {m:i+1,parcial:!!f?.parcial,v:lineas.map(l=>f?numero(l.valor(f)):null)};
    });
    const datos=lista.flatMap(r=>r.v).filter(x=>x!==null);
    const leyenda='<div class="rg-leyenda">'+lineas.map((l,i)=>'<span><b aria-hidden="true" style="background:'+colores[i]+'"></b>'+esc(l.nom)+'</span>').join('')+'</div>';
    const fmt=tipo==='moneda'?moneda:porcentaje;
    let visual='<p class="rg-nota">No hay valores para graficar en el ámbito y corte seleccionados.</p>';
    if(datos.length){
      const lo=tipo==='moneda'?Math.min(0,...datos):0, hi=tipo==='moneda'?Math.max(1,...datos):100;
      const left=75,right=710,top=25,bot=205, paso=(right-left)/Math.max(1,lista.length-1);
      const x=i=>lista.length>1?left+i*paso:(left+right)/2;
      const y=v=>bot-(bot-top)*(v-lo)/(hi-lo);
      const marca=v=>tipo==='moneda'?esc(compac.format(v)):esc(Math.round(v)+' %');
      const grid=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4).map(v=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'" class="rg-grid"/>'+
        '<text x="'+(left-9)+'" y="'+(y(v)+4)+'" text-anchor="end">'+marca(v)+'</text>').join('');
      const labels=lista.map((r,i)=>'<text x="'+x(i)+'" y="229" text-anchor="middle">'+meses[i].slice(0,3)+(r.parcial?'*':'')+'</text>').join('');
      const paths=lineas.map((l,k)=>{
        let path='', anterior=false, markers='';
        lista.forEach((r,i)=>{
          const v=r.v[k];
          if(v===null){anterior=false;return;}
          path+=(anterior?' L':' M')+x(i)+' '+y(v);anterior=true;
          markers+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4.5" fill="'+colores[k]+'"><title>'+esc(meses[i]+' · '+l.nom+': '+fmt(v)+(r.parcial?' · corte parcial':''))+'</title></circle>';
        });
        return '<path d="'+path+'" stroke="'+colores[k]+'" fill="none" stroke-width="3"/>'+markers;
      }).join('');
      visual='<div class="rg-graf-wrap" tabindex="0" role="region" aria-label="'+esc(titulo)+'"><svg viewBox="0 0 730 244" role="img" aria-label="'+esc(titulo+'. Consulta la tabla de datos para ver los valores.')+'">'+grid+labels+paths+'</svg></div>';
    }
    const accesible=tabla(['Mes',...lineas.map(l=>l.nom),total],lista.map((r,i)=>{
      const dato=filas.find(f=>f.m===r.m);
      const base=!dato?'Sin datos':tipo==='moneda'?cantidad(dato.comparadas||0,'partida comparable','partidas comparables'):
        dato.evaluadas+' de '+dato.esperadas+' fichas evaluadas';
      return '<tr><th scope="row">'+meses[i]+(r.parcial?' · parcial':'')+'</th>'+r.v.map(v=>'<td>'+esc(fmt(v))+'</td>').join('')+'<td>'+esc(base)+'</td></tr>';
    }),titulo+' · Datos');
    return '<section class="rg-grafico"><h4>'+titulo+'</h4><p class="rg-nota">'+esc(detalle)+'</p>'+leyenda+visual+
      '<details class="rg-detalle"><summary>Ver datos de la evolución</summary>'+accesible+'</details></section>';
  }
  // La API de corte aplica el rol y el centro antes de entregar cada instantánea.
  function instantanea(c,mes,centro){
    const financiero=centro?c.unidades?.find(u=>u.cc===centro)?.sm3?.financiera:c.financieraInstitucional;
    const filas=(c.consolidado||[]).filter(u=>!centro||u.cc===centro).flatMap(u=>
      (u.fisica||[]).map(a=>({cc:u.cc,aoi:a.aoi,meta:a.meta,avance:a.ejecutado,estado:'VALIDADO',
        um:a.um,sustento:a.sustento,medidas:a.medidas})));
    return {mes,financiera:financiero||{estado:'sin_datos',unidades:[]},fisica:filas};
  }
  function reporteCongelado(actual,historico,mes,periodo,centro){
    const data=instantanea(actual,mes,centro);
    if(!actual.cerrado)return {...data,financiera:{estado:'sin_datos',unidades:[]},periodo,ambito:centro||null,gestionado:true,enCierre:true,
      poi:{nombre:actual.versionMeta,estado:'En cierre'}};
    const cortes=historico.filter(c=>c.ok&&c.cerrado).map(c=>instantanea(c,c.mes,centro)).concat(data);
    const anterior=cortes.find(c=>c.mes===mes-1);
    const previo=new Map((anterior?.fisica||[]).map(a=>[JSON.stringify([a.cc,a.aoi]),a]));
    return {...data,periodo,ambito:centro||null,gestionado:true,
      poi:{nombre:actual.versionMeta,estado:'Consolidado'},informe:actual.informe,
      fisica:data.fisica.map(a=>{
        const v=previo.get(JSON.stringify([a.cc,a.aoi]));
        return v&&v.um&&v.um===a.um?{...a,metaAnterior:v.meta,avanceAnterior:v.avance}:a;
      }),
      evolucion:{
        fisica:cortes.map(c=>{const v=fisica(c.fisica,c.mes);return {m:c.mes,esperadas:v.total,validadas:v.validas,evaluadas:v.medibles,cumplen:v.cumple};}),
        financiera:cortes.filter(c=>c.financiera.estado==='disponible').map(c=>{
          const q=financiera(c.financiera);
          return {m:c.mes,devengado:q.dev,pim:q.pim,comparadas:q.comparadas,
            parcial:!c.financiera.finMes,simulado:!!c.financiera.simulado};
        })
      }};
  }
  function evolucion(d){
    const fis=d.evolucion?.fisica, fin=d.evolucion?.financiera;
    if(d.sinSerieGestionada)return {fin:'',fis:'',aviso:'La evolución histórica no se recalcula con metas o extractos nuevos cuando existen cortes mensuales congelados.'};
    if(d.gestionado&&fis&&fin)return {
      fin:grafico('Evolución financiera por cierre','Saldos acumulados congelados al cierre de cada mes. No se reconstruyen meses faltantes.', 'Base de comparación',fin,
        [{nom:'Devengado acumulado',valor:r=>r.devengado},{nom:'PIM al corte',valor:r=>r.pim}],'moneda',d.mes),
      fis:grafico('Evolución del cumplimiento físico','Solo fichas y metas del corte consolidado de cada mes.', 'Base de cumplimiento',fis,
        [{nom:'Cumplimiento de metas',valor:r=>razon(r.cumplen,r.evaluadas)},{nom:'Cobertura validada',valor:r=>razon(r.validadas,r.esperadas)}],'pct',d.mes),
      aviso:fin.some(r=>r.simulado)?'La serie incluye extractos de prueba simulados.':''};
    if(!fis||!fin)return {fin:'',fis:'',aviso:'Las series mensuales requieren la actualización del dashboard en Supabase de pruebas.'};
    return {fin:grafico('Evolución financiera mensual','Montos mensuales en soles según el extracto disponible. PA3 y devengado comparable comparten las partidas del mes; el extracto no conserva un PIM histórico. * Corte parcial.',
      'Base de comparación',fin,[{nom:'Devengado SIAF',valor:r=>r.devengado},{nom:'Devengado comparable',valor:r=>r.dev_par},{nom:'Programado PA3 comparable',valor:r=>r.prg_par}],'moneda',d.mes),
      fis:grafico('Evolución del cumplimiento físico','Avance validado: porcentaje de actividades que alcanzan su meta del mes. La cobertura muestra qué tan representativa es esa lectura. Histórico recalculado con PA2 vigente.',
        'Base de cumplimiento',fis,[{nom:'Cumplimiento de metas',valor:r=>razon(r.cumplen,r.evaluadas)},{nom:'Cobertura validada',valor:r=>razon(r.validadas,r.esperadas)}],'pct',d.mes)};
  }
  function tablaUnidades(d){
    const rows=(d.financiera.unidades||[]).filter(x=>x.cc).map(r=>{
      const cumplimiento=razon(r.dev_par,r.prg_par);
      return {...r,pimPct:razon(r.dev,r.pim),cumplimiento,senal:r.comparadas>0&&r.partidas===r.comparadas && r.solo_pa3===0?cumplimiento:null};
    });
    if(!rows.length)return '';
    function vista(orden,solo,todo=false){
      const l=rows.filter(r=>!solo||['rojo','ambar'].includes(semaforo(r.senal).c)).sort((a,b)=>
        (orden==='alto'?(b.pimPct??-Infinity)-(a.pimPct??-Infinity):orden==='plan'?(a.senal??Infinity)-(b.senal??Infinity):(a.pimPct??Infinity)-(b.pimPct??Infinity))
        || a.cc.localeCompare(b.cc));
      if(!l.length)return '<p class="rg-nota">Ninguna unidad cumple este filtro.</p>';
      return tabla(['Unidad orgánica','% devengado del PIM','Devengado / PIM (S/)','Logro vs PA3','Semáforo vs PA3','Partidas comparables'],(todo?l:l.slice(0,10)).map(r=>
        '<tr><th scope="row">'+esc(r.cc)+'</th><td class="rg-barras"><strong>'+esc(porcentaje(r.pimPct))+'</strong>'+
        (r.pimPct===null?'':'<div aria-hidden="true"><b style="width:'+Math.max(0,Math.min(100,r.pimPct))+'%"></b></div>')+
        '</td><td>'+esc(moneda(r.dev)+' de '+moneda(r.pim))+'</td><td>'+esc(porcentaje(r.cumplimiento))+'</td><td>'+chip(r.senal)+'</td><td>'+r.comparadas+' de '+r.partidas+(r.solo_pa3?' · '+r.solo_pa3+' solo PA3':'')+'</td></tr>'),'Comparativo por unidad orgánica')+(l.length>10?'<button type="button" class="btn sec sm rg-mas" data-rg-mas aria-expanded="'+todo+'">'+(todo?'Mostrar solo 10':'Mostrar '+l.length+' unidades')+'</button>':'');
    }
    return {html:'<section class="rg-grafico" id="rgComparativo" aria-labelledby="rgCompTit"><h4 id="rgCompTit" tabindex="-1">Comparativo de ejecución financiera por unidad orgánica</h4>'+
      '<p class="rg-nota">La barra muestra uso del PIM. La alerta se basa en devengado frente al PA3 y queda gris si el corte es parcial, falta una base positiva o quedan partidas SIAF o PA3 sin correspondencia en la unidad.</p>'+
      '<div class="rg-orden"><label>Ordenar<select data-rg-orden class="inp"><option value="bajo">Menor % del PIM</option><option value="alto">Mayor % del PIM</option><option value="plan">Menor logro vs PA3</option></select></label>'+
      '<label><input type="checkbox" data-rg-alertas> Solo unidades en riesgo o rezago</label></div><div data-rg-ranking>'+vista('bajo',false)+'</div></section>',vista};
  }
  function alertas(d,p,q){
    const cob=razon(p.validas,p.total), fis=cob!==null&&cob>=80?razon(p.cumple,p.medibles):null;
    const fin=q.comparadas>0&&q.comparadas===q.partidas && d.financiera.soloPA3===0?razon(q.devPar,q.prgPar):null;
    const alertas=[];
    if(d.financiera.simulado)alertas.push('El extracto SIAF es simulado: úsalo para pruebas, no para decisiones institucionales.');
    if(d.financiera.estado!=='disponible')alertas.push('No hay un extracto SIAF del mes seleccionado para los indicadores de corte.');
    else if(!d.financiera.finMes)alertas.push('Corte financiero parcial: la brecha de fin de mes queda sin evaluar.');
    else if(q.comparadas<q.partidas||d.financiera.soloPA3)alertas.push('Revisar partidas sin correspondencia completa entre SIAF y PA3 antes de interpretar la brecha.');
    if(cob!==null&&cob<80)alertas.push('Cobertura física menor a 80 %. Completar o validar las fichas pendientes antes de calificar el desempeño.');
    if(p.sinMeta)alertas.push(cantidad(p.sinMeta,'actividad sin meta informada','actividades sin meta informada')+'. Revisar PA2.');
    if(p.rezagos.some(r=>r.persistente))alertas.push(cantidad(p.rezagos.filter(r=>r.persistente).length,'actividad con rezago persistente','actividades con rezago persistente')+'. Revisar las medidas del SM4.');
    return '<section class="rg-bloque rg-alertas-panel"><h3>Semáforo y alertas del corte</h3><div class="rg-sem"><span>Ejecución vs PA3 '+chip(fin)+'</span><span>Cumplimiento físico '+chip(fis)+'</span></div>'+
      '<p class="rg-nota">Umbrales de referencia para pruebas: verde ≥100 %, ámbar 80–&lt;100 %, rojo &lt;80 %. En físico se exige al menos 80 % de cobertura para calificar. Gris indica que la base no permite emitir juicio.</p>'+
      (alertas.length?'<ul>'+alertas.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>':'<p class="rg-nota">No se detectaron alertas con las reglas de este tablero.</p>')+'</section>';
  }
  function render(d){
    const f=d.financiera, p=fisica(d.fisica,d.mes), q=financiera(f), ev=evolucion(d);
    const mes=meses[d.mes-1]+' '+d.periodo, inst=d.ambito===null;
    const problema=f.estado==='otro_mes'?'No hay extracto para el mes seleccionado. Último corte: '+fecha(f.fecha)+'.':
      f.estado!=='disponible'?'No hay un corte del SIAF del mismo año.':'No hay partidas del SIAF para el ámbito.';
    const finV=f.estado==='disponible'&&q.partidas>0;
    const balance=q.brecha===null?'—':(q.brecha<0?'−':q.brecha>0?'+':'')+moneda(Math.abs(q.brecha));
    const obsFin=f.estado!=='disponible'?problema:(!f.finMes?'Corte dentro del mes: se muestra el devengado al día del extracto. La comparación contra todo el mes se habilita con un corte de fin de mes.':
      'La brecha compara SIAF y PA3 solo en partidas con correspondencia. '+q.comparadas+' de '+q.partidas+' partidas SIAF comparables'+
      (f.soloPA3?' · '+cantidad(f.soloPA3,'partida solo en PA3','partidas solo en PA3'):'')+(q.sinCentro?' · '+cantidad(q.sinCentro,'partida SIAF sin centro inequívoco','partidas SIAF sin centro inequívoco'):'')+'.');
    const notas=['Financiero: SIAF y PA3 del mismo año y mes; sin repartir gasto entre actividades.',d.gestionado?'Físico: avance mensual validado sobre la versión PA2 congelada de este corte.':'Físico: avance validado mensual frente a la programación PA2 vigente consultada; no reconstruye versiones históricas.'];
    const finHtml=panel('rgFin','Ejecución financiera','Acumulada al corte',[
      tarjeta(titulos.financiero[0],finV?porcentaje(razon(q.dev,q.pim)):'—',!finV?problema:
        (q.dev===null||q.pim===null?'Devengado o PIM incompletos en el ámbito.':moneda(q.dev)+' de '+moneda(q.pim)+(q.pim<=0?' · PIM no positivo':'') )),
      tarjeta(titulos.financiero[1],balance,q.brecha===null?(finV?(!f.finMes?'Requiere corte de fin de mes.':'Sin partidas conciliadas con PA3.') :problema):
        (q.brecha<0?'Por debajo de la programación':q.brecha>0?'Por encima de la programación':'Al nivel de lo programado')+' · '+moneda(q.prgPar)+' programado'),
      tarjeta(titulos.financiero[2],finV?moneda(q.pendiente):'—',!finV?problema:q.pendiente===null?'Compromiso o devengado incompletos.':
        q.pendiente<0?'Compromiso menor al devengado. Revisar el extracto.':'Compromiso acumulado menos devengado.'),
      tarjeta(titulos.financiero[3],inst?porcentaje(q.concentracion):'—',!inst?'Se evalúa en el consolidado institucional.':
        q.tres.length?q.tres.map(r=>r.cc).join(', ')+' · '+moneda(q.tres.reduce((s,r)=>s-r.brecha,0))+' de brecha negativa':(!finV?problema:'Sin rezagos financieros comparables.'))
    ],'<p class="rg-nota">'+esc(obsFin)+'</p>'+ev.fin+(tablaUnidades(d)?.html||'')+(q.rank.length?'<details class="rg-detalle"><summary>Ver unidades con brecha financiera</summary>'+
      tabla(['Unidad','Devengado comparable','Programado comparable','Brecha','Partidas comparadas'],
        q.rank.map(r=>'<tr><th scope="row">'+esc(r.cc)+'</th>'+[moneda(r.dev_par),moneda(r.prg_par),'−'+moneda(-r.brecha),r.comparadas+' de '+r.partidas].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>'),'Brecha financiera por unidad')+'</details>':''));
    const fisHtml=panel('rgFis','Ejecución física','Meta mensual · '+mes,[
      tarjeta(titulos.fisico[0],porcentaje(razon(p.cumple,p.medibles)),p.medibles?p.cumple+' de '+p.medibles+' actividades con meta positiva y avance validado.':'Sin actividades con meta positiva y avance validado.'),
      tarjeta(titulos.fisico[1],p.medibles?String(p.rezagos.length):'—','Avance validado que no alcanza la meta del mes.'),
      tarjeta(titulos.fisico[2],porcentaje(razon(p.validas,p.total)),p.total?p.validas+' de '+p.total+' fichas esperadas, incluidas las de meta cero.':'Sin fichas esperadas en este ámbito.'),
      tarjeta(titulos.fisico[3],p.previoComparable?String(p.rezagos.filter(r=>r.persistente).length):'—',
        d.mes===1?'Enero no tiene un mes previo en este POI.':p.previoComparable?cantidad(p.previoComparable,'actividad comparable','actividades comparables')+' en ambos meses.':'Sin dos meses comparables con avance validado.')
    ],'<p class="rg-nota">'+esc('Pendientes: '+p.sinRegistro+' sin registro · '+p.borrador+' en borrador · '+p.revisar+' por revisar · '+p.subsanar+' por subsanar'+(p.otros?' · '+p.otros+' en otro estado':'')+'. Metas: '+p.metaCero+' en cero · '+p.sinMeta+' no informadas'+(p.validadoSinAvance?' · '+cantidad(p.validadoSinAvance,'ficha validada sin avance calculable','fichas validadas sin avance calculable'):'')+'.')+'</p>'+ev.fis+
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
    return (d.gestionado?'<p class="rg-nota">'+(d.enCierre?'Corte en cierre. Los indicadores consolidados se habilitan al completar todos los pasos.':'Lectura congelada del corte'+(d.informe?' · '+esc(d.informe):'')+'.')+' <button type="button" class="btn sec sm" data-rg-corte>Ver estado del corte mensual</button></p>':'')+'<div class="rg-at-jump" aria-label="Secciones del tablero"><button type="button" class="btn sec sm" data-rg-jump="rgFin">Ejecución financiera</button>'+
      '<button type="button" class="btn sec sm" data-rg-jump="rgFis">Ejecución física</button>'+
      ((f.unidades||[]).some(r=>r.cc)?'<button type="button" class="btn sec sm" data-rg-jump="rgCompTit">Comparativo por unidad</button>':'')+'</div>'+
      '<dl class="rg-meta"><div><dt>Mes de corte</dt><dd>'+esc(mes)+'</dd></div><div><dt>Extracto SIAF</dt><dd>'+esc(fecha(f.fecha))+
      (f.simulado?' <span class="rg-aviso">Simulado</span>':'')+'</dd><dd class="rg-subfecha">Carga: '+esc(hora(f.cargado))+'</dd></div>'+
      '<div><dt>Programación consultada</dt><dd>'+esc((d.poi?.nombre||'POI '+d.periodo)+(d.poi?.estado?' · '+d.poi.estado:''))+'</dd>'+(!d.gestionado?'<dd class="rg-subfecha">Último cambio de ficha AO: '+esc(hora(d.poi?.ultimaAO))+'</dd>':'')+'</div></dl>'+
      (arch?'<p class="rg-nota">Última versión archivada: '+esc(arch.nombre)+(arch.etapa?' · '+esc(arch.etapa):'')+' ('+esc(hora(arch.fecha))+'). No se usa como base histórica de este reporte.</p>':'')+
      (ev.aviso?'<p class="rg-nota">'+esc(ev.aviso)+'</p>':'')+alertas(d,p,q)+cruceHtml+finHtml+fisHtml+'<p class="rg-fuentes">'+esc(notas.join(' '))+'</p>';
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
    function presentar(d) {
      cont.innerHTML=render(d);
      const enlace=cont.querySelector('[data-rg-corte]');
      if(enlace)enlace.onclick=()=>{S.inicioMes=d.mes-1;irTab('inicio');document.getElementById('inicio-corte-mensual')?.scrollIntoView({block:'start'});};
      const tabla=tablaUnidades(d), orden=cont.querySelector('[data-rg-orden]'), filtro=cont.querySelector('[data-rg-alertas]');
      cont.querySelectorAll('[data-rg-jump]').forEach(b=>b.onclick=()=>{
        const h=document.getElementById(b.dataset.rgJump);if(h){h.focus({preventScroll:true});h.scrollIntoView({block:'start'});}
      });
      if(tabla&&orden&&filtro){
        let todo=false;
        const ranking=cont.querySelector('[data-rg-ranking]');
        const pintarRanking=()=>{ranking.innerHTML=tabla.vista(orden.value,filtro.checked,todo);};
        orden.onchange=filtro.onchange=()=>{todo=false;pintarRanking();};
        ranking.onclick=e=>{if(e.target.closest('[data-rg-mas]')){todo=!todo;pintarRanking();ranking.querySelector('[data-rg-mas]')?.focus();}};
      }
    }
    async function carga(){
      if(!esGlobal&&!S.cc){cont.textContent='Selecciona un centro de costo autorizado.';return;}
      const turno=++actualiza;
      cont.innerHTML='<p class="rg-nota">Consultando fuentes del corte…</p>';
      cont.setAttribute('aria-busy','true');
      try{
        const d=await api('reporteGerencial',{periodo:anio,mes:st.mes,institucional:st.global});
        if(!root.isConnected||turno!==actualiza||estado!==st||S.token!==token)return;
        if(d?.gestionado){
          const centro=st.global?'':S.cc, m=Number(d.mes);
          if(!Number.isInteger(m)||m<1||m>12)throw Error('El mes del corte no es válido.');
          const vigente=()=>root.isConnected&&turno===actualiza&&estado===st&&S.token===token;
          const corte=mes=>api('corteMensual',{op:'estado',mes,institucional:!centro});
          const actual=await corte(m);
          if(!vigente())return;
          if(!actual?.ok||!actual.activo)throw Error('No se obtuvo el corte mensual congelado.');
          const previos=[];
          for(let i=1;actual.cerrado&&i<m;i+=4){
            const lote=Array.from({length:Math.min(m-i,4)},(_,j)=>i+j);
            const datos=await Promise.allSettled(lote.map(mes=>corte(mes).then(r=>({...r,mes}))));
            if(!vigente())return;
            previos.push(...datos.filter(r=>r.status==='fulfilled').map(r=>r.value));
          }
          st.datos=reporteCongelado(actual,previos,m,anio,centro);
          presentar(st.datos);return;
        }
        if(!d?.ok)throw Error(d?.error||'No se obtuvo el reporte.');
        st.datos=d;presentar(d);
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
    if(st.datos)presentar(st.datos);else carga();
  }
  return {fisica,financiera,render,pintar,semaforo,reporteCongelado};
})();
