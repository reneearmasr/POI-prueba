/* Separates action contribution workflow from approved physical programming. */
window.POIContribucion = (function () {
  'use strict';
  function boton(n) {
    if (!S.data?.contribucion_disponible || n.tipo !== 'Acción' || !n.ao || !n.codigo) return '';
    return '<button type="button" class="mat-btn" data-contrib-ao="'+esc(n.ao)+'" data-contrib-codigo="'+esc(n.codigo)+'" data-contrib-nombre="'+esc(n.nombre || '')+'">Contribución PG/PEI</button>';
  }
  function nodo(tag,text) {
    var el=document.createElement(tag);
    if (text!=null) el.textContent=text;
    return el;
  }
  // Refleja los responsables por campo del flujo. La API conserva la autoridad para operar.
  function rolValidador(campo) {
    return ['tipo','variable'].includes(campo) ? 'Jefatura UPO' : 'Sectorista UPO';
  }
  function resumen(seccion, campos) {
    var total=campos.length, validados=campos.filter(function(f){return f.estado==='Validado';}).length;
    var p=nodo('p',validados+' de '+total+' campos validados. '+(validados===total?'Trazabilidad validada.':'Validación pendiente.'));
    var pasos=nodo('dl');
    [['producto','Producto o resultado'],['medio','Medio de verificación']].forEach(function(par){
      var f=campos.find(function(x){return x.campo===par[0];});
      if(f) pasos.append(nodo('dt',par[1]),nodo('dd',(f.valor || 'Sin registro')+' · '+f.estado+' · Valida: '+rolValidador(f.campo)));
    });
    seccion.append(p,pasos);
  }
  function abrir(b) {
    var previo=document.getElementById('dlgContribPoi');
    if (previo?.open) previo.close();
    var token=S.token, cc=S.cc, periodo=S.per;
    var base={ao:b.dataset.contribAo,codigo:b.dataset.contribCodigo,cc:cc,periodo:periodo};
    var dlg=nodo('dialog'); dlg.id='dlgContribPoi'; dlg.className='dlg';
    dlg.setAttribute('aria-labelledby','titContribPoi');
    var titulo=nodo('h2','Contribución PG/PEI'); titulo.id='titContribPoi';
    var cuerpo=nodo('div'), estado=nodo('p'); estado.setAttribute('role','status');
    var cerrar=nodo('button','Cerrar'); cerrar.type='button'; cerrar.className='btn sec sm';
    cerrar.onclick=function(){ dlg.close(); };
    dlg.append(titulo,nodo('p','Actividad '+base.ao+' · Acción '+base.codigo+' · '+b.dataset.contribNombre+' · '+cc+' · '+periodo),estado,cuerpo,cerrar);
    document.body.append(dlg);
    dlg.addEventListener('close',function(){ dlg.remove(); if(b.isConnected) b.focus(); });
    dlg.showModal();
    function vigente(){return dlg.open&&S.token===token&&S.cc===cc&&S.per===periodo;}
    function cargar(aviso){
      estado.textContent='Cargando contribuciones…';
      return api('contribucionDatos',base).then(function(j){
        if(!vigente()){if(dlg.open) dlg.close();return;}
        if(!j.ok){ estado.textContent=j.error || 'No se pudo consultar.';return; }
        estado.textContent=aviso||'';
        cuerpo.replaceChildren();
        if (!j.campos.some(function(f){return f.grupo==='PG';})) cuerpo.append(nodo('p','Sin vínculo exacto con una intervención del Plan de Gestión.'));
        if (!j.campos.some(function(f){return f.grupo==='PEI';})) cuerpo.append(nodo('p','Sin correspondencia autorizada con un indicador PEI.'));
        var secciones=new Map();
        j.campos.forEach(function(f){
          var llave=JSON.stringify([f.grupo,f.referencia]), seccion=secciones.get(llave);
          if(!seccion){
            seccion=nodo('fieldset');
            var nombreVinculo=f.grupo==='PG'?'Intervención PG '+f.referencia:'Indicador PEI '+f.referencia+' · '+f.nombre;
            seccion.append(nodo('legend',nombreVinculo));
            resumen(seccion,j.campos.filter(function(x){return x.grupo===f.grupo&&x.referencia===f.referencia;}));
            cuerpo.append(seccion);secciones.set(llave,seccion);
          }
          var fila=nodo('div');
          var nombre=nodo(f.puede_formular?'label':'strong',f.etiqueta);
          var msg=nodo('span',' · '+f.estado+' · Valida: '+rolValidador(f.campo)+(f.responsable_pendiente?' · Responsable sin asignar':''));
          fila.append(nombre,msg);
          var entrada;
          if(f.puede_formular){
            entrada=nodo('textarea');
            entrada.className='inp'; entrada.rows=2;
            entrada.maxLength=2000; entrada.value=f.valor;
            entrada.setAttribute('aria-label',f.etiqueta);
            nombre.append(entrada);
          } else fila.append(nodo('p',f.valor || 'Sin registro'));
          function operacion(op,titulo){
            var boton=nodo('button',titulo); boton.type='button'; boton.className='btn sec sm';
            boton.onclick=function(){
              if(!vigente()){if(dlg.open) dlg.close();return;}
              var extra=Object.assign({},base,{op:op,revision:f.revision,grupo:f.grupo,referencia:f.referencia,campo:f.campo});
              if(op==='formular'){
                extra.valor=entrada.value.trim();
                if(extra.valor.length<1||extra.valor.length>2000){estado.textContent='Ingresa entre 1 y 2000 caracteres.';entrada.focus();return;}
              }
              cuerpo.querySelectorAll('button').forEach(function(e){e.disabled=true;});
              estado.textContent='Guardando…';
              api('contribucionGuardar',extra).then(function(j){
                if(!vigente()){if(dlg.open) dlg.close();return;}
                if(j.ok) return cargar(op==='validar'?'Campo validado.':op==='conformar'?'Conformidad registrada.':'Formulación registrada.');
                estado.textContent=j.error || 'No se guardó el cambio.';
              }).catch(function(){if(vigente())estado.textContent='Sin conexión. No se confirmó la operación.';})
              .finally(function(){if(vigente())cuerpo.querySelectorAll('button').forEach(function(e){e.disabled=false;});});
            };
            fila.append(boton);
          }
          if(f.puede_formular) operacion('formular','Guardar formulación');
          if(f.puede_conformar) operacion('conformar','Dar conformidad');
          if(f.puede_validar) operacion('validar','Validar');
          seccion.append(fila);
        });
      }).catch(function(){if(vigente()) estado.textContent='No se pudo consultar. Revisa la conexión.';});
    }
    cargar();
  }
  document.addEventListener('click',function(ev){
    var b=ev.target.closest?.('[data-contrib-ao][data-contrib-codigo]');
    if(b) abrir(b);
  });
  return {boton:boton};
})();
