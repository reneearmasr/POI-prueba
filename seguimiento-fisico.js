/* SM1: programación en lectura; ejecución siempre desde el servicio autorizado. */
'use strict';
var POIFisico = (() => {
  const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre'];
  const estados = {SIN_REGISTRO:'Sin registro',BORRADOR:'Borrador',REMITIDO:'Por revisar',OBSERVADO:'Por subsanar',EN_CORRECCION:'En corrección',SUBSANADO:'Subsanado y reenviado',VALIDADO:'Validado'};
  const num = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null;
  const red = x => Math.round(x*100)/100;
  function acumulado(v,mes,acum) {
    const r=Array.from({length:mes+1},(_,i)=>num(v[i]));
    // El PA2 de esta copia no distingue PROMEDIO, ÚLTIMO y otros métodos.
    return acum !== true || r.includes(null) ? null : red(r.reduce((a,b)=>a+b,0));
  }
  function avance(e,m){return e==null || m==null ? null : m===0 ? 'No aplica' : red(e*100/m);}
  function lecturaValidada(reportado,validado) {
    return validado!=null?'Validado':reportado!=null?'Pendiente de validación':'Sin registro';
  }
  const contribuyentes = hijos => hijos.filter(k=>k.contribuye&&!k.huerfano);
  function hijosCalculo(n,hijos) {
    // La secuencia es un agrupador. La meta de la actividad nace de sus tareas.
    return n.tipo==='Actividad'
      ? hijos.flatMap(k=>contribuyentes(k.hijos).filter(t=>t.tipo==='Tarea'))
      : contribuyentes(hijos);
  }
  function calcularMetas(n) {
    const hijos=n.hijos.map(calcularMetas), aplican=hijosCalculo(n,hijos);
    const unidad=POIMat.um(n.um);
    const compatible=unidad && aplican.every(k=>POIMat.um(k.um)===unidad);
    const automatico=aplican.length>0 && !!compatible;
    const valores=automatico ? n.fuente.map((_,i)=>{
      const metas=aplican.map(k=>k.valores[i]);
      return metas.includes(null) ? null : metas.reduce((s,v)=>s+Math.round((v+Number.EPSILON)*100),0)/100;
    }) : n.fuente.slice();
    const metodo=n.huerfano?'Directo · Revisar jerarquía':automatico?'Suma · Contribuye Sí':
      aplican.length?'Directo · Revisar UM':'Registro directo';
    return {...n,hijos,valores,automatico,metodo,porContribucion:true};
  }
  function ejecutar(n,v) {
    const hijos=n.hijos.map(k=>ejecutar(k,v));
    const positivos=hijos.filter(k=>/^(s[ií]|true|1|x)$/i.test(String(k.representativa).trim()));
    const aplican=n.porContribucion ? hijosCalculo(n,hijos) :
      n.tipo==='Actividad' ? (positivos.length?positivos:hijos) : contribuyentes(hijos);
    return {...n,hijos,ejecutado:n.automatico ? (aplican.length && aplican.every(k=>k.ejecutado!=null) ? red(aplican.reduce((a,k)=>a+k.ejecutado,0)) : null) : num(v[n.key])};
  }
  function arboles(datos,anio,porContribucion=true) {
    const g=new Map();
    for(const a of datos.aos||[]){const id=a.aoi||a.id_ao;if(!id)continue;if(!g.has(id))g.set(id,[]);g.get(id).push(a);}
    return Array.from(g,([id,aos]) =>(porContribucion?calcularMetas:POIMat.calcular)(POIMat.arbol((datos.aoi||[]).find(x=>x.codigo===id),aos,datos.tareas||[],anio,anio)));
  }
  return {meses,estados,acumulado,avance,lecturaValidada,ejecutar,arboles};
})();
// Exportación del Seguimiento físico. Reproduce el modelo SM1/SM4, sin datos del ejemplo.
function armarExcelSeguimientoFisico(Biblioteca,d){
  const wb=new Biblioteca.Workbook();
  wb.creator='Portal POI · ATU';
  wb.calcProperties.fullCalcOnLoad=true;
  const azul='FF203764',azul2='FF8EA9DB',celeste='FFD9E1F2',gris='FFD9D9D9',blanco='FFFFFFFF',negro='FF000000';
  const lado={style:'thin',color:{argb:'FF7D8DA3'}}, borde={top:lado,bottom:lado,left:lado,right:lado};
  const formatoPapel={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,
    margins:{left:0.22,right:0.22,top:0.3,bottom:0.3,header:0.15,footer:0.15}};
  function estilo(c,fondo=blanco,{color=negro,bold=false,izq=false,tam=11,indent=0,sinBorde=false}={}){
    c.font={name:'Calibri',size:tam,bold,color:{argb:color}};
    c.alignment={vertical:'middle',horizontal:izq?'left':'center',wrapText:true,indent};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:fondo}};
    if(!sinBorde)c.border=borde;
  }
  function valor(ws,r,c,texto,fondo,opts){
    const celda=ws.getCell(r,c);celda.value=texto;estilo(celda,fondo,opts);return celda;
  }
  function combinado(ws,r,c,r2,c2,texto,fondo,opts){
    if(r!==r2||c!==c2)ws.mergeCells(r,c,r2,c2);
    return valor(ws,r,c,texto,fondo,opts);
  }
  function titulo(ws,ultima,texto){
    ws.getRow(1).height=6;ws.getRow(2).height=22;ws.getRow(3).height=6;
    combinado(ws,2,1,2,ultima,texto,azul,{color:blanco,bold:true,tam:14,sinBorde:true});
    ws.getRow(5).height=8;
  }
  function nota(ws,r,ultima,texto){
    const ancho=ultima===21?151:125;
    ws.getRow(r).height=Math.min(260,Math.max(18,texto.split(/\r?\n/).reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/ancho)),0)*14+4));
    combinado(ws,r,1,r,ultima,texto,blanco,{izq:true,sinBorde:true});
  }
  const ws=wb.addWorksheet('SM1',{pageSetup:{...formatoPapel}});
  [10,9,10,66,7,8,16,17,...Array(12).fill(8),12].forEach((w,i)=>ws.getColumn(i+1).width=w);
  titulo(ws,21,'ANEXO SM1: SEGUIMIENTO CUANTITATIVO');
  const fecha=Date.UTC(Number(d.anio),d.mes+1,0)/86400000+25569;
  combinado(ws,4,1,4,3,'Centro de Costo:',blanco,{bold:true,izq:true});
  combinado(ws,4,4,4,5,d.cc,blanco,{izq:true});
  valor(ws,4,7,'FECHA :',blanco,{bold:true});
  combinado(ws,4,8,4,9,fecha,blanco,{izq:true}).numFmt='dd/mm/yyyy';
  combinado(ws,4,10,4,21,d.estado+(d.borrador?' · Incluye borrador de pantalla':'')+' · POI-prueba',blanco,{izq:true});
  combinado(ws,6,1,7,4,'Actividad / Tareas / Acciones',gris,{bold:true});
  ['Repr.*','Acum.**','Unidad de medida','Tipo de medida'].forEach((s,i)=>combinado(ws,6,i+5,7,i+5,s,gris,{bold:true}));
  combinado(ws,6,9,6,21,'Programación y ejecución física',gris,{bold:true});
  [...POIMat.meses,'Total'].forEach((s,i)=>valor(ws,7,i+9,s,gris,{bold:true}));
  ws.getRow(6).height=25;ws.getRow(7).height=21;
  ws.views=[{state:'frozen',xSplit:4,ySplit:7,showGridLines:false}];
  ws.pageSetup.printTitlesRow='6:7';
  let r=8;
  function linea(n){
    const aoi=n.tipo==='Actividad',sec=n.tipo==='Secuencia',tarea=n.tipo==='Tarea',
      fondo=aoi?azul:sec?azul2:celeste, color=aoi?blanco:negro,
      nivel=aoi||sec?1:tarea?2:3, descripcion=n.nombre||'Sin denominación';
    const alto=Math.min(130,Math.max(17,Math.ceil(descripcion.length/65)*8+10));
    ws.getRow(r).height=alto;ws.getRow(r+1).height=alto;
    for(let c=1;c<nivel;c++)combinado(ws,r,c,r+1,c,'',fondo,{color});
    combinado(ws,r,nivel,r+1,nivel,String(n.id||''),fondo,{color,bold:aoi||sec});
    combinado(ws,r,nivel+1,r+1,4,descripcion,fondo,{color,izq:true,bold:aoi||sec});
    const participa=n.contribuye==null?(sec?/^(si|sí|true|1|x)$/i.test(String(n.representativa).trim()):false):n.contribuye;
    [participa?1:'',n.acum===true?1:'',n.um||'—'].forEach((v,i)=>
      combinado(ws,r,5+i,r+1,5+i,v,fondo,{color,bold:i===2&&aoi}));
    const ejec=d.ejecucion.map((m,i)=>i>d.mes?null:m.get(n.key)??null);
    [n.valores,ejec].forEach((serie,ejecutada)=>{
      const fila=r+ejecutada, bg=ejecutada?blanco:fondo, fg=ejecutada?negro:color;
      valor(ws,fila,8,ejecutada?'Ejecución':'Programación',bg,{color:fg,bold:aoi});
      serie.forEach((q,i)=>{
        const celda=valor(ws,fila,i+9,Number.isFinite(q)?q:(ejecutada&&i>d.mes?null:'—'),bg,{color:fg});
        if(ejecutada && i<=d.mes && d.fuentes?.[i]){
          const origen=d.fuentes[i];
          celda.note=!Number.isFinite(q)?'Sin registro':origen==='validado'?'Validado':origen==='borrador'?'Borrador de pantalla · No validado':'Reportado · Pendiente de validación';
        }
      });
      const cuantos=ejecutada?d.mes+1:12;
      const limite=String.fromCharCode(73+cuantos-1);
      const rango='I'+fila+':'+limite+fila;
      const sum=POIFisico.acumulado(serie,cuantos-1,n.acum);
      const total=n.acum===true?{formula:'IF(COUNT('+rango+')='+cuantos+',ROUND(SUM('+rango+'),2),"—")',result:sum??'—'}:'—';
      valor(ws,fila,21,total,bg,{color:fg,bold:true});
    });
    r+=2;
  }
  POIMat.lista(d.tree).forEach(linea);
  nota(ws,r++,21,'* Repr.: 1 = aporta al nivel superior según PA2. ** Acum.: 1 = la meta física se acumula por suma.');
  nota(ws,r++,21,'Ejecución: se muestra lo validado cuando existe validación del mes; en los demás meses, lo reportado. Cada celda al corte indica su estado en una nota. El cero es un dato registrado; los meses posteriores al corte se dejan en blanco.');
  if(d.bases.length)nota(ws,r++,21,'Fuente por mes: '+d.bases.join(' · ')+'.');
  nota(ws,r++,21,'Total de ejecución: acumulado al corte si la serie está completa y es acumulable; no equivale a un acumulado validado cuando incluye meses reportados o borradores. «—» indica un dato no disponible o un total no aplicable.');
  ws.pageSetup.printArea='A1:U'+(r-1);

  const sm4=wb.addWorksheet('SM4',{pageSetup:{...formatoPapel}});
  [42,57,66,50].forEach((w,i)=>sm4.getColumn(i+1).width=w);
  titulo(sm4,4,'ANEXO SM4: SEGUIMIENTO CUALITATIVO · '+POIMat.meses[d.mes].toUpperCase());
  valor(sm4,4,1,'Centro de Costo:',blanco,{bold:true});
  valor(sm4,4,2,d.cc,blanco,{izq:true});
  valor(sm4,4,3,'FECHA :',blanco,{bold:true});
  valor(sm4,4,4,fecha,blanco,{izq:true}).numFmt='dd/mm/yyyy';
  ['Actividad operativa','Modificaciones durante el periodo','Análisis de la ejecución física y financiera',
   'Medidas para el logro de metas y para la mejora continua'].forEach((s,i)=>valor(sm4,6,i+1,s,gris,{bold:true}));
  sm4.getRow(6).height=34;
  const texto=[d.tree.id+' - '+d.tree.nombre,'',d.sustento,d.medidas];
  texto.forEach((s,i)=>valor(sm4,7,i+1,String(s??''),celeste,{izq:true,bold:i===0}));
  sm4.getRow(7).height=Math.min(400,Math.max(55,...texto.map((x,i)=>String(x??'').split(/\r?\n/).reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/[40,53,62,47][i])),0)*15+8)));
  let q=9;
  if(d.evidencia)nota(sm4,q++,4,'Evidencia o referencia: '+d.evidencia);
  if(d.respuesta)nota(sm4,q++,4,'Respuesta a la observación: '+d.respuesta);
  nota(sm4,q++,4,'Estado en plataforma: '+d.estado+(d.borrador?' · Incluye borrador de pantalla; no es un registro remitido.':'.'));
  nota(sm4,q++,4,'Completar manualmente las modificaciones del periodo, si corresponde. El archivo no guarda ni envía la ficha; la evidencia PDF se descarga por separado.');
  sm4.views=[{showGridLines:false}];
  sm4.pageSetup.printArea='A1:D'+(q-1);
  return wb;
}

