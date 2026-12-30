/* Corte mensual único: navegación y puertas de control verificadas por la API. */
'use strict';
var POICorte=(()=>{
  let solicitud=0;
  const rolesGlobales=['ADMIN','JEFE_UPO','JEFE_OPP','JEFE_UP'];
  const e=v=>esc(v==null?'':String(v));
  const num=v=>typeof v==='number'?v.toLocaleString('es-PE',{maximumFractionDigits:2}):'—';
  const mesNombre=m=>new Intl.DateTimeFormat('es-PE',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2030,m-1,1)));
  function estados(d,u){
    const todas=d.unidades||[], n=todas.length;
    const sm3=u?!!u.sm3:n>0&&todas.every(x=>x.sm3);
    const fichas=u?u.esperadas>0&&u.validadas===u.esperadas:n>0&&todas.every(x=>x.esperadas>0&&x.validadas===x.esperadas);
    const ceplan=u?!!u.ceplan:n>0&&todas.every(x=>x.ceplan);
    return [!!d.activo,sm3,fichas,ceplan,!!d.cerrado];
  }
  function accion(d,{rol,cc}){
    const u=d.unidades?.find(x=>x.cc===cc), [meta,sm3,fichas,ceplan,cerrado]=estados(d,u);
    if(cerrado)return null;
    if(rol==='ADMIN'&&!cc){
      if(!meta)return ['cerrarMeta','Cerrar y congelar meta','Versión o referencia de la programación aprobada'];
      if(sm3&&fichas&&ceplan)return ['consolidar','Consolidar corte UPO','Referencia del informe mensual'];
      if(!d.abiertoSM1 && d.unidades.length)return ['abrirSM1','Abrir registro físico',''];
    }
    if(!u)return null;
    if(fichas&&!ceplan&&['ADMIN','UNIDAD'].includes(rol))return ['constancia','Registrar constancia CEPLAN','Número de reporte CEPLAN o cargo verificable'];
    if(!sm3 && ['ADMIN','SEC_UP'].includes(rol))return ['fijarSM3','Fijar SM3 del mes','Referencia del extracto validado por Presupuesto'];
    return null;
  }
  function render(d,ctx){
    const labels=['Meta física cerrada','SM3 del mes','SM1/SM4 validados','Constancia CEPLAN','Consolidado UPO'];
    const responsables=['Administrador del corte','Presupuesto','Unidad orgánica y sectorista UPO','Unidad orgánica','Administrador del corte (consolidado UPO)'];
    const u=d.unidades?.find(x=>x.cc===ctx.cc), ok=estados(d,u), a=accion(d,ctx);
    const filas=(d.unidades||[]).map(x=>{
      const f=x.sm3?.financiera, v=f?.unidades?.find(y=>y.cc===x.cc);
      return '<tr><th scope="row">'+e(x.cc)+'</th><td>'+(!f?'Pendiente de confirmación':e(x.sm3.referencia)+(f.simulado?' · Simulado':'')+
        '<br><small>Corte: '+e(f.fecha)+' · Devengado: '+num(v?.dev)+' · PIM: '+num(v?.pim)+
        ' · Partidas comparables: '+num(v?.comparadas)+'/'+num(v?.partidas)+'</small>')+
        '</td><td>'+num(x.validadas)+' / '+num(x.esperadas)+'</td><td>'+e(x.ceplan?.referencia||'Pendiente')+'</td></tr>';
    }).join('');
    const n=(d.unidades||[]).length, listas=(d.unidades||[]).filter(x=>x.esperadas>0&&x.validadas===x.esperadas).length;
    const tabla='<div class="tw"><table class="cm-tabla"><thead><tr><th>Unidad</th><th>SM3 fijado</th><th>Fichas validadas</th><th>CEPLAN</th></tr></thead><tbody>'+filas+'</tbody></table></div>';
    return '<div class="poi-inicio-cab"><div><h2>Corte mensual único</h2><p>'+e(mesNombre(ctx.mes))+' '+e(ctx.periodo)+' · '+e(ctx.cc||'Institucional')+'</p></div>'+
      '<span class="poi-inicio-chip">'+(d.cerrado?'Consolidado':d.activo?'En seguimiento':'Sin iniciar')+'</span></div>'+
      '<ol class="poi-inicio-pasos cm-pasos">'+labels.map((l,i)=>'<li'+(ok[i]?' class="listo"':'')+'><strong>'+e(l)+'</strong><p>'+
        (ok[i]?'Completado':i===1&&d.activo?'Pendiente para el cierre':i===2&&d.abiertoSM1?'Registro abierto':i===ok.indexOf(false)&&!d.activo?'Siguiente paso':'Pendiente')+'</p><small>'+e(responsables[i])+'</small></li>').join('')+'</ol>'+
      (d.versionMeta?'<p class="hint">Referencia de la meta congelada: <strong>'+e(String(d.versionMeta).replace(/[.\s]+$/,''))+'</strong>.</p>':'<p>Este mes no tiene un corte gestionado. Si ya operó como piloto anterior, se conserva por separado.</p>')+
      (d.activo&&!ok[1]?'<p class="hint">El registro físico no requiere SM3. El SM3 del mismo mes sí es obligatorio para el cierre consolidado. Si el extracto no identifica partidas de una unidad, Presupuesto debe conciliar la diferencia. No se registra como ejecución cero.</p>':'')+
      // Con varias unidades la tabla va plegada: el resumen dice cuántas ya validaron sus fichas.
      (!filas?'':n===1?tabla:'<details class="cm-unidades"><summary>Avance por unidad <small>'+listas+' de '+n+' con todas sus fichas validadas</small></summary>'+tabla+'</details>')+
      (u && !d.cerrado && d.abiertoSM1 && ['ADMIN','UNIDAD','SEC_UPO'].includes(ctx.rol)?
        '<p><button type="button" class="btn sec" data-cm-seguir>Abrir seguimiento de este mes</button></p>':'')+
      (a?'<form data-cm-form><fieldset><legend>'+e(a[1])+'</legend>'+
        (a[2]?'<label>'+e(a[2])+' <input class="inp" name="referencia" maxlength="300" required></label>':'')+
        '<button type="submit" class="btn">Confirmar '+e(a[1].toLowerCase())+'</button></fieldset></form>':'')+
      (d.informe?'<p>Informe mensual: <strong>'+e(d.informe)+'</strong>.</p>':'')+
      (d.consolidado?.length?'<button class="btn sec" type="button" data-cm-descarga>Descargar consolidado del corte (Excel)</button>':'')+
      '<p class="msg" data-cm-msg role="status"></p>';
  }
  function libroCorte(xlsx,d,ctx){
    const wb=xlsx.utils.book_new();
    const agregar=(nombre,rows)=>xlsx.utils.book_append_sheet(wb,xlsx.utils.aoa_to_sheet(rows),nombre);
    agregar('Corte',[
      ['Campo','Valor'],['Periodo',ctx.periodo],['Mes',ctx.mes],['Ámbito',ctx.cc||'Institucional'],
      ['Versión PA2 congelada',d.versionMeta],['Informe del corte UPO',d.informe],
      ['Fuente financiera','Extracto SIAF congelado · SM3'],['Fuente física','Fichas SM1 y SM4 validadas'],
      ['CEPLAN','Constancia registrada por referencia. No implica sincronización con CEPLAN.']
    ]);
    agregar('Ejecución física',[
      ['Centro','AOI','Unidad de medida','Meta congelada','Ejecutado validado','Versión de ficha','Sustento SM4','Medidas SM4'],
      ...(d.consolidado||[]).flatMap(u=>(u.fisica||[]).map(r=>[u.cc,r.aoi,r.um,r.meta,r.ejecutado,r.fichaVersion,r.sustento,r.medidas]))
    ]);
    const ref=new Map((d.consolidado||[]).map(u=>[u.cc,u.sm3?.referencia]));
    const fuentes=ctx.cc?(d.consolidado||[]).map(u=>u.sm3?.financiera).filter(Boolean):[d.financieraInstitucional].filter(Boolean);
    agregar('Ejecución financiera',[
      ['Centro','Fecha de corte SIAF','Fecha de carga','Origen','PIM','Devengado acumulado','Partidas SIAF',
        'Partidas conciliadas','Solo PA3','Devengado comparable','PA3 comparable','Referencia SM3'],
      ...fuentes.flatMap(f=>(f.unidades||[]).map(r=>[r.cc||'Sin centro inequívoco',f.fecha,f.cargado,f.simulado?'Simulado':'No marcado como simulado',
        r.pim,r.dev,r.partidas,r.comparadas,r.solo_pa3,r.dev_par,r.prg_par,ref.get(r.cc)]))
    ]);
    agregar('Constancias CEPLAN',[['Centro','Referencia','Fecha de registro'],
      ...(d.consolidado||[]).map(u=>[u.cc,u.ceplan?.referencia,u.ceplan?.fecha])]);
    return wb;
  }
  async function pintar(root,opts={}){
    if(!root||!S.data?.roles_v2||!S.sesion)return;
    const turno=++solicitud, token=S.token, cc0=S.cc;
    const ctx={rol:S.sesion.rol,cc:opts.institucional?'':cc0,periodo:Number(S.per),mes:opts.mes||S.inicioMes+1};
    if(!ctx.cc&&!rolesGlobales.includes(ctx.rol))return;
    const vigente=()=>root.isConnected&&turno===solicitud&&token===S.token&&cc0===S.cc&&ctx.periodo===Number(S.per);
    const call=(op,referencia='')=>api('corteMensual',{op,referencia,mes:ctx.mes,institucional:!ctx.cc});
    root.innerHTML='<p role="status">Consultando corte mensual…</p>';
    try{
      const d=await call('estado');
      if(!vigente())return;
      if(!d?.ok){root.innerHTML='<h2>Corte mensual único</h2><p>Aún no está disponible para este ámbito. Verifica que la migración de pruebas esté instalada.</p>';return;}
      root.innerHTML=render(d,ctx);
      const form=root.querySelector('[data-cm-form]'), a=accion(d,ctx), msg=root.querySelector('[data-cm-msg]');
      const seguir=root.querySelector('[data-cm-seguir]');
      if(seguir)seguir.onclick=()=>{SM1.mes=ctx.mes-1;SM1.datos=null;SM1.error='';irTab('sgm');};
      const boton=root.querySelector('[data-cm-descarga]');
      if(boton)boton.onclick=()=>{
        if(!vigente())return;
        cargarXlsx(()=>{
          if(!vigente())return;
          try {
            const xlsx=window.XLSX;
            xlsx.writeFile(libroCorte(xlsx,d,ctx),'POI_Corte_'+ctx.periodo+'-'+String(ctx.mes).padStart(2,'0')+'.xlsx');
          } catch {msg.textContent='No se pudo generar el Excel de este corte.';}
        });
      };
      if(form)form.onsubmit=async ev=>{
        ev.preventDefault();
        if(!vigente())return;
        if(!window.confirm(a[1]+' para '+mesNombre(ctx.mes)+' de '+ctx.periodo+' · '+(ctx.cc||'Institucional')+'?'))return;
        const btn=form.querySelector('button');btn.disabled=true;
        try{
          const r=await call(a[0],form.elements.referencia?.value.trim()||'');
          if(!vigente())return;
          if(!r?.ok){msg.textContent=r?.error||'No se pudo registrar el paso.';return;}
          await pintar(root,opts);
        }catch{if(vigente())msg.textContent='No se pudo confirmar. Actualiza antes de repetir.';}
        finally{btn.disabled=false;}
      };
    }catch{if(vigente())root.textContent='No se pudo consultar el corte mensual.';}
  }
  return {render,accion,estados,pintar,libroCorte};
})();
