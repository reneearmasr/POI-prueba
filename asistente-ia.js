/* Previsualización aislada: nunca combina datos de la prueba con consultas reales. */
const POIResumenIA=(()=>{
  function montar({host,mesActual,vigente,token,habilitada}){
    const caja=document.createElement('section');
    caja.innerHTML='<hr><h3>Resumen de seguimiento físico · piloto</h3>'+
      '<p>Usa una unidad ficticia. No incluye fichas reales ni información financiera.</p>'+
      '<label for="poiIaMes">Mes simulado</label> <select id="poiIaMes" class="inp"></select> '+
      '<button type="button" class="btn sec sm" id="poiIaGenerar">Generar resumen de prueba</button> '+
      '<button type="button" class="btn sec sm" id="poiIaReal" hidden>Generar resumen con IA</button> '+
      '<button type="button" class="btn sec sm" id="poiIaPptx" hidden>Descargar PowerPoint de prueba</button>'+
      '<p id="poiIaEstado" role="status"></p><div id="poiIaResumen"></div>';
    host.append(caja);
    const q=id=>caja.querySelector('#'+id);
    const mes=q('poiIaMes'), generar=q('poiIaGenerar'), real=q('poiIaReal'), ppt=q('poiIaPptx');
    const estado=q('poiIaEstado'), resumen=q('poiIaResumen');
    let seq=0, modelo=null;
    const activo=()=>vigente()&&host.contains(caja);
    const limpiar=()=>{
      seq++; modelo=null; ppt.hidden=true; ppt.disabled=false; generar.disabled=false;
      real.disabled=false; resumen.replaceChildren(); estado.textContent='';
    };
    mes.onchange=limpiar;
    const poner=(tag,t,lugar=resumen)=>{
      const e=document.createElement(tag);e.textContent=t;lugar.append(e);return e;
    };
    mes.disabled=true;generar.disabled=true;
    import('./supabase/functions/poi-resumen-ia/piloto.mjs').then(mod=>{
      if(!activo()) return;
      for(let n=1;n<=12;n++){
        const o=poner('option',mod.cortePiloto(n).mes,mes);o.value=String(n);
      }
      mes.value=String(mesActual||1);
      mes.disabled=false;generar.disabled=false;real.hidden=!habilitada;
      async function producir(usarIA){
        if(!activo()) return;
        limpiar();
        const id=seq, n=Number(mes.value);
        const aun=()=>activo()&&id===seq&&Number(mes.value)===n;
        generar.disabled=true;real.disabled=true;
        estado.textContent=usarIA?'Priorizando hallazgos ficticios…':'Preparando la simulación…';
        try{
          const dato=mod.cortePiloto(n);
          let orden=mod.generadores;
          if(usarIA){
            const r=await fetch('https://gqjhayjilmyqwavmwztg.supabase.co/functions/v1/poi-resumen-ia',{
              method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
              body:JSON.stringify({mes:n,token}),signal:AbortSignal.timeout(22500)
            });
            const j=await r.json();
            if(!r.ok||j?.modo!=='ia'||j?.mes!==n||!mod.validarOrden(j.orden)) throw new Error();
            orden=j.orden;
          }
          if(!aun()) return;
          dato.analisis=mod.armarResumen(dato,orden,usarIA?'ia':'simulacion');
          modelo=dato;
          estado.textContent=(usarIA?'Priorizado por IA con datos simulados. ':'Simulación por reglas, sin IA. ')+
            'Revisa el borrador antes de descargar.';
          poner('strong',dato.mes+' '+dato.periodo+' · '+dato.analisis.cobertura);
          const lista=poner('ol','');
          for(const v of dato.analisis.puntos){
            const li=poner('li',v.hallazgo,lista);
            poner('div','Acción sugerida: '+v.accion,li);
            poner('small','Fuente: '+v.fuente,li);
          }
          ppt.hidden=false;
        }catch{
          if(aun()) estado.textContent=usarIA?'No se pudo generar con IA. Puedes probar la simulación por reglas.':'No se pudo preparar la simulación.';
        }finally{if(aun()){generar.disabled=false;real.disabled=false;}}
      }
      generar.onclick=()=>producir(false);
      real.onclick=()=>producir(true);
      ppt.onclick=async()=>{
        const d=modelo, ok=()=>activo()&&d&&modelo===d;
        if(!ok()||ppt.disabled) return;
        ppt.disabled=true;
        try { if(await POIPptx.descargar(d,ok)&&ok()) estado.textContent='PowerPoint de prueba generado.'; }
        catch {if(ok()) estado.textContent='No se pudo descargar el PowerPoint.';}
        finally {if(ok()) ppt.disabled=false;}
      };
    }).catch(()=>{if(activo()) estado.textContent='No se pudo cargar el piloto de reportes.';});
  }
  return {montar};
})();