var SM1 = {mes:null,busca:'',estado:'',ficha:'',datos:null,alcance:'',seq:0,cargando:false,error:'',hist:null};
function pintarSeguimientoFisico(){
  const root=$('poiFisico'); if(!root||!S.data||!S.sesion)return;
  const {meses,estados,acumulado,avance,lecturaValidada,ejecutar,arboles}=POIFisico;
  const anio=String(YS[0]); if(SM1.mes===null)SM1.mes=+matHoy().slice(5,7)-1;
  const mes=SM1.mes, k=JSON.stringify([S.sesion.usuario,S.cc,anio,mes,S.token]);
  if(SM1.alcance!==k){SM1.alcance=k;SM1.datos=null;SM1.error='';SM1.seq++;SM1.cargando=false;}
  if(!S.cc){root.innerHTML='<div class="sm1-card"><h2>Seguimiento físico</h2><p>Selecciona un centro de costo autorizado en la cabecera.</p></div>';return;}
  const conectado=S.data.sm1_disponible===true;
  if(!conectado)SM1.datos=null;
  if(conectado&&!SM1.datos&&!SM1.cargando&&!SM1.error){
    const turno=++SM1.seq;SM1.cargando=true;
    api('sm1Datos',{mes:mes+1}).then(j=>{
      if(turno!==SM1.seq)return;SM1.cargando=false;
      if(j?.ok)SM1.datos=j;else SM1.error=j?.error||'No se pudo consultar.';
      pintarSeguimientoFisico();
    }).catch(()=>{if(turno!==SM1.seq)return;SM1.cargando=false;SM1.error='No se pudo consultar.';pintarSeguimientoFisico();});
  }
  const fmt=(v,vacio='Sin registro')=>v==null?vacio:typeof v==='number'?fmt2(v):esc(v);
  const pct=(v,vacio='Sin registro')=>v==null?vacio:typeof v==='number'?fmt2(v)+' %':esc(v);
  const reglaNueva=SM1.datos?.metas_contribucion===true;
  const trees=arboles(SM1.datos?.gestionado?(SM1.datos.baseCorte||{}):S.data,anio,reglaNueva||!conectado), fichas=new Map((SM1.datos?.fichas||[]).map(f=>[f.aoi,f]));
  const estado=a=>fichas.get(a.id)?.estado||'SIN_REGISTRO';
  const estadoTxt=a=>SM1.datos?(estados[estado(a)]||'Estado no reconocido'):'Sin datos de seguimiento';
  const estadoFicha=a=>esc(estadoTxt(a));
  const ejec=(a,f,i,validado)=>ejecutar(a,((validado?f?.validado:f?.reportado)||{})[i+1]||{});
  const tree=trees.find(a=>a.id===SM1.ficha);
  const aviso=SM1.cargando?'Consultando ejecución…':SM1.error||(!conectado?'Solo consulta de la programación PA2. La API de seguimiento físico aún no está habilitada en esta base.':SM1.datos?.gestionado&&!SM1.datos.habilitadoUnidad?'No hay SM3 fijado para esta unidad o el corte ya se consolidó.':SM1.datos&&!SM1.datos.abierto?'Corte sin ventana de registro habilitada: solo consulta.':SM1.datos&&!reglaNueva?'El cálculo por contribución en el registro requiere actualizar la base de pruebas.':'');
  const avisoHtml=aviso?'<p role="status" class="sm1-aviso">'+esc(aviso)+(SM1.error?' <button type="button" id="sm1Retry">Reintentar</button>':'')+'</p>':'';
  function reintentar(){if($('sm1Retry'))$('sm1Retry').onclick=()=>{SM1.error='';pintarSeguimientoFisico();};}
  if(!tree){
    const total=trees.length, cnt=Object.fromEntries(Object.keys(estados).map(e=>[e,trees.filter(a=>estado(a)===e).length]));
    const mostrar=trees.filter(a=>(!SM1.datos||!SM1.estado||estado(a)===SM1.estado)&&(a.id+' '+a.nombre).toLowerCase().includes(SM1.busca.toLowerCase()));
    root.innerHTML='<div class="sm1-card"><h2>Bandeja de actividades · Seguimiento físico</h2><div class="sm1-filtros"><label>Mes<select id="sm1Mes">'+meses.map((m,i)=>'<option value="'+i+'" '+(i===mes?'selected':'')+'>'+m+' '+esc(anio)+'</option>').join('')+'</select></label><label>Centro de costo<strong>'+esc(S.cc)+'</strong></label><label>Estado<select id="sm1Estado" '+(!SM1.datos?'disabled':'')+'><option value="">Todos</option>'+Object.entries(estados).map(([e,t])=>'<option value="'+e+'" '+(SM1.estado===e?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label>Actividad o código<input id="sm1Buscar" value="'+esc(SM1.busca)+'"></label><button id="sm1Limpiar" type="button">Limpiar filtros</button></div>'+avisoHtml+'</div>'+
      '<div class="sm1-kpis"><div><strong>Cobertura</strong><b>'+(SM1.datos&&total?pct(Math.round(cnt.VALIDADO*10000/total)/100):'—')+'</b>'+(SM1.datos?cnt.VALIDADO+' de '+total+' fichas esperadas':total+' fichas de programación')+'</div>'+Object.entries(estados).map(([e,t])=>'<button type="button" data-sm1-estado="'+e+'" '+(!SM1.datos?'disabled':'')+'><strong>'+esc(t)+'</strong><b>'+(SM1.datos?cnt[e]:'—')+'</b></button>').join('')+'</div>'+
      '<div class="sm1-card"><p>Cobertura: fichas validadas entre las esperadas del mes, incluidas las de meta cero.</p><div class="sm1-tabla sm1-listado"><table role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Actividad o inversión</th><th role="columnheader" scope="col">Meta</th><th role="columnheader" scope="col">Avance físico</th><th role="columnheader" scope="col">Estado</th><th role="columnheader" scope="col">Unidad</th><th role="columnheader" scope="col">UM</th><th role="columnheader" scope="col">Reportado</th><th role="columnheader" scope="col">Validado</th></tr></thead><tbody role="rowgroup">'+mostrar.map(a=>{
        const f=fichas.get(a.id), r=ejec(a,f,mes,false),v=ejec(a,f,mes,true);
        const codigo=estado(a);
        const estilo=SM1.datos&&Object.hasOwn(estados,codigo)?codigo:'NEUTRO';
        return '<tr role="row"><td role="cell"><button type="button" class="sm1-actividad" data-sm1-abrir="'+esc(a.id)+'" title="Abrir ficha">'+esc(a.nombre)+'</button><br>'+esc(a.id)+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Meta</span>'+fmt(a.valores[mes],'—')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Avance físico</span>'+pct(avance(v.ejecutado,a.valores[mes]),v.ejecutado==null?lecturaValidada(r.ejecutado,v.ejecutado):'Meta no disponible')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Estado</span><span class="sm1-estado-tabla" data-estado="'+estilo+'">'+estadoFicha(a)+'</span></td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Unidad</span>'+esc(a.unidad||S.cc)+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">UM</span>'+esc(a.um)+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Reportado</span>'+fmt(r.ejecutado)+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Validado</span>'+fmt(v.ejecutado,lecturaValidada(r.ejecutado,v.ejecutado))+'</td></tr>';
      }).join('')+'</tbody></table></div>'+(!mostrar.length?'<p>No hay actividades para los filtros seleccionados.</p>':'')+'</div>';
    $('sm1Mes').onchange=e=>{SM1.mes=+e.target.value;pintarSeguimientoFisico();};
    $('sm1Estado').onchange=e=>{SM1.estado=e.target.value;pintarSeguimientoFisico();};
    $('sm1Buscar').oninput=e=>{SM1.busca=e.target.value;const p=e.target.selectionStart;pintarSeguimientoFisico();$('sm1Buscar').focus();$('sm1Buscar').setSelectionRange(p,p);};
    $('sm1Limpiar').onclick=()=>{SM1.busca='';SM1.estado='';pintarSeguimientoFisico();};
    root.querySelectorAll('[data-sm1-estado]').forEach(b=>b.onclick=()=>{SM1.estado=b.dataset.sm1Estado;pintarSeguimientoFisico();});
    root.querySelectorAll('[data-sm1-abrir]').forEach(b=>b.onclick=()=>{SM1.ficha=b.dataset.sm1Abrir;pintarSeguimientoFisico();$('sm1Volver').focus();});
    reintentar(); return;
  }
  const claveHist=JSON.stringify([k,tree.id,fichas.get(tree.id)?.version]);
  if(conectado&&SM1.datos&&SM1.hist?.clave!==claveHist){
    const solicitud={clave:claveHist,cargando:true};
    SM1.hist=solicitud;
    api('sm1Datos',{mes:mes+1,historialFicha:tree.id}).then(j=>{
      if(SM1.hist!==solicitud)return;
      solicitud.items=j?.ok===true?j.historial:null;
      solicitud.error=j?.ok!==true;
    }).catch(()=>{solicitud.error=true;}).finally(()=>{
      solicitud.cargando=false;
      if(SM1.hist===solicitud&&SM1.alcance===k&&SM1.ficha===tree.id&&$('sm1Historial')){
        // Update only the timeline: never discard values being typed in SM1/SM4.
        $('sm1Historial').innerHTML=historialFicha();
      }
    });
  }
  const f=fichas.get(tree.id), r=ejec(tree,f,mes,false),v=ejec(tree,f,mes,true);
  const indices=validado=>Array.from({length:12},(_,i)=>new Map(POIMat.lista(ejec(tree,f,i,validado)).map(n=>[n.key,n.ejecutado])));
  const idxR=indices(false), idxV=indices(true), serie=(idx,key)=>idx.map(m=>m.get(key));
  const cr=serie(idxR,tree.key), cv=serie(idxV,tree.key);
  const delta=(e,m)=>e==null||m==null?'Sin registro':fmt2(e-m);
  const resumen=(titulo,meta,rep,val,faltante='Sin registro',sinValidar=lecturaValidada(rep,val))=>'<div class="sm1-card"><h3>'+titulo+'</h3><p>Meta '+fmt(meta,'—')+' '+esc(tree.um)+'</p><div class="sm1-tabla"><table><thead><tr><th>Indicador</th><th>Reportado · UO</th><th>Validado · Planeamiento</th></tr></thead><tbody><tr><th>Ejecución</th><td>'+fmt(rep,faltante)+'</td><td>'+fmt(val,sinValidar)+'</td></tr><tr><th>Avance</th><td>'+pct(avance(rep,meta),rep==null?faltante:'Meta no disponible')+'</td><td>'+pct(avance(val,meta),val==null?sinValidar:'Meta no disponible')+'</td></tr><tr><th>Desviación</th><td>'+(rep==null?faltante:meta==null?'Meta no disponible':delta(rep,meta))+'</td><td>'+(val==null?sinValidar:meta==null?'Meta no disponible':delta(val,meta))+'</td></tr></tbody></table></div></div>';
  const habilitado=!SM1.datos?.gestionado||SM1.datos.abierto;
  const editable=habilitado&&f?.puede_editar===true, revisable=habilitado&&f?.puede_revisar===true;
  const controles=(f?.observacion?'<p class="sm1-aviso">Observación: '+esc(f.observacion)+'</p>':'')+
    ((editable||revisable||f?.estado)?'<h3 class="sm1-seccion">SM4 · Sustento</h3><div class="sm1-card" id="sm1SustentoPanel">'+
    [['sm1Sustento','Análisis y justificación','sustento'],['sm1Evidencia','Evidencia o referencia','evidencia'],['sm1Medidas','Medidas correctivas','medidas']].map(([id,l,key])=>'<label>'+l+'<textarea id="'+id+'" maxlength="2500" '+(!editable?'readonly':'')+'>'+esc(f?.[key]||'')+'</textarea></label>').join('')+
    ((editable&&['OBSERVADO','EN_CORRECCION'].includes(f.estado))?'<label>Respuesta a la observación<textarea id="sm1Respuesta" maxlength="600">'+esc(f.respuesta||'')+'</textarea></label>':f?.respuesta?'<p>Respuesta: '+esc(f.respuesta)+'</p>':'')+(f?.tiene_pdf?'<button id="sm1PdfBajar" type="button">Descargar evidencia PDF</button> ':'')+(editable?'<label>Evidencia PDF (hasta 4 MiB)<input type="file" id="sm1Pdf" accept=".pdf,application/pdf"></label><div class="poi-form-actions"><button type="button" id="sm1Cancelar">Cancelar</button><button type="button" id="sm1Formato">Descargar formato</button><button type="button" data-sm1-op="guardar">Guardar borrador</button><button type="button" class="poi-primary" data-sm1-op="remitir">Enviar a UPO</button></div>':revisable?'<label>Observación<textarea id="sm1Obs" maxlength="2500"></textarea></label><button type="button" data-sm1-op="observar">Observar</button> <button type="button" data-sm1-op="validar">Validar</button>':'')+(!editable?'<button type="button" id="sm1Formato">Descargar formato</button>':'')+' <span id="sm1Msg" role="status"></span></div>':'');
  const eventos={
    guardar:['Guardó un borrador','Registro'],
    corregir:['Guardó una corrección','Registro'],
    remitir:['Envió a UPO','Registro'],
    reenviar:['Reenvió tras subsanar','Registro'],
    observar:['Observó y devolvió la ficha','Revisión'],
    validar:['Validó la ficha','Revisión']
  };
  const reloj=new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'});
  function historialFicha(){
    const hist=SM1.hist?.clave===claveHist?SM1.hist:null, h=hist?.items;
    if(!Array.isArray(h))return '<p>'+(SM1.cargando||hist?.cargando?'Consultando historial…':hist?.error?'No se pudo consultar el historial. Vuelve a abrir la ficha.':'Historial aún no disponible en la base de pruebas.')+'</p>';
    if(!h.length)return '<p>Todavía no hay movimientos para esta ficha en el mes seleccionado.</p>';
    return '<ol class="sm1-eventos">'+h.map(ev=>{
      const key=ev.evento==='guardar'&&ev.estado==='EN_CORRECCION'?'corregir':ev.evento==='remitir'&&ev.estado==='SUBSANADO'?'reenviar':ev.evento;
      const [accion,etapa]=Object.hasOwn(eventos,key)?eventos[key]:['Actualizó la ficha',''];
      const fecha=new Date(ev.fecha||NaN), cuando=Number.isFinite(fecha.getTime())?'<time datetime="'+esc(fecha.toISOString())+'">'+esc(reloj.format(fecha))+'</time>':'';
      const estadoEv=Object.hasOwn(estados,ev.estado)?estados[ev.estado]:'Estado no reconocido';
      const motivo=ev.evento==='observar'&&typeof ev.motivo==='string'&&ev.motivo.trim()
        ? '<p class="sm1-motivo"><strong>Motivo:</strong> '+esc(ev.motivo)+'</p>' : '';
      return '<li><div><strong>'+accion+'</strong> · '+esc(estadoEv)+'</div><small>'+esc([etapa,ev.actor].filter(Boolean).join(' · '))+(cuando?' · '+cuando:'')+'</small>'+motivo+'</li>';
    }).join('')+'</ol>';
  }
  const historico=(l,s,rep)=>'<tr><th>'+l+'</th>'+s.map((x,i)=>'<td>'+fmt(x,i>mes?'—':rep?lecturaValidada(rep[i],x):'Sin registro')+'</td>').join('')+'</tr>';
  const val=(n)=>idxV[mes].get(n.key), acum=(n,idx)=>acumulado(serie(idx,n.key),mes,n.acum);
  root.innerHTML='<div class="sm1-card"><button type="button" id="sm1Volver">← Bandeja</button><h2>'+esc(tree.nombre)+'</h2><p>'+esc(tree.id)+' · '+esc(tree.unidad||S.cc)+' · '+meses[mes]+' '+esc(anio)+' · '+estadoFicha(tree)+'</p></div><h3 class="sm1-seccion">SM1 · Avance físico</h3>'+avisoHtml+
    '<div class="sm1-resumen">'+resumen('Mes · '+meses[mes],tree.valores[mes],r.ejecutado,v.ejecutado)+resumen('Acumulado · Enero a '+meses[mes],acumulado(tree.valores,mes,tree.acum),acumulado(cr,mes,tree.acum),acumulado(cv,mes,tree.acum),tree.acum===true?'Serie reportada incompleta':'Acumulación no verificada',tree.acum===true?'Serie validada incompleta':'Acumulación no verificada')+'</div>'+
    '<p>Sin registro: no hay dato informado. Cero: valor registrado. Pendiente de validación: existe un valor reportado sin conformidad. No aplica: meta cero al calcular un porcentaje. El acumulado por suma requiere una serie completa; sin método verificado no se calcula.</p>'+
    '<div class="sm1-card sm1-tabla sm1-matriz"><table role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Nivel y descripción</th><th role="columnheader" scope="col">UM</th><th role="columnheader" scope="col">Contribuye</th><th role="columnheader" scope="col">Meta</th><th role="columnheader" scope="col">Reportado</th><th role="columnheader" scope="col">Validado</th><th role="columnheader" scope="col">Meta acum.</th><th role="columnheader" scope="col">Validado acum.</th><th role="columnheader" scope="col">% mes reportado</th><th role="columnheader" scope="col">% mes validado</th><th role="columnheader" scope="col">% acum. validado</th></tr></thead><tbody role="rowgroup">'+
    POIMat.lista(r).map(n=>{const niv=['Actividad','Secuencia','Tarea','Acción'].indexOf(n.tipo), va=val(n), ma=acumulado(n.valores,mes,n.acum), av=acum(n,idxV);
      return '<tr role="row" class="sm1-n'+niv+'"><th role="rowheader" scope="row"><small>'+esc(n.tipo)+' '+esc(n.id)+'</small><br>'+esc(n.nombre)+'</th><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">UM</span>'+esc(n.um)+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Contribuye</span>'+(n.contribuye==null?'—':n.contribuye?'Sí':'No')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Meta</span>'+fmt(n.valores[mes],'—')+(n.metodo.includes('Revisar UM')?' <small class="sm1-meta-aviso">Revisar UM</small>':'')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Reportado</span>'+
       (editable&&!n.automatico?'<input inputmode="decimal" size="7" data-sm1-valor="'+esc(n.key)+'" aria-label="Ejecución de '+esc(n.id)+'" value="'+(n.ejecutado==null?'':esc(n.ejecutado))+'">':fmt(n.ejecutado))+
       '</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Validado</span>'+fmt(va,lecturaValidada(n.ejecutado,va))+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Meta acum.</span>'+fmt(ma,'—')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">Validado acum.</span>'+fmt(av,'—')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">% mes reportado</span>'+pct(avance(n.ejecutado,n.valores[mes]))+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">% mes validado</span>'+pct(avance(va,n.valores[mes]),va==null?lecturaValidada(n.ejecutado,va):'Meta no disponible')+'</td><td role="cell"><span class="sm1-etiqueta-movil" aria-hidden="true">% acum. validado</span>'+pct(avance(av,ma),n.acum===true?'Serie incompleta':'Acumulación no verificada')+'</td></tr>';
    }).join('')+'</tbody></table></div><div class="sm1-card"><h3>Histórico mensual</h3><div class="sm1-tabla"><table><thead><tr><th>Mes</th>'+meses.map(m=>'<th>'+m.slice(0,3)+'</th>').join('')+'</tr></thead><tbody>'+historico('Meta · '+esc(tree.um),tree.valores)+historico('Reportado',cr)+historico('Validado',cv,cr)+'</tbody></table></div></div>'+controles+'<h3 class="sm1-seccion">Historial de la ficha</h3><div class="sm1-card"><p>Movimientos de '+meses[mes]+' '+esc(anio)+' (hora de Lima).</p><div id="sm1Historial" aria-live="polite">'+historialFicha()+'</div></div>';
  const camposSM4=['sm1Sustento','sm1Evidencia','sm1Medidas','sm1Respuesta'];
  const captura=()=>JSON.stringify([...camposSM4.map(id=>$(id)?.value),
    ...Array.from(root.querySelectorAll('[data-sm1-valor]'),el=>el.value)]);
  const inicial=captura(), enFicha=()=>SM1.ficha===tree.id&&SM1.alcance===k;
  const volver=()=>{
    if(editable&&(captura()!==inicial||$('sm1Pdf')?.files.length)&&!window.confirm('¿Descartar los cambios que no guardaste?'))return;
    SM1.ficha='';SM1.hist=null;SM1.avisoAccion=null;pintarSeguimientoFisico();
    Array.from(root.querySelectorAll('[data-sm1-abrir]')).find(b=>b.dataset.sm1Abrir===tree.id)?.focus();
  };
  $('sm1Volver').onclick=volver;
  if($('sm1Cancelar'))$('sm1Cancelar').onclick=volver;
  const avisoAccion=SM1.avisoAccion, claveAviso=JSON.stringify([k,tree.id]);
  if(avisoAccion?.clave===claveAviso&&$('sm1Msg'))$('sm1Msg').textContent=avisoAccion.texto;
  const btnFormato=$('sm1Formato');
  if(btnFormato)btnFormato.onclick=()=>{
    if(btnFormato.disabled || !enFicha())return;
    const leer=(id,fallback='')=>$(id)?.value??fallback??'';
    let borrador=captura()!==inicial, borradorValores=false;
    const actual={...((f?.reportado||{})[mes+1]||{})};
    for(const el of root.querySelectorAll('[data-sm1-valor]')){
      const txt=el.value.trim(), valor=txt?POIMat.monto(txt):null;
      if(txt && valor===null){$('sm1Msg').textContent='Corrige la meta ejecutada antes de descargar el Excel.';el.focus();return;}
      const key=el.dataset.sm1Valor;
      if(valor!==(actual[key]??null)){borrador=true;borradorValores=true;}
      if(valor===null)delete actual[key];else actual[key]=valor;
    }
    const bases=[], fuentes=[];
    const ejecucion=Array.from({length:12},(_,i)=>{
      if(i>mes)return new Map();
      const mensual=i+1, validado=Object.hasOwn(f?.validado||{},mensual), reportado=Object.hasOwn(f?.reportado||{},mensual);
      fuentes[i]=validado?'validado':reportado?'reportado':'sin-registro';
      if(i===mes && editable && borradorValores && !validado){
        fuentes[i]='borrador';
        if(Object.keys(actual).length)bases.push(POIMat.meses[i]+' (borrador)');
        return new Map(POIMat.lista(ejecutar(tree,actual)).map(n=>[n.key,n.ejecutado]));
      }
      if(validado||reportado)bases.push(POIMat.meses[i]+(validado?' (validado)':' (reportado)'));
      return (validado?idxV:idxR)[i];
    });
    const contenido={tree,cc:S.cc,mes,anio,estado:estadoTxt(tree),borrador,ejecucion,bases,fuentes,
      sustento:leer('sm1Sustento'),evidencia:leer('sm1Evidencia'),medidas:leer('sm1Medidas'),
      respuesta:leer('sm1Respuesta',f?.respuesta)};
    const token=S.token, centro=S.cc;
    const vigente=()=>btnFormato.isConnected && enFicha() && S.token===token && S.cc===centro;
    const fin=e=>{
      if(!vigente())return;
      btnFormato.textContent='Descargar formato';btnFormato.disabled=false;
      if(e && $('sm1Msg'))$('sm1Msg').textContent='No se pudo descargar el Excel. Revisa tu conexión e inténtalo de nuevo.';
    };
    btnFormato.disabled=true;btnFormato.textContent='Preparando Excel…';
    cargarExcelJS(async()=>{
      try{
        if(!vigente())return;
        const buffer=await armarExcelSeguimientoFisico(window.ExcelJS,contenido).xlsx.writeBuffer();
        if(!vigente())return;
        const href=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
        const a=document.createElement('a'), seguro=x=>String(x).replace(/[^a-z0-9_-]/gi,'-');
        a.href=href;a.download='Seguimiento_fisico_'+seguro(centro)+'_'+seguro(tree.id)+'_'+anio+'-'+String(mes+1).padStart(2,'0')+'.xlsx';
        document.body.appendChild(a);a.click();
        setTimeout(()=>{URL.revokeObjectURL(href);a.remove();},1000);
      }catch(e){fin(e);return;}
      fin();
    },fin);
  };
  reintentar();
  if($('sm1PdfBajar')) $('sm1PdfBajar').onclick=async function(){
    const b=this,msg=$('sm1Msg'); b.disabled=true;
    try {
      const j=await api('sm1Descargar',{mes:mes+1,ficha:tree.id});
      if(!j?.ok)throw new Error(j?.error||'No se obtuvo el PDF.');
      const bytes=Uint8Array.from(atob(j.pdf),x=>x.charCodeAt(0));
      const href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})), a=document.createElement('a');
      a.href=href;a.download='Evidencia-SM1-'+String(tree.id).replace(/[^a-z0-9_-]/gi,'-')+'-'+(mes+1)+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
    } catch(e){msg.textContent=e.message||'No se obtuvo el PDF.';}
    finally{b.disabled=false;}
  };
  root.querySelectorAll('[data-sm1-op]').forEach(b=>b.onclick=async()=>{
    const op=b.dataset.sm1Op,msg=$('sm1Msg'),valores={};
    for(const el of root.querySelectorAll('[data-sm1-valor]')){
      const raw=el.value.trim();if(!raw){if(op==='remitir'){msg.textContent='Completa todas las ejecuciones. Si no hubo ejecución, registra 0.';el.focus();return;}continue;}
      const n=POIMat.monto(raw);if(n===null){msg.textContent='Ingresa un valor no negativo con hasta dos decimales.';el.focus();return;}
      valores[el.dataset.sm1Valor]=n;
    }
    const obs=$('sm1Obs')?.value.trim()||'', sustento=$('sm1Sustento').value.trim(), evidencia=$('sm1Evidencia').value.trim(), medidas=$('sm1Medidas').value.trim();
    if(op==='observar'&&!obs){msg.textContent='Escribe una observación antes de devolver la ficha.';return;}
    if(op==='validar'&&obs){msg.textContent='Borra la observación o devuelve la ficha.';return;}
    const archivo=$('sm1Pdf')?.files[0];
    if(archivo && (!/\.pdf$/i.test(archivo.name) || archivo.size>4194304)){msg.textContent='Selecciona un PDF de hasta 4 MiB.';return;}
    if(op==='remitir'&&!f?.tiene_pdf&&!archivo){msg.textContent='Adjunta el PDF de evidencia antes de remitir.';return;}
    const respuesta=$('sm1Respuesta')?.value.trim()||'';
    if(op==='remitir'&&!window.confirm('¿Enviar esta ficha a UPO para revisión?'))return;
    const seq=SM1.seq, botones=root.querySelectorAll('[data-sm1-op],#sm1Cancelar,#sm1Volver');
    botones.forEach(x=>x.disabled=true);msg.textContent=op==='remitir'?'Enviando a UPO…':'Guardando…';
    try {
      const pdf=archivo ? await new Promise((ok,err)=>{
        const fr=new FileReader();fr.onload=()=>ok(String(fr.result).split(',')[1]);fr.onerror=err;fr.readAsDataURL(archivo);
      }):undefined;
      if(seq!==SM1.seq||!enFicha())return;
      const j=await api('sm1Guardar',{op,mes:mes+1,ficha:tree.id,version:f?.version??0,valores,sustento,evidencia,medidas,observacion:obs,respuesta,pdf});
      if(seq!==SM1.seq||!enFicha())return;
      if(!j?.ok){msg.textContent=j?.error||'No se guardó.';return;}
      SM1.avisoAccion={clave:claveAviso,texto:op==='remitir'?'Ficha enviada a UPO para revisión.':
        op==='guardar'?'Borrador guardado. No se envió a UPO.':op==='validar'?'Ficha validada.':'Ficha devuelta con observación.'};
      SM1.hist=null;SM1.datos=null;SM1.error='';pintarSeguimientoFisico();
    } catch {if(seq===SM1.seq)msg.textContent='No se confirmó el cambio. Vuelve a consultar la ficha antes de repetir.';}
    finally{if(seq===SM1.seq)botones.forEach(x=>x.disabled=false);}
  });
}
