const {JSDOM}=require('jsdom'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
test('las metas sin presupuesto 2027 no cuentan ni se muestran, y reaparecen con crédito, recursos o AOI',()=>{
  const src=readFileSync('index.html','utf8').replace(/\r\n/g,'\n'),tomar=n=>src.match(new RegExp('\\nfunction '+n+'\\([\\s\\S]*?\\n}\\n'))[0],linea=n=>src.match(new RegExp('\\nfunction '+n+'\\(.*\\n'))[0];
  const {window:w}=new JSDOM('',{runScripts:'outside-only'});
  w.eval('var YS=[2027,2028,2029],S={data:{}},r2=function(n){return Math.round((+n||0)*100)/100};'+linea('partidasDe')+linea('apmP')+tomar('sinPpto')+linea('aosVis'));
  const vis=(ao,partidas=[],recursos=[])=>{w.S.data={aos:[{id_ao:'A',sec_func:'SIN LEY',aoi:'',...ao}],partidas,recursos};return w.aosVis().length;};
  assert.equal(vis({}),0);
  assert.equal(vis({},[{id_ao:'A',apm_2027:0,apm_2028:31256,programado_vigente:0}]),0);
  assert.equal(vis({},[{id_ao:'A',apm_2027:0,programado_vigente:500}]),1);
  assert.equal(vis({},[],[{id_ao:'A'}]),1);
  assert.equal(vis({aoi:'AOI1'}),1);
  assert.equal(vis({sec_func:'0066'}),1);
  w.close();
});
