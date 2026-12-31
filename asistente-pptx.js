/* Descarga local. No transmite la consulta ni las fichas a otro servicio. */
const POIPptx = (() => {
  let carga;
  const url='https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js';
  function cargar() {
    if (!carga) carga=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=url;
      s.integrity='sha384-qb0Xhi7LLYpvW1HCK6oMrmDLSY9sy7vwm6ZlV6KjtrlL9yg30+YN4neTwnmX+Kp8';
      s.crossOrigin='anonymous';
      s.referrerPolicy='no-referrer';
      const fallo=()=>{clearTimeout(timer);s.remove();reject(new Error('No se pudo cargar el generador.'));};
      const timer=setTimeout(fallo,12000);
      s.onerror=fallo;
      s.onload=()=>{clearTimeout(timer);if(typeof window.PptxGenJS==='function') resolve(window.PptxGenJS);else fallo();};
      document.head.append(s);
    }).catch(e=>{carga=null;throw e;});
    return carga;
  }
  const azul='0A2E57', celeste='1D61A6', claro='EDF5FC', gris='42566D';
  const fmt=v=>Number.isFinite(v)?v.toLocaleString('es-PE'):'No disponible';
  const estadoOrden=['Validado','Por revisar','Subsanado y reenviado','Por subsanar','En corrección','Borrador','Sin registro','Estado no reconocido'];
  const textoCorto=(v,max)=>{
    const s=String(v??'').replace(/\s+/g,' ').trim();
    return s.length>max?s.slice(0,max-1)+'…':s;
  };
  function preparar(pptx, dato) {
    pptx.layout='LAYOUT_WIDE';
    pptx.title='Seguimiento físico del POI';
    pptx.subject='Consulta de seguimiento físico';
    pptx.company='ATU';
    const base=(etiqueta,titulo,sub)=>{
      const s=pptx.addSlide(); s.background={color:'FFFFFF'};
      const caja=(x,y,w,h,color)=>s.addShape(pptx.ShapeType.rect,{x,y,w,h,line:{transparency:100},fill:{color}});
      const txt=(t,x,y,w,h,extra={})=>s.addText(String(t),{x,y,w,h,fontFace:'Aptos',fontSize:14,color:azul,margin:0,breakLine:false,valign:'mid',...extra});
      caja(0,0,13.333,.17,celeste);
      txt(etiqueta,.55,.34,12,.25,{fontSize:11,bold:true,color:celeste,charSpacing:1});
      txt(titulo,.55,.76,12.2,.67,{fontSize:30,bold:true});
      txt(sub,.55,1.53,12.2,.36,{fontSize:13,color:gris});
      caja(.55,7.02,12.2,.015,'C7D9EB');
      txt(textoCorto(dato.fuente+' | '+dato.centro+' | '+dato.mes+' '+dato.periodo,155),.55,7.09,12.2,.23,{fontSize:9,color:gris});
      return {s,caja,txt};
    };
    const {caja,txt}=base('ATU  /  ASISTENTE POI','Seguimiento físico del POI',
      textoCorto(dato.mes+' '+dato.periodo+'  ·  Centro de costo: '+dato.centro+'  ·  '+dato.corte,138));
    [[String(dato.total),'Fichas del ámbito'],[dato.validadas+' de '+dato.total,'Validadas en el ámbito'],[String(dato.filas.length),'Resultados de la consulta']].forEach(([n,label],i)=>{
      const x=.55+i*4.13;caja(x,2.17,3.94,1.28,claro);
      txt(n,x+.2,2.33,3.5,.48,{bold:true,fontSize:28});
      txt(label,x+.2,2.92,3.5,.26,{fontSize:13,color:gris});
    });
    txt('Estados en los resultados',.55,3.78,12,.34,{fontSize:18,bold:true});
    const conteo=new Map(); dato.filas.forEach(f=>conteo.set(f.estado,(conteo.get(f.estado)||0)+1));
    estadoOrden.filter(k=>conteo.has(k)).forEach((k,i)=>{
      txt(k+'  ·  '+conteo.get(k),.58+(i%2)*6.1,4.26+Math.floor(i/2)*.36,5.8,.28,{fontSize:14});
    });
    txt('Las cifras de cobertura corresponden al ámbito completo; el detalle respeta los filtros de la consulta.',
      .55,6.15,12.1,.46,{fontSize:11,color:gris});
    if(dato.analisis){
      const {txt,caja}=base('ATU  /  PILOTO CON DATOS SIMULADOS','Hallazgos y acciones sugeridas',
        dato.analisis.modo==='ia'?'Priorización con IA · borrador para revisión':'Simulación por reglas, sin IA · borrador para revisión');
      dato.analisis.puntos.forEach(({hallazgo,accion,fuente},i)=>{
        const y=2.07+i*1.47;
        caja(.55,y,12.2,1.23,i%2?'F6F9FC':claro);
        txt((i+1)+'. '+hallazgo,.75,y+.12,11.8,.29,{fontSize:14,bold:true});
        txt(accion,.75,y+.51,11.8,.28,{fontSize:12});
        txt('Fuente: '+fuente,.75,y+.89,11.8,.2,{fontSize:10,color:gris});
      });
    }
    for(let i=0;i<dato.filas.length;i+=4){
      const {caja,txt}=base('ATU  /  ASISTENTE POI','Detalle de actividades',
        'Resultados '+(i+1)+' a '+Math.min(i+4,dato.filas.length)+' de '+dato.filas.length+' · '+dato.mes+' '+dato.periodo);
      dato.filas.slice(i,i+4).forEach((f,j)=>{
        const y=2+j*1.18;
        caja(.55,y,12.2,1.06,j%2?'F6F9FC':claro);
        txt(textoCorto(f.nombre||'Denominación no disponible',185),.75,y+.07,11.8,.4,{fontSize:14,bold:true,fit:'shrink'});
        txt(f.aoi+'  ·  '+f.estado,.75,y+.5,11.8,.2,{fontSize:11,color:celeste,bold:true});
        const metrica=f.metricas;
        const valores=metrica ? 'Meta: '+fmt(metrica.meta)+(metrica.um?' '+metrica.um:'')+
          '  |  Reportado: '+(metrica.rep==null?'Sin registro':fmt(metrica.rep))+
          '  |  Validado: '+(metrica.val==null?'Sin dato validado':fmt(metrica.val)) : 'Meta y avance no disponibles en esta consulta.';
        txt(textoCorto(valores,160),.75,y+.77,11.8,.21,{fontSize:10,color:gris});
      });
    }
    return pptx;
  }
  async function descargar(dato,vigente) {
    if(!dato.filas.length||!vigente()) return false;
    const Gen=await cargar();
    if(!vigente()) return false;
    const bytes=await preparar(new Gen(),dato).write({outputType:'blob'});
    if(!vigente()) return false;
    const u=URL.createObjectURL(bytes);
    const a=document.createElement('a');a.href=u;
    const centro=String(dato.centro).replace(/[^A-Za-z0-9_-]+/g,'_').slice(0,40);
    a.download='POI_Fisico_'+dato.periodo+'_'+String(dato.numeroMes).padStart(2,'0')+'_'+centro+'.pptx';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),1000);
    return true;
  }
  return {preparar,descargar};
})();
