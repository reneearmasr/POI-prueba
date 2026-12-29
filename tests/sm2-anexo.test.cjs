const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../poimat.js'),'utf8'),ctx);
const P=ctx.POIMat;
const meses=(junio=0,diciembre=0)=>[0,0,0,0,0,junio,0,0,0,0,0,diciembre];
const n=(tipo,key,fuente,hijos=[],contribuye=true,um='BENEFICIARIO')=>({tipo,key,id:key,fuente,hijos,contribuye,um,acum:true});
test('anexo recalcula tarea, secuencia y actividad con contribución y conserva el PA2 original',()=>{
  const accion=n('Acción','I',meses(33,43));
  const tarea=n('Tarea','T',meses(60,44),[accion,n('Acción','J',meses(2,1)),n('Acción','K',meses(100,100),[],false,'INFORME')]);
  const seq=n('Secuencia','S',meses(60,44),[tarea]);
  const ao=n('Actividad','A',meses(null,null),[seq]);
  const base=P.calcular(ao);
  const anterior=JSON.stringify(base);
  const res=P.comparacion(base,'I',meses(34,43));
  let current=res.raiz;
  for(let i=0;i<3;i++,current=current.hijos[0]){
    assert.equal(current.antes[5],35);
    assert.equal(current.despues[5],36);
    assert.equal(current.despues[11],44);
    assert.equal(P.anual(current.despues,true),80);
  }
  assert.equal(current.antes[5],33);
  assert.equal(P.anual(current.antes,true),76);
  assert.equal(P.anual(current.despues,true),77);
  assert.equal(JSON.stringify(base),anterior);
  assert.ok(res.avisos.some(a=>a.includes('puede diferir')));
});
test('anexo evita agregar unidades distintas y no convierte incompletos en cero',()=>{
  const accion=n('Acción','I',meses(33,43),[],true,'INFORME');
  const tarea=n('Tarea','T',meses(null,1),[accion]);
  const seq=n('Secuencia','S',meses(null,1),[tarea]);
  const res=P.comparacion(P.calcular(seq),'I',meses(34,43));
  assert.equal(res.raiz.bloqueado,true);
  assert.equal(res.raiz.despues[5],null);
  assert.ok(res.avisos.some(a=>a.includes('unidades de medida compatibles')));
});

test('anexo combina varias metas directas en el mismo recálculo',()=>{
  const tarea=n('Tarea','T',meses(35,2),[n('Acción','I',meses(33,2)),n('Acción','J',meses(2))]);
  const cambios=new Map([['I',meses(34,2)],['J',meses(5,1)]]);
  const result=P.comparacion(P.calcular(tarea),null,null,cambios).raiz;
  assert.equal(result.antes[5],35);
  assert.equal(result.despues[5],39);
  assert.equal(result.antes[11],2);
  assert.equal(result.despues[11],3);
  assert.equal(P.anual(result.despues,true),42);
});
