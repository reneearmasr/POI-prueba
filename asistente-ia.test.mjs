import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cortePiloto,armarResumen,validarOrden} from './supabase/functions/poi-resumen-ia/piloto.mjs';
import {crearHandler} from './supabase/functions/poi-resumen-ia/servidor.mjs';
const url='https://reneearmasr.github.io';
const vars={POI_IA_PILOTO:'true',POI_IA_MODELO:'modelo-prueba',SUPABASE_URL:'https://gqjhayjilmyqwavmwztg.supabase.co',SUPABASE_ANON_KEY:'fixture',OPENAI_API_KEY:'fixture'};
const orden=['OBSERVACION','COBERTURA','REZAGO'];
const token='TOKEN_PRIVADO_DE_PRUEBA';
const req=(body={mes:1,token},origin=url)=>new Request(url,{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)});
test('los hechos se calculan sin el modelo y las fuentes no se pueden inventar',()=>{
  const d=cortePiloto(1), r=armarResumen(d,orden,'simulacion');
  assert.equal(d.evidencias.REZAGO.brecha,34);
  assert.equal(r.modo,'simulacion');
  assert.match(r.puntos[2].hallazgo,/34 expedientes.*Causa no documentada/);
  assert.match(r.puntos[1].hallazgo,/no se considera cero/);
  assert.match(r.puntos[0].fuente,/SIM-AOI-02/);
  assert.equal(validarOrden(['REZAGO','REZAGO','COBERTURA']),false);
  assert.throws(()=>cortePiloto(13));
});
test('servidor verifica sesión cada vez y nunca envía datos reales al modelo',async()=>{
  let api=0, calls=0;
  const server=crearHandler({env:k=>vars[k],fetcher:async(u,p)=>{
    if(u.includes('/rpc/')){
      api++;
      assert.equal(JSON.parse(p.body).p.token,token);
      return Response.json({ok:true,roles_v2:true,sesion:{rol:'ADMIN',nombre:'PERSONA_REAL'},fichas:['FICHA_REAL']});
    }
    calls++;
    assert.match(u,/^https:\/\/api\.openai\.com\//);
    assert.doesNotMatch(p.body,/TOKEN_PRIVADO|PERSONA_REAL|FICHA_REAL/);
    assert.equal(JSON.parse(p.body).store,false);
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({orden})}]}]});
  }});
  const res=await server(req());assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{ok:true,modo:'ia',mes:1,orden});
  assert.equal((await server(req())).status,200); assert.equal(api,2);assert.equal(calls,1);
  assert.equal((await server(req({mes:1,token,cifras:[1]}))).status,400);
  assert.equal((await server(req({mes:1,token},'https://otro.test'))).status,403);
});
test('rol no autorizado, configuración apagada y salida del modelo inválida no se aceptan',async()=>{
  const denied=crearHandler({env:k=>vars[k],fetcher:async u=>{
    assert.match(u,/\/rpc\//);
    return Response.json({ok:true,roles_v2:true,sesion:{rol:'UNIDAD'}});
  }});
  assert.equal((await denied(req())).status,403);
  const off=crearHandler({env:()=>undefined,fetcher:async()=>{throw Error('No debe consultar');}});
  assert.equal((await off(req())).status,503);
  const invalid=crearHandler({env:k=>vars[k],fetcher:async u=>Response.json(u.includes('/rpc/')
    ?{ok:true,roles_v2:true,sesion:{rol:'ADMIN'}}
    :{status:'completed',output:[{content:[{type:'output_text',text:'{"orden":["OTRO","REZAGO","OBSERVACION"]}'}]}]})});
  assert.equal((await invalid(req())).status,502);
});
test('la vista muestra el modo de prueba y entrega solo el escenario ficticio al exportador',async()=>{
  const {JSDOM}=await import('jsdom').catch(()=>({JSDOM:requireJSDOM()}));
  const {readFileSync}=await import('node:fs');
  const w=new JSDOM('<main id="as"></main>',{runScripts:'outside-only'}).window;
  w.fixture=await import('./supabase/functions/poi-resumen-ia/piloto.mjs');
  w.eval(`let exported;
    const POIPptx={descargar:async (d,ok)=>{if(ok()) window.exported=d;return true;}};
    `+readFileSync('asistente-ia.js','utf8').replace("import('./supabase/functions/poi-resumen-ia/piloto.mjs')","Promise.resolve(window.fixture)")+
    `\nPOIResumenIA.montar({host:document.querySelector('main'),mesActual:1,vigente:()=>true,habilitada:false});`);
  await new Promise(r=>setImmediate(r));
  const id=k=>w.document.getElementById(k);
  assert.equal(id('poiIaReal').hidden,true);
  id('poiIaGenerar').click();
  assert.match(id('poiIaEstado').textContent,/Simulación por reglas, sin IA/);
  assert.match(id('poiIaResumen').textContent,/SIM-AOI-01/);
  id('poiIaPptx').click();await new Promise(r=>setImmediate(r));
  assert.equal(w.exported.centro,'Unidad simulada');assert.equal(w.exported.analisis.modo,'simulacion');
  id('poiIaMes').value='2';id('poiIaMes').dispatchEvent(new w.Event('change'));
  assert.equal(id('poiIaPptx').hidden,true);
  w.close();
});
function requireJSDOM(){return requireCjs('jsdom').JSDOM;}
import {createRequire} from 'node:module';
const requireCjs=createRequire(import.meta.url);
