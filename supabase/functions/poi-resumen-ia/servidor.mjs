import {cortePiloto,generadores,validarOrden} from './piloto.mjs';

const perfilPiloto='ADMIN';
const baseUrl='https://gqjhayjilmyqwavmwztg.supabase.co';
const origen='https://reneearmasr.github.io';
const cab={'Access-Control-Allow-Origin':origen,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'content-type','Vary':'Origin','Cache-Control':'no-store'};
const json=(status,payload)=>Response.json(payload,{status,headers:cab});

export function crearHandler({env,fetcher=fetch}){
  // El dataset es fijo: se reutiliza un orden por mes y se evitan llamadas simultáneas repetidas.
  const cache=new Map();
  async function priorizar(mes,modelo,key){
    const sim=cortePiloto(mes);
    const respuesta=await fetcher('https://api.openai.com/v1/responses',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(15000),
      body:JSON.stringify({model:modelo,store:false,max_output_tokens:500,
        instructions:'Prioriza hallazgos de este ejercicio ficticio de seguimiento del POI. Ordena los tres códigos por urgencia para Planeamiento. Devuelve cada código una vez. No inventes cifras, causas ni recomendaciones.',
        input:JSON.stringify(sim.evidencias),
        text:{format:{type:'json_schema',name:'orden_hallazgos',strict:true,schema:{type:'object',additionalProperties:false,
          required:['orden'],properties:{orden:{type:'array',items:{type:'string',enum:generadores}}}}}}})
    });
    if(!respuesta.ok) throw new Error('Proveedor no disponible.');
    const r=await respuesta.json();
    if(r.status!=='completed'||!Array.isArray(r.output)) throw new Error('Respuesta incompleta.');
    const bloques=r.output.flatMap(o=>Array.isArray(o.content)?o.content:[]);
    const salida=bloques.filter(x=>x.type==='output_text');
    if(bloques.some(x=>x.type==='refusal')||salida.length!==1) throw new Error('Salida no válida.');
    const orden=JSON.parse(salida[0].text)?.orden;
    if(!validarOrden(orden)) throw new Error('Referencias no válidas.');
    return orden;
  }
  return async req=>{
    if(req.headers.get('Origin')!==origen) return json(403,{ok:false,error:'Origen no habilitado.'});
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cab});
    if(req.method!=='POST') return json(405,{ok:false,error:'Método no permitido.'});
    const key=env('OPENAI_API_KEY'), modelo=env('POI_IA_MODELO'), anon=env('SUPABASE_ANON_KEY');
    if(env('POI_IA_PILOTO')!=='true'||env('SUPABASE_URL')?.replace(/\/$/,'')!==baseUrl||!key||!modelo||!anon) {
      return json(503,{ok:false,error:'El piloto con IA no está habilitado.'});
    }
    let b;
    try{
      // Interrumpe una carga que supere 2 KiB antes de parsearla.
      if(!req.body) return json(400,{ok:false,error:'Datos inválidos.'});
      const reader=req.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
      let n=0, raw='';
      while(true){
        const {done,value}=await reader.read();
        if(done) break;
        if((n+=value.byteLength)>2048){ await reader.cancel();return json(413,{ok:false,error:'Solicitud demasiado grande.'}); }
        raw+=decoder.decode(value,{stream:true});
      }
      b=JSON.parse(raw+decoder.decode());
    }catch{return json(400,{ok:false,error:'Datos inválidos.'});}
    if(!b||Object.keys(b).sort().join(',')!=='mes,token'||!Number.isInteger(b.mes)||b.mes<1||b.mes>12
      ||typeof b.token!=='string'||b.token.length<16||b.token.length>1024){
      return json(400,{ok:false,error:'Datos inválidos.'});
    }
    try{
      // El token del portal nunca se envía al modelo. La API POI valida rol y vigencia.
      const auth=await fetcher(baseUrl+'/rest/v1/rpc/poi_api_prueba',{
        method:'POST',headers:{apikey:anon,Authorization:'Bearer '+anon,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(5000),body:JSON.stringify({p:{accion:'datos',token:b.token,cc:'',periodo:'2027'}})
      });
      const a=auth.ok?await auth.json():null;
      if(a?.ok!==true||a?.roles_v2!==true||a?.sesion?.rol!==perfilPiloto) {
        return json(403,{ok:false,error:'Se requiere una sesión ADMIN habilitada.'});
      }
      if(!cache.has(b.mes)) cache.set(b.mes,priorizar(b.mes,modelo,key).catch(e=>{cache.delete(b.mes);throw e;}));
      return json(200,{ok:true,modo:'ia',mes:b.mes,orden:await cache.get(b.mes)});
    }catch{return json(502,{ok:false,error:'La IA no está disponible en este momento.'});}
  };
}
