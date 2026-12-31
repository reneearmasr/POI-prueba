/* Dataset ficticio y contrato compartidos por interfaz y servidor. */
const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre'];
export const generadores=['REZAGO','OBSERVACION','COBERTURA'];
export function cortePiloto(mes){
  if(!Number.isInteger(mes)||mes<1||mes>12) throw new Error('Mes inválido.');
  const filas=[
    {aoi:'SIM-AOI-01',nombre:'Gestión de expedientes (simulada)',estado:'Validado',
      metricas:{meta:100,rep:65+mes,val:65+mes,um:'expedientes'}},
    {aoi:'SIM-AOI-02',nombre:'Inspecciones programadas (simulada)',estado:'Por subsanar',
      metricas:{meta:20,rep:mes,val:null,um:'inspecciones'}},
    {aoi:'SIM-AOI-03',nombre:'Asistencia técnica (simulada)',estado:'Sin registro',
      metricas:{meta:8,rep:null,val:null,um:'asistencias'}}
  ];
  const m=filas[0].metricas;
  return {
    centro:'Unidad simulada',periodo:2027,mes:meses[mes-1],numeroMes:mes,
    total:filas.length,validadas:filas.filter(f=>f.estado==='Validado').length,
    corte:'Consulta preliminar · datos simulados',fuente:'SM1/SM4 simulados · no es un reporte institucional',filas,
    evidencias:{
      REZAGO:{tipo:'brecha validada',brecha:m.meta-m.val,causa:'no documentada'},
      OBSERVACION:{tipo:'ficha observada, sin avance validado'},
      COBERTURA:{tipo:'ficha pendiente de registro'}
    }
  };
}
export function validarOrden(res){
  return Array.isArray(res) && res.length===generadores.length && new Set(res).size===generadores.length
    && res.every(v=>generadores.includes(v));
}
export function armarResumen(dato,orden,modo){
  if(!validarOrden(orden)||!['ia','simulacion'].includes(modo)) throw new Error('Respuesta no válida.');
  const [a,b,c]=dato.filas;
  const hechos={
    REZAGO:{fuente:a.aoi+' · SM1/SM4 simulados',
      hallazgo:'Brecha validada de '+dato.evidencias.REZAGO.brecha+' expedientes. Causa no documentada.',
      accion:'Revisar el sustento de la desviación y acordar una medida de recuperación.'},
    OBSERVACION:{fuente:b.aoi+' · SM1 simulado',
      hallazgo:'Ficha observada. Tiene avance reportado, pero aún no validado.',
      accion:'Subsanar la observación y reenviar la ficha a UPO.'},
    COBERTURA:{fuente:c.aoi+' · SM1 simulado',
      hallazgo:'Ficha sin registro. Su avance no se considera cero.',
      accion:'Solicitar a la unidad el registro de la ejecución.'}
  };
  return {modo,cobertura:dato.validadas+' de '+dato.total+' fichas validadas (simulación).',puntos:orden.map(k=>hechos[k])};
}
