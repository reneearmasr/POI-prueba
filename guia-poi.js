/* Guía de ayuda del portal. Respuestas escritas a mano: no usa IA, no consulta la API y no guarda datos.
   Cada pregunta: t tema · q pregunta · k palabras clave · r respuesta corta · p pasos [texto, control que se señala]
   · n nota · ir módulo (y grupo de Mis Solicitudes) · rel relacionadas · solo 'u' (unidad) o 'r' (revisión). {Y} = primer año. */
'use strict';
var GuiaPOI = (() => {
  const TEMAS = [
    ['prog', 'Programación', 'Actividades, metas, tareas y recursos'],
    ['reg', 'Mi registro', 'Completar, enviar y corregir'],
    ['nmp', 'Notas de modificación', 'Crédito, anulación y restricciones'],
    ['cert', 'Certificaciones', 'Solicitudes, locadores y ajustes'],
    ['fis', 'Seguimiento físico', 'Avance del mes y reprogramación'],
    ['err', 'Mensajes y errores', 'Qué significan y cómo resolverlos'],
    ['rev', 'Revisar y atender', 'Para sectoristas y responsables'],
    ['xls', 'Descargas y cuenta', 'Excel, historial y contraseña'],
    ['glo', 'Glosario', 'Siglas y términos del POI']
  ];
  const ITEMS = {
    actividad: {t:'prog', q:'¿Cómo creo una actividad operativa?', k:'nueva agregar registrar aoi', solo:'u',
      r:'La creas con su primera meta y sin crédito. El sec_func se asigna solo.',
      p:[['En Programación, presiona «+ Actividad nueva».','#bActN'],
        ['Completa los datos y elige la cadena funcional programática. Si ninguna corresponde, déjala «Por definir».','#anCad'],
        ['Si CEPLAN ya te dio el código AOI, escríbelo. Si no, se usa uno provisional.','#anCod'],
        ['Presiona «Crear actividad».','#actN button[type=submit]'],
        ['Completa su PA 1 y agrega sus tareas (PA 2) y recursos (PA 3).','']],
      n:'Los recursos nuevos se guardan con S/ 0. Reciben crédito con una nota de modificación.', ir:['prog'], rel:['meta','secfunc','eliminar','codigo']},
    meta: {t:'prog', q:'¿Cómo agrego una meta a una actividad que ya existe?', k:'nueva crear secuencia sec_func', solo:'u',
      r:'Cada meta es un sec_func dentro de la misma actividad operativa.',
      p:[['En Programación, ubica la actividad y presiona «+ Meta nueva».','.bMetaN'],
        ['Escribe el nombre de la meta y su unidad de medida.',''],
        ['Confirma. El sec_func se asigna solo y queda por confirmar por el sectorista de Presupuesto.','']],
      ir:['prog'], rel:['actividad','secfunc','tarea']},
    tarea: {t:'prog', q:'¿Cómo agrego tareas y acciones en el PA 2?', k:'nueva crear subtarea meta fisica secuencia', solo:'u',
      r:'Se agregan desde el PA 2 de la actividad. Puedes registrar varias en un solo guardado.',
      p:[['En Programación, abre la actividad y despliega «PA 2 · Programación física de las metas».','details.pa2d > summary'],
        ['Presiona «+ Tareas» en la secuencia, o «+ Acciones» en la tarea.','[data-alta-modo="tarea"]'],
        ['Escribe el nombre, la unidad de medida y las metas de cada mes. Los meses en blanco quedan en cero.','[data-alta-modo] ~ form, .mat-alta form'],
        ['Marca «Contribuye al nivel superior» si suma a la meta de arriba, y «Meta acumulable» si los meses se suman.',''],
        ['Presiona «Guardar lote».','.mat-alta form button[type=submit]']],
      n:'Si tu registro ya fue enviado o validado, el botón dirá «Enviar a UPO»: UPO revisa el lote y el PA 2 vigente no cambia todavía.', ir:['prog'], rel:['recurso','sinmeta','actividad']},
    recurso: {t:'prog', q:'¿Cómo agrego un recurso nuevo?', k:'crear pa3 pa 3 bien servicio clasificador insumo', solo:'u',
      r:'Se agrega en el PA 3 con S/ 0. El crédito llega después, con una nota de modificación.',
      p:[['En Programación, abre la actividad y despliega «PA 3 · Programación financiera de las metas».','details.pa3d > summary'],
        ['En la tarea que corresponde, presiona «+ recurso».','.r-addt'],
        ['Escribe el nombre, la unidad y elige el clasificador. La fuente se completa sola.','.r-par'],
        ['Presiona «Guardar actividad» o «Guardar meta». El recurso queda con S/ 0 en {Y}.','.bSave'],
        ['Solicita su crédito con una nota de modificación.',''],
        ['Con la nota aprobada, solicita su certificación.','']],
      ir:['prog'], rel:['bloqueado','nota','certificar']},
    bloqueado: {t:'prog', q:'¿Por qué no puedo cambiar los montos de {Y}?', k:'bloqueado bloqueados editar modificar importe pa3 candado',
      r:'Los montos de {Y} ya responden a la Ley de Presupuesto. Solo cambian con una nota de modificación aprobada.',
      p:[['Si el recurso no existe, agrégalo primero en el PA 3 con S/ 0.','details.pa3d > summary'],
        ['Registra una nota de modificación con el crédito y la anulación que necesitas.',''],
        ['Cuando OPP la apruebe, los montos se actualizan solos.','']],
      n:'Los dos años siguientes sí se programan en el PA 3, dentro del techo de cada partida.', ir:['prog'], rel:['nota','recurso']},
    codigo: {t:'prog', q:'¿Cómo reemplazo el código provisional de la actividad?', k:'aoi ceplan aoi-n asignar cambiar', solo:'u',
      r:'Cuando CEPLAN asigne el código definitivo, lo registras en la ficha PA 1.',
      p:[['En Programación, abre la actividad con código provisional (AOI-N…) y su ficha PA 1.',''],
        ['Escribe el código de CEPLAN, con la forma AOI00171700016.','.x-cod'],
        ['Presiona «Asignar código» y confirma.','.bCod']],
      n:'Después ya no se puede cambiar en esa pantalla. Revísalo antes de confirmar.', ir:['prog'], rel:['actividad']},
    eliminar: {t:'prog', q:'¿Cómo elimino una actividad o meta creada por error?', k:'borrar quitar cancelar anular deshacer', solo:'u',
      r:'Usa el botón rojo. Solo aparece en lo que se creó desde el portal.',
      p:[['En Programación, ubica la actividad que creaste.',''],
        ['Presiona «Eliminar actividad». Si la actividad tiene varias metas nuevas, también verás «Eliminar meta» dentro de cada meta.','.bDelN'],
        ['Lee el aviso y confirma.','']],
      n:'Se borran también sus tareas y recursos, y no se puede deshacer. Tu área puede hacerlo mientras el registro esté abierto y Presupuesto no haya confirmado el sec_func.', ir:['prog'], rel:['noelimina','actividad']},
    noelimina: {t:'prog', q:'¿Por qué no aparece el botón para eliminar?', k:'borrar rojo no sale falta quitar actividad meta',
      r:'Porque la actividad no cumple alguna de estas condiciones.',
      l:['Se creó desde el portal. Lo que viene de la Ley o del POI cargado no se elimina.','Su sec_func sigue por confirmar.','El registro de tu área está abierto. Si está cerrado o en revisión, el botón sale deshabilitado.'],
      n:'Aunque el botón aparezca, no se elimina si ya tiene una nota, una certificación, un borrador o un vínculo con el Plan de Gestión.', ir:['prog'], rel:['eliminar','noeditar']},
    secfunc: {t:'prog', q:'¿Qué significa sec_func «por confirmar»?', k:'numero automatico confirmar siaf meta quien',
      r:'El portal asignó el número que sigue al último de la data del SIAF. Falta que el sectorista de Presupuesto (UP) lo verifique.',
      l:['Tú no tienes que hacer nada para confirmarlo.','Mientras tanto puedes completar la ficha, las tareas y los recursos.','Si el número cambia al confirmarse, se actualiza en la meta, sus tareas, recursos y solicitudes.'],
      ir:['prog'], rel:['meta','eliminar']},
    paquees: {t:'prog', q:'¿Qué se registra en el PA 1, PA 2 y PA 3?', k:'formato formatos diferencia ficha fisica financiera',
      r:'Son las tres partes de la programación de cada actividad.',
      l:['PA 1: la ficha. Descripción, indicador, medio de verificación, beneficiarios y ubigeo.','PA 2: la programación física. Secuencias, tareas y acciones con sus metas por mes.','PA 3: la programación financiera. Los recursos de cada tarea, con su clasificador, fuente y monto por mes.'],
      ir:['prog'], rel:['tarea','recurso','incompleta']},

    enviar: {t:'reg', q:'¿Cómo envío mi programación a OPP?', k:'remitir validar validacion terminar registro', solo:'u',
      r:'Se envía el registro completo de tu centro de costo, no actividad por actividad.',
      p:[['En Programación, revisa que tus actividades digan «Completa».',''],
        ['Baja al final de la página y busca «Registro del centro de costo».','#regBox'],
        ['Presiona «Enviar a OPP para validación» y confirma.','[data-rg="enviar"]']],
      n:'Después de enviar ya no podrás modificar tu programación, salvo que OPP la observe o la habilite.', ir:['prog'], rel:['incompleta','noeditar','observado']},
    incompleta: {t:'reg', q:'¿Por qué mi actividad figura incompleta?', k:'falta pendiente completa completar no esta amarillo',
      r:'La etiqueta de cada actividad indica qué falta. Solo se mide {Y}.',
      l:['«PA 1»: falta la descripción, el indicador o el medio de verificación.','«PA 2 (sin meta)»: ninguna tarea representativa de primer nivel tiene meta en {Y}.','«PA 3»: lo programado no cuadra con el techo de alguna partida (se acepta hasta S/ 1 de diferencia).','«cuadre CMN»: lo programado no coincide con el CMN del SIGA.'],
      n:'Los dos años siguientes en cero no la dejan incompleta.', ir:['prog'], rel:['sinmeta','cuadre','cmn']},
    noeditar: {t:'reg', q:'¿Por qué ya no puedo editar mi programación?', k:'bloqueado cerrado deshabilitado modificar enviado validado gris botones',
      r:'Depende del estado de tu registro, que ves al final de Programación.',
      l:['Enviado a OPP: está en revisión. Espera la respuesta.','Validado: pide a OPP que habilite el registro si necesitas un cambio.','Cerrado: pide a OPP que lo habilite.','En registro u Observado: sí puedes editar.'],
      ir:['prog'], rel:['observado','enviar','bloqueado']},
    observado: {t:'reg', q:'¿Qué hago si OPP observó mi programación?', k:'observacion corregir subsanar devolver reenviar', solo:'u',
      r:'El registro se vuelve a abrir para que corrijas.',
      p:[['En Programación, baja hasta «Registro del centro de costo» y lee la observación.','#regBox'],
        ['Corrige lo indicado y guarda cada actividad.',''],
        ['Presiona otra vez «Enviar a OPP para validación».','[data-rg="enviar"]']],
      ir:['prog'], rel:['incompleta','enviar']},

    nota: {t:'nmp', q:'¿Cómo hago una nota de modificación presupuestaria?', k:'nmp solicitud credito anulacion habilitar trasladar mover presupuesto monto cambiar falta aumentar', solo:'u',
      r:'Eliges las actividades, cambias los montos de sus recursos y el portal arma el Anexo 01.',
      p:[['En Mis Solicitudes, entra a notas de modificación y elige la actividad y el sec_func.','#nSelAct'],
        ['Presiona «+ Agregar actividad». Repite con cada actividad que participa.','#bAddRow'],
        ['En el Anexo 03, escribe el monto actualizado de cada mes. Si es mayor que el vigente es crédito; si es menor, anulación.','#nAos'],
        ['Si cambia la meta física, actualiza sus tareas en el Anexo 02.','#nAos'],
        ['Revisa el Anexo 01: en cada fuente, los créditos deben igualar a las anulaciones.','#nA01'],
        ['Escribe la justificación del crédito y de la anulación.','#sC'],
        ['Presiona «Enviar a OPP».','#bSendNmp']],
      n:'«Guardar avance» conserva el borrador, pero no lo envía ni cambia tu programación.', ir:['nmp','sNmp'], rel:['restringidos','credito','firma','norecurso']},
    credito: {t:'nmp', q:'¿Cuál es la diferencia entre crédito y anulación?', k:'habilitar habilitada habilitadora neto aumentar disminuir',
      r:'Son los dos lados de una misma modificación.',
      l:['Crédito: la partida es habilitada, recibe presupuesto.','Anulación: la partida habilita a otra, cede presupuesto.','En cada fuente de financiamiento, el total de créditos debe ser igual al total de anulaciones.'],
      ir:['nmp','sNmp'], rel:['nota','saldo','diferencia']},
    restringidos: {t:'nmp', q:'¿Qué clasificadores están restringidos?', k:'restringida restringidas ley 32750 prohibido limite cas remuneraciones consultoria partida',
      r:'El portal los marca con «Restringida» antes de que los modifiques. Estas son las reglas que aplica:',
      f:() => typeof LIM_LEY !== 'undefined' && String(S.per) === '2027' ? LIM_LEY.map(x => x[2]) : ['Consulta con la OPP antes de modificar las partidas marcadas como restringidas.'],
      n:'Si corresponde una excepción de la Ley, el formulario te deja elegirla. Susténtala en la justificación.', ir:['nmp','sNmp'], rel:['nota','credito']},
    norecurso: {t:'nmp', q:'¿Por qué no encuentro mi recurso en la nota?', k:'falta no aparece no sale nuevo agregar',
      r:'La nota solo muestra recursos que ya existen en el PA 3.',
      p:[['En Programación, agrega el recurso en el PA 3 de la actividad.','details.pa3d > summary'],
        ['Guárdalo con S/ 0.','.bSave'],
        ['Vuelve a la nota: aparecerá listo para recibir crédito.','']],
      ir:['prog'], rel:['recurso','nota']},
    firma: {t:'nmp', q:'Aprobaron mi nota, ¿qué sigue?', k:'aprobada firma pdf sgd jefe despues descargar', solo:'u',
      r:'Falta la firma y el envío formal.',
      p:[['En Mis Solicitudes, ubica la nota aprobada.','#nList'],
        ['Presiona «Descargar nota para firma (PDF)».','[data-pdf]'],
        ['Hazla firmar por el jefe de tu unidad.',''],
        ['Remítela a la OPP por el SGD.','']],
      ir:['nmp','sNmp'], rel:['certificar','nota']},
    notaobs: {t:'nmp', q:'¿Cómo corrijo una nota observada?', k:'observada observacion subsanar reenviar', solo:'u',
      r:'Se corrige la misma nota, sin empezar otra.',
      p:[['En Mis Solicitudes, ubica la nota observada y lee el motivo.','#nList'],
        ['Presiona «Corregir».','[data-nc]'],
        ['Haz los cambios y vuelve a enviarla.','#bSendNmp']],
      ir:['nmp','sNmp'], rel:['nota','diferencia']},

    certificar: {t:'cert', q:'¿Cómo solicito una certificación?', k:'ccp certificado credito presupuestario pedir solicitud', solo:'u',
      r:'Eliges los recursos del PA 3 y completas la cuantía de cada uno.',
      p:[['En Mis Solicitudes, entra a certificación y elige la actividad, el sec_func y la tarea.','#ctAct'],
        ['Marca los recursos y presiona «Agregar a la solicitud».','#bCtPon'],
        ['Escribe el asunto y la justificación.','#ctAs'],
        ['Completa el detalle y la cuantía de cada línea.','#ctDetTit'],
        ['Presiona «Enviar a…». El botón indica quién la revisa primero.','#bCertGo']],
      n:'La cuantía no puede superar el saldo por certificar del recurso. El sustento (TdR, pedido SIGA y otros) se adjunta por el SGD.', ir:['nmp','sCert'], rel:['aquien','locadores','ampliar']},
    aquien: {t:'cert', q:'¿A quién llega primero mi solicitud de certificación?', k:'quien revisa oa ua ogrh opp deriva circuito flujo demora plazo',
      r:'Primero la revisa OA u OGRH, según el gasto, y luego pasa a OPP.',
      l:['OA (o UA): bienes, servicios y activos.','OGRH: personal, pensiones, CAS y practicantes.','OPP: la recibe cuando OA u OGRH la deriva. La UP la atiende en un máximo de 2 días hábiles desde que la recibe por el SGD.'],
      n:'Mientras está en trámite, el monto ya descuenta tu saldo. Si la observan, el saldo se libera.', ir:['nmp','sCert'], rel:['certificar','certobs']},
    locadores: {t:'cert', q:'¿Cómo registro a los locadores?', k:'locador servicios personas dni importar excel lista plantilla armadas', solo:'u',
      r:'En la solicitud de certificación, cada persona tiene su propia ficha. Puedes escribirlas o importarlas desde tu Excel.',
      p:[['Agrega el recurso de locadores a la solicitud de certificación.','#ctAct'],
        ['En ese recurso, presiona «Ingresar locadores».','[data-lz-ab]'],
        ['Indica cuántos son y presiona «Crear filas», o usa «Importar mi Excel».','[data-lz-cr]'],
        ['Si importas, revisa qué columna corresponde a cada campo antes de aceptar.','[data-lz-im]'],
        ['Usa «Aplicar a todos» para copiar los datos comunes.','[data-lz-ap]']],
      n:'Cuantía = armadas × pago por armada.', ir:['nmp','sCert'], rel:['certificar']},
    certobs: {t:'cert', q:'¿Cómo corrijo una certificación observada?', k:'observada observacion subsanar reenviar rechazada', solo:'u',
      r:'Se corrige la misma solicitud. Al observarla, el saldo quedó libre.',
      p:[['En Mis Solicitudes, entra a certificación y baja hasta la lista de solicitudes.',''],
        ['Lee la observación y presiona «Corregir».','[data-cr]'],
        ['Haz los cambios y envíala de nuevo.','#bCertGo']],
      ir:['nmp','sCert'], rel:['aquien','certificar']},
    ampliar: {t:'cert', q:'¿Cómo amplío o rebajo una certificación aprobada?', k:'ampliacion rebaja reducir aumentar anular modificar', solo:'u',
      r:'Se pide sobre la certificación aprobada y sigue el mismo circuito.',
      p:[['En Mis Solicitudes, entra a certificación y ubica la que está aprobada.',''],
        ['Presiona «Ampliar» o «Rebajar».','[data-aa]'],
        ['Escribe cuánto cambia en cada línea y envía.','#ajBox']],
      n:'La ampliación no puede superar el saldo por certificar. En una rebaja, el saldo se libera cuando OPP la aprueba.', ir:['nmp','sCert'], rel:['certificar','aquien']},

    avance: {t:'fis', q:'¿Cómo registro el avance físico del mes?', k:'agregar mes sm1 sm4 ejecucion meta reportar seguimiento evidencia pdf', solo:'u',
      r:'Se registra una ficha por actividad y por mes, con su sustento.',
      p:[['En Seguimiento físico, elige el mes.','#sm1Mes'],
        ['Presiona el nombre de la actividad para abrir su ficha.','[data-sm1-abrir]'],
        ['Escribe la ejecución de cada acción o tarea. Si no hubo ejecución, registra 0.','[data-sm1-valor]'],
        ['Completa el sustento (SM4) y adjunta la evidencia en PDF, de hasta 4 MiB.','#sm1Pdf'],
        ['Presiona «Enviar a UPO».','[data-sm1-op="remitir"]']],
      n:'«Guardar borrador» conserva lo escrito, pero no lo envía.', ir:['sgm'], rel:['fichaobs','mescerrado','reprogramar']},
    fichaobs: {t:'fis', q:'¿Cómo subsano una ficha observada?', k:'observada observacion corregir devuelta upo respuesta', solo:'u',
      r:'Corriges la misma ficha y respondes a la observación.',
      p:[['En Seguimiento físico, filtra por estado para ver las observadas.','#sm1Estado'],
        ['Abre la ficha y lee la observación.','[data-sm1-abrir]'],
        ['Corrige y escribe tu «Respuesta a la observación».','#sm1Respuesta'],
        ['Presiona «Enviar a UPO» otra vez.','[data-sm1-op="remitir"]']],
      ir:['sgm'], rel:['avance']},
    mescerrado: {t:'fis', q:'¿Por qué el mes está en solo consulta?', k:'corte cerrado no puedo registrar avance bloqueado ventana',
      r:'Porque ese mes no tiene una ventana de registro abierta para tu unidad, o su corte ya se consolidó.',
      l:['Verifica que elegiste el mes correcto.','Si tu unidad debe registrar ese mes, consulta con tu sectorista de UPO.'],
      ir:['sgm'], rel:['avance']},
    reprogramar: {t:'fis', q:'¿Cómo pido una reprogramación física?', k:'sm2 cambiar meta fisica meses folio', solo:'u',
      r:'Se solicita con el formato SM2. La ventana es del 20 al 25.',
      p:[['En Reprogramación, elige la actividad.','#sm2-actividad'],
        ['Edita la fila «Reprogramación» en los meses habilitados.','#sm2-matriz'],
        ['Escribe el sustento: qué cambia y por qué.','#sm2-sustento'],
        ['Envía la solicitud a UPO. Recibirás un número de folio.','#sm2-enviar']],
      n:'El envío no cambia la programación vigente. El borrador se pierde al recargar la página, así que descarga el formato si vas a dejarlo para después.', ir:['sm2'], rel:['folio','avance']},
    folio: {t:'fis', q:'¿Dónde veo cómo va mi reprogramación?', k:'sm2 folio estado seguimiento solicitud historial',
      r:'En Mis Solicitudes (o Bandeja), en el grupo de reprogramación física. También puedes buscar el número de folio en esta página, en «Buscar fichas y folios».',
      ir:['nmp','sSm2'], rel:['reprogramar']},

    diferencia: {t:'err', q:'«Diferencia S/…» en el Anexo 01', k:'no cuadra creditos anulaciones fuente nota igual',
      r:'En esa fuente, los créditos no igualan a las anulaciones.',
      l:['Revisa la fuente que indica el cuadro: cada una debe cuadrar por separado.','Ajusta los montos del Anexo 03 hasta que diga «Cuadra».'],
      ir:['nmp','sNmp'], rel:['credito','nota']},
    saldo: {t:'err', q:'«Supera el saldo disponible»', k:'anulacion excede certificado tramite monto saldo',
      r:'Quieres anular más de lo que la partida tiene libre.',
      l:['Saldo disponible = PIM − certificado − lo que está en trámite (certificaciones y otras notas).','Reduce la anulación o usa otra partida.','Si parte del certificado ya no se usará, solicita primero su rebaja.'],
      ir:['nmp','sNmp'], rel:['ampliar','nota']},
    entero: {t:'err', q:'«Debe ser monto entero»', k:'decimales centimos redondear nota',
      r:'El crédito o la anulación de cada partida va sin céntimos. Ajusta los meses para que el total de la partida sea un número entero.',
      ir:['nmp','sNmp'], rel:['nota']},
    sinmeta: {t:'err', q:'«Falta PA 2 (sin meta {Y})»', k:'meta fisica cero representativa incompleta',
      r:'El portal no encuentra una meta física en {Y} para la actividad.',
      l:['Revisa en el PA 2 que al menos una tarea de primer nivel tenga metas en {Y}.','Esa tarea debe contribuir a la meta de la actividad.'],
      ir:['prog'], rel:['tarea','incompleta']},
    cuadre: {t:'err', q:'«Falta PA 3»: no cuadra con el techo', k:'ley apm techo programado diferencia partida cuadre',
      r:'Lo programado en alguna partida no coincide con su techo en {Y}: la Ley de Presupuesto más las notas aprobadas.',
      p:[['En Programación, abre la meta que tiene el aviso y su PA 3.',''],
        ['Mira el cuadro «Cuadre con el techo» y ubica la partida con diferencia.','.cq'],
        ['Los montos de {Y} no se editan ahí. Consulta con tu sectorista de Presupuesto si corresponde una nota de modificación.','']],
      ir:['prog'], rel:['incompleta','bloqueado']},
    cmn: {t:'err', q:'«Falta cuadre CMN»', k:'cuadro necesidades siga abastecimiento multianual no coincide',
      r:'Lo programado en bienes, servicios o activos no coincide con el CMN cargado del SIGA.',
      p:[['Entra a CMN y revisa las partidas con diferencia.','#cmnBox'],
        ['Coordina con Abastecimiento si el dato por corregir está en el SIGA.','']],
      n:'Si la diferencia viene solo de una nota aprobada, verás «CMN por actualizar»: es un aviso y no deja incompleta la actividad.', ir:['cmn'], rel:['incompleta']},
    conflicto: {t:'err', q:'Aparece «Sin conexión» o no se confirma el guardado', k:'internet red error conexion no guarda duplicado',
      r:'No repitas el envío de inmediato: puede haberse registrado.',
      l:['Revisa tu conexión y recarga la página con F5.','Verifica en la lista o en Historial si el cambio quedó registrado.','Si no está, repite la operación.'],
      rel:['historial']},

    rprog: {t:'rev', q:'¿Cómo valido u observo la programación de un área?', k:'registro opp aprobar validar observar habilitar cerrar', solo:'r',
      r:'Lo hace el administrador del portal (OPP), por centro de costo.',
      p:[['En Programación, elige el centro de costo en la cabecera.','#selCc'],
        ['Baja hasta «Registro del centro de costo».','#regBox'],
        ['Usa «Validar» u «Observar». Si observas, escribe qué debe corregir.','[data-rg="validar"], [data-rg="observar"]']],
      n:'«Habilitar edición» vuelve a abrir el registro de un área ya enviada, validada o cerrada.', ir:['prog'], rel:['rsf','rnota']},
    rsf: {t:'rev', q:'¿Cómo confirmo el sec_func de una meta nueva?', k:'confirmar siaf numero presupuesto up sectorista', solo:'r',
      r:'Lo confirma el sectorista de Presupuesto (UP), después de verificarlo en el SIAF.',
      p:[['En Programación, elige el centro y abre la meta que dice «por confirmar».','.sf-p'],
        ['Escribe el sec_func según el SIAF. Si coincide, déjalo igual.','.sf-c'],
        ['Presiona «Confirmar sec_func».','.bSf']],
      n:'Después ya no se puede cambiar en esa pantalla.', ir:['prog'], rel:['secfunc']},
    racceso: {t:'rev', q:'¿Cómo doy acceso a una persona?', k:'cuenta usuario registro solicitud aprobar clave contraseña nuevo', solo:'r',
      r:'La persona pide su cuenta con «Solicitar acceso», en la pantalla de ingreso. La OPP la aprueba en la Bandeja.',
      p:[['En Bandeja, entra a «Solicitudes de acceso».','[data-bandeja-grupo="sAcc"]'],
        ['Revisa sus datos y confirma con la jefatura de la unidad que trabaja ahí.','#bandejaAcceso'],
        ['Verifica el rol y el centro de costo.','[data-acc-rol]'],
        ['Usa «Aprobar» o «No aprobar».','[data-acc-ok]']],
      n:'El portal no envía correos: avísale cuando la apruebes.', ir:['nmp','sAcc'], rel:['rnota']},
    rprevia: {t:'rev', q:'¿Qué es la revisión previa del asistente?', k:'asistente sugerencia observar conforme preparar sectorista', solo:'r',
      r:'El asistente de UP o UPO revisa primero y deja su sugerencia. El sectorista decide.',
      p:[['En Bandeja, entra al tipo de solicitud.','#bandejaGrupos'],
        ['El asistente usa «Preparar revisión» y elige «Conforme» u «Observar», con su comentario.','[data-previa-abrir]'],
        ['El sectorista ve la sugerencia en la misma solicitud y la atiende.','[data-previa]']],
      n:'La unidad no ve la revisión previa. Si corrige y reenvía, se prepara otra.', ir:['nmp'], rel:['rnota']},
    rnota: {t:'rev', q:'¿Cómo atiendo una nota de modificación?', k:'nmp aprobar observar impacto bandeja', solo:'r',
      r:'Desde la Bandeja. Los botones para resolver aparecen solo si tu perfil puede atenderla.',
      p:[['En Bandeja, entra a las notas de modificación.','[data-bandeja-grupo="sNmp"]'],
        ['Abre la nota y revisa su impacto y sus anexos.','[data-impacto-nmp], #nBandeja'],
        ['Aprueba u observa, indicando el motivo.','']],
      n:'Al aprobar, el crédito y la anulación pasan al saldo de cada partida y se actualizan el PA 2 y el PA 3 del área.', ir:['nmp','sNmp'], rel:['restringidos','rcert']},
    rcert: {t:'rev', q:'¿Cómo atiendo una certificación?', k:'ccp aprobar derivar observar anexo 04', solo:'r',
      r:'OPP la recibe cuando OA u OGRH la deriva.',
      p:[['En Bandeja, entra a certificación.','[data-bandeja-grupo="sCert"]'],
        ['Revisa los recursos, la cuantía y la justificación.',''],
        ['Usa «Aprobar» u «Observar», si tu perfil lo permite.','[data-cn]']],
      ir:['nmp','sCert'], rel:['aquien','rnota']},
    rfis: {t:'rev', q:'¿Cómo valido una ficha de seguimiento físico?', k:'sm1 sm4 upo observar validar avance', solo:'r',
      r:'La revisa el sectorista de UPO de la unidad.',
      p:[['En Seguimiento físico, elige el centro y el mes.','#sm1Mes'],
        ['Abre una ficha en revisión.','[data-sm1-abrir]'],
        ['Revisa el avance, el sustento y la evidencia PDF.','#sm1PdfBajar'],
        ['Presiona «Validar», o escribe la observación y presiona «Observar».','[data-sm1-op="validar"]']],
      ir:['sgm'], rel:['rsm2']},
    rsm2: {t:'rev', q:'¿Cómo reviso una reprogramación física?', k:'sm2 folio conformidad tecnica upo', solo:'r',
      r:'Se atiende por folio, en la Bandeja.',
      p:[['En Bandeja, entra a reprogramación física.','[data-bandeja-grupo="sSm2"]'],
        ['Abre el folio y compara lo vigente con lo propuesto.','#poiBandejaLotesSm2'],
        ['Da la conformidad técnica u observa el folio.','']],
      n:'La conformidad técnica no cambia por sí sola la programación vigente.', ir:['nmp','sSm2'], rel:['rfis']},

    excel: {t:'xls', q:'¿Cómo descargo mi programación en Excel?', k:'bajar exportar pa formato reporte',
      r:'Cada actividad tiene su propio archivo con las hojas PA 1, PA 2 y PA 3.',
      p:[['En Programación, ubica la actividad.',''],['Presiona «Descargar PA (Excel)».','.bPaXls']],
      ir:['prog'], rel:['importar','historial']},
    importar: {t:'xls', q:'¿Puedo subir mi Excel con el PA?', k:'importar cargar subir formato archivo carpeta',
      r:'La carga de los formatos PA la hace OPP. Envíale tu archivo con las hojas PA 1, PA 2 y PA 3.',
      l:['Cada archivo corresponde a una actividad operativa.','La carga reemplaza la programación de {Y} de esa actividad; los otros dos años se conservan.','Tú sí puedes importar el Excel de certificaciones y la lista de locadores.'],
      rel:['excel','locadores']},
    historial: {t:'xls', q:'¿Dónde veo quién cambió un dato?', k:'historial cambios usuario fecha auditoria antes',
      r:'En Historial. Puedes filtrar por usuario, fechas o texto, y descargarlo en Excel.',
      p:[['En el menú, presiona «Historial».','#bHist'],['Filtra por usuario o fecha, o busca la actividad o el recurso.','#hQ']],
      rel:['excel']},
    clave: {t:'xls', q:'¿Cómo cambio mi contraseña?', k:'password acceso usuario clave olvidar',
      r:'La cambias tú, con tu contraseña actual.',
      p:[['En el menú, presiona «Cambiar mi contraseña».','#bClave'],['Escribe la actual y dos veces la nueva, de al menos 8 caracteres.','']],
      n:'Si la olvidaste, pide al administrador del portal que la restablezca.', rel:[]}
  };
  const GLOSARIO = [
    ['AOI','Actividad operativa institucional: lo que hace la unidad para entregar un bien o servicio. Su código lo asigna CEPLAN.'],
    ['OEI y AEI','Objetivo y acción estratégica institucional del PEI. Cada actividad operativa contribuye a una AEI.'],
    ['Sec_func','Secuencia funcional: el número que identifica cada meta presupuestaria en el SIAF.'],
    ['PIA','Presupuesto institucional de apertura: el aprobado al inicio del año.'],
    ['PIM','Presupuesto institucional modificado: el PIA más las modificaciones presupuestarias aprobadas.'],
    ['Techo','Monto máximo que se puede programar en una partida.'],
    ['APM','Asignación Presupuestaria Multianual: el techo que comunica el MEF para los tres años.'],
    ['Clasificador','Código que indica en qué se gasta (por ejemplo, 2.3 bienes y servicios).'],
    ['Fuente de financiamiento','Origen del dinero. En el portal aparece como FF.'],
    ['Crédito','Aumento del presupuesto de una partida, que es habilitada por otra.'],
    ['Anulación','Reducción del presupuesto de una partida, que habilita a otra.'],
    ['Certificación (CCP)','Garantiza que hay crédito presupuestario disponible y libre para comprometer un gasto.'],
    ['Saldo por certificar','Lo programado menos lo ya certificado y lo que está en trámite.'],
    ['CMN','Cuadro Multianual de Necesidades: los bienes, servicios y obras que la entidad requiere, registrados en el SIGA.'],
    ['SM1, SM2, SM3 y SM4','Formatos de seguimiento. SM1: avance físico. SM2: reprogramación física. SM3: ejecución financiera. SM4: sustento del avance.'],
    ['Contribuye','Indica que la meta de una tarea o acción suma a la del nivel superior.'],
    ['Acumulable','La meta anual es la suma de los meses. Si no es acumulable, se toma el mayor valor mensual.'],
    ['Folio','Número con el que se identifica una solicitud de reprogramación.']
  ];
  // Otras formas de decir lo mismo
  const SINON = {borrar:'eliminar',quitar:'eliminar',suprimir:'eliminar',subir:'importar',cargar:'importar',bajar:'descargar',exportar:'descargar',crear:'agregar',registrar:'agregar',añadir:'agregar',anadir:'agregar',nuevo:'nueva',nuevos:'nueva',nuevas:'nueva',
    password:'contrasena',clave:'contrasena',plata:'presupuesto',dinero:'presupuesto',nmp:'nota',modificar:'cambiar',cambio:'cambiar',editar:'cambiar',ccp:'certificacion',certificado:'certificacion',certificar:'certificacion',remitir:'enviar',mandar:'enviar',
    corregir:'subsanar',levantar:'subsanar',bloqueada:'bloqueado',bloqueados:'bloqueado',partida:'clasificador',personal:'locador',sectorista:'revisa',avanzar:'avance',subactividad:'tarea'};
  const RUIDO = new Set('que como cual es el la los las un una de del en por para mi mis me se y o a al con no puedo hago hacer quiero necesito debo donde porque esta estan hay si ya su sus lo le cuando tengo poder ver saber ayuda favor'.split(' '));
  const norm = x => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const raiz = w => (w = SINON[w] || w).length > 5 ? w.replace(/(ciones|cion|siones|sion|es|s|as|os)$/, '') : w.length > 4 ? w.replace(/s$/, '') : w;
  const palabras = x => (norm(x).match(/[a-z0-9_]+/g) || []);
  const anio = x => String(x).replace(/\{Y\}/g, typeof S !== 'undefined' && S.per ? S.per : 'el primer año');
  function parecidas(a, b) { // una letra de diferencia
    if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }
  const unidad = () => typeof esUnidadPoi === 'function' ? esUnidadPoi() : ['UNIDAD', 'AREA'].includes(S.sesion?.rol);
  const visible = it => !it.solo || (it.solo === 'u') === unidad() || (it.solo === 'u' && ['ADMIN', 'OPP'].includes(S.sesion?.rol));
  const lista = tema => Object.entries(ITEMS).filter(([, it]) => visible(it) && (!tema || it.t === tema)).map(([id]) => id);
  const temas = () => { const v = TEMAS.filter(([t]) => t === 'glo' || lista(t).length); return unidad() ? v : v.filter(t => t[0] === 'rev').concat(v.filter(t => t[0] !== 'rev')); };
  function puntos(q, it) {
    const ws = palabras(q).filter(w => !RUIDO.has(w) && w.length > 1).map(raiz); if (!ws.length) return 0;
    const campos = [[palabras(anio(it.q)).map(raiz), 5], [palabras(it.k).map(raiz), 4], [palabras([it.r, (it.p || []).map(x => x[0]).join(' '), (it.l || []).join(' '), it.n].join(' ')).map(raiz), 1]];
    let s = 0, dan = 0;
    ws.forEach(w => { let m = 0; campos.forEach(([c, v]) => c.forEach(x => { const f = x === w ? 1 : x.startsWith(w) && w.length > 2 ? .8 : v > 1 && parecidas(w, x) ? .6 : 0; m = Math.max(m, f * v); })); if (m) dan++; s += m; });
    return dan / ws.length < .5 || s < 3 ? 0 : s * dan / ws.length;
  }
  function buscar(q) {
    const r = lista().map(id => [id, puntos(q, ITEMS[id])]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    return r.filter(x => x[1] >= r[0][1] * .4).slice(0, 7).map(x => x[0]);
  }
  function terminos(q) { const ws = palabras(q).filter(w => !RUIDO.has(w) && w.length > 1); return ws.length ? GLOSARIO.filter(g => { const t = palabras(g[0]); return ws.some(w => t.includes(w)); }).slice(0, 3) : []; }
  // Preguntas sobre datos concretos: las responde la búsqueda de fichas y folios
  const esDato = q => !/^\W*(como|que|por que|porque|puedo)\b/.test(norm(q)) && /\baoi\s?\d|\bsm2[-\s]+\d|\bfolio\s+(n\S*\s*)?\d|\bfichas?\b.*\b(observad|pendient|validad|por revisar|enero|febrero|marzo|abril|mayo|junio|julio|agosto|se(p)?tiembre|octubre|noviembre|diciembre)/.test(norm(q));

  // Lo que conviene atender según lo que el portal ya cargó para este centro
  function paraTi() {
    const d = S.data || {}, o = [], cuenta = (l, e) => (l || []).filter(x => String(x.estado || '').toUpperCase().startsWith(e)).length;
    const aos = d.aos || [], pend = (d.sf_pend || []).filter(id => aos.some(a => a.id_ao === id)).length;
    if (!unidad()) { if (pend && d.sf_confirma) o.push([pend === 1 ? 'Hay 1 sec_func por confirmar' : 'Hay ' + pend + ' sec_func por confirmar', 'rsf']); return o; }
    const reg = d.registro?.estado || 'EN REGISTRO', n = cuenta(d.nmp, 'OBSERV'), c = cuenta(d.cert, 'OBSERV');
    if (reg === 'OBSERVADO') o.push(['OPP observó tu programación', 'observado']);
    if (n) o.push([n === 1 ? 'Tienes 1 nota observada' : 'Tienes ' + n + ' notas observadas', 'notaobs']);
    if (c) o.push([c === 1 ? 'Tienes 1 certificación observada' : 'Tienes ' + c + ' certificaciones observadas', 'certobs']);
    if (['ENVIADO', 'VALIDADO', 'CERRADO'].includes(reg)) o.push(['Tu registro está ' + reg.toLowerCase(), 'noeditar']);
    else if (typeof estadoAo === 'function') { const i = (typeof aosVis === 'function' ? aosVis() : aos).filter(a => { try { return !estadoAo(a).ok; } catch { return false; } }).length; if (i) o.push([i === 1 ? 'Tienes 1 actividad incompleta' : 'Tienes ' + i + ' actividades incompletas', 'incompleta']); }
    if (pend) o.push([pend === 1 ? 'Tienes 1 sec_func por confirmar' : 'Tienes ' + pend + ' sec_func por confirmar', 'secfunc']);
    return o;
  }

  // ---------- Pantalla ----------
  let est = {token: null, vista: 'guia', q: '', tema: '', item: ''}, caja, panel;
  const e = x => esc(anio(x));
  const btnQ = id => '<li><button type="button" class="gp-q" data-gp-item="' + id + '"><span>' + e(ITEMS[id].q) + '</span><i aria-hidden="true">›</i></button></li>';
  const glos = g => '<div class="gp-g"><dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd></div>';
  function montar(host) {
    if (est.token !== S.token) est = {token: S.token, vista: 'guia', q: '', tema: '', item: ''};
    panel = host.querySelector('section.panel');
    caja = document.createElement('section'); caja.className = 'panel gp'; caja.setAttribute('aria-labelledby', 'gpTit');
    caja.innerHTML = '<h2 id="gpTit">Asistente POI</h2>' +
      '<div class="gp-tabs" role="group" aria-label="Tipo de ayuda"><button type="button" data-gp-vista="guia">¿Cómo lo hago?</button><button type="button" data-gp-vista="datos">Buscar fichas y folios</button></div>' +
      '<div id="gpGuia"><label class="gp-lab" for="gpQ">¿En qué te ayudo?</label><div class="gp-b"><input id="gpQ" class="inp" type="search" autocomplete="off" maxlength="120" placeholder="Escribe con tus palabras: borrar actividad, pedir certificación…"></div><div id="gpCuerpo"></div><p id="gpVivo" class="vh" role="status"></p></div>';
    host.prepend(caja);
    caja.addEventListener('click', clic);
    const q = caja.querySelector('#gpQ'); q.value = est.q;
    q.oninput = () => { est.q = q.value; est.item = ''; est.tema = ''; pintar(); };
    q.onkeydown = ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); const b = caja.querySelector('#gpCuerpo [data-gp-item], #gpCuerpo [data-gp-dato]'); if (est.q.trim() && !est.item && b) b.click(); }
      if (ev.key === 'Escape' && est.q) { ev.preventDefault(); inicio(); }
    };
    vista(est.vista); pintar();
  }
  function vista(v) {
    est.vista = v; caja.querySelector('#gpGuia').classList.toggle('hidden', v !== 'guia'); panel?.classList.toggle('hidden', v !== 'datos');
    caja.querySelectorAll('[data-gp-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gpVista === v)));
  }
  function inicio() { est.q = est.tema = est.item = ''; const q = caja.querySelector('#gpQ'); q.value = ''; pintar(); q.focus(); }
  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || !caja.contains(b)) return;
    const d = b.dataset;
    if (d.gpVista) return vista(d.gpVista);
    if (d.gpTema) { est.tema = d.gpTema; est.item = ''; pintar(true); }
    else if (d.gpItem) { est.item = d.gpItem; pintar(true); }
    else if ('gpAtras' in d) { if (est.item) est.item = ''; else return inicio(); pintar(true); }
    else if ('gpInicio' in d) inicio();
    else if ('gpDato' in d) { vista('datos'); const p = $('asistentePregunta'); p.value = est.q; p.focus(); if (!$('asistenteConsulta').disabled) $('asistenteForm').requestSubmit(); }
    else if (d.gpGuiar) Pasos.abrir(d.gpGuiar);
    else if (d.gpIr) ir(ITEMS[d.gpIr].ir);
  }
  function pintar(foco) {
    const c = caja.querySelector('#gpCuerpo'), vivo = caja.querySelector('#gpVivo'), q = est.q.trim(); let h = '', aviso = '';
    if (est.item && ITEMS[est.item]) h = detalle(est.item);
    else if (est.tema) {
      const t = TEMAS.find(x => x[0] === est.tema);
      h = '<div class="gp-mig"><button type="button" data-gp-inicio>← Todos los temas</button></div><h3 tabindex="-1" data-gp-foco>' + esc(t[1]) + '</h3>' +
        (est.tema === 'glo' ? '<dl class="gp-gl">' + GLOSARIO.map(glos).join('') + '</dl>' : '<ul class="gp-l">' + lista(est.tema).map(btnQ).join('') + '</ul>');
    } else if (q) {
      const r = buscar(q), g = terminos(q), dato = esDato(q), bd = '<button type="button" class="btn sec sm" data-gp-dato>Buscar «' + esc(q) + '» en fichas y folios</button>';
      aviso = r.length ? r.length + (r.length === 1 ? ' respuesta' : ' respuestas') : 'Sin respuestas';
      h = (dato ? '<p class="gp-dato">Parece que buscas un dato, no un procedimiento. ' + bd + '</p>' : '') +
        (g.length ? '<dl class="gp-gl">' + g.map(glos).join('') + '</dl>' : '') +
        (r.length ? '<h3>Respuestas</h3><ul class="gp-l">' + r.map(btnQ).join('') + '</ul>' : dato || g.length ? '' :
          '<div class="gp-no"><b>No tengo una respuesta para eso.</b><p>Prueba con otras palabras, elige un tema o consulta con tu sectorista.</p><div class="acts">' + bd + '<button type="button" class="btn sec sm" data-gp-inicio>Ver los temas</button></div></div>');
    } else {
      const p = paraTi();
      h = (p.length ? '<h3>Para ti, ahora</h3><div class="gp-ti">' + p.map(x => '<button type="button" data-gp-item="' + x[1] + '"><b>' + esc(x[0]) + '</b><span>' + e(ITEMS[x[1]].q) + '</span></button>').join('') + '</div>' : '') +
        '<h3>Temas</h3><div class="gp-t">' + temas().map(([t, n, s]) => '<button type="button" data-gp-tema="' + t + '"><b>' + esc(n) + '</b><span>' + esc(s) + '</span><small>' + (t === 'glo' ? GLOSARIO.length + ' términos' : lista(t).length + (lista(t).length === 1 ? ' pregunta' : ' preguntas')) + '</small></button>').join('') + '</div>';
    }
    c.innerHTML = h; vivo.textContent = aviso;
    if (foco) c.querySelector('[data-gp-foco]')?.focus({preventScroll: true});
  }
  function detalle(id) {
    const it = ITEMS[id], l = it.f ? it.f() : it.l, t = TEMAS.find(x => x[0] === it.t), rel = (it.rel || []).filter(x => ITEMS[x] && visible(ITEMS[x]));
    return '<div class="gp-mig"><button type="button" data-gp-atras>← ' + (est.q.trim() ? 'Resultados' : est.tema ? esc(TEMAS.find(x => x[0] === est.tema)[1]) : 'Todos los temas') + '</button><span>' + esc(t[1]) + '</span></div>' +
      '<article class="gp-d"><h3 tabindex="-1" data-gp-foco>' + e(it.q) + '</h3><p class="gp-r">' + e(it.r) + '</p>' +
      (l ? '<ul class="gp-ul">' + l.map(x => '<li>' + e(x) + '</li>').join('') + '</ul>' : '') +
      (it.p ? '<ol class="gp-ol">' + it.p.map(x => '<li>' + e(x[0]) + '</li>').join('') + '</ol>' : '') +
      (it.n ? '<p class="gp-n"><b>Ten en cuenta:</b> ' + e(it.n) + '</p>' : '') +
      '<div class="acts">' + (it.p ? '<button type="button" class="btn" data-gp-guiar="' + id + '">Guiarme paso a paso</button>' : '') + (it.ir ? '<button type="button" class="btn sec" data-gp-ir="' + id + '">Ir a ' + esc(modulo(it.ir)) + '</button>' : '') + '</div></article>' +
      (rel.length ? '<h3>También te puede servir</h3><ul class="gp-l">' + rel.map(btnQ).join('') + '</ul>' : '');
  }
  const modulo = r => document.querySelector('nav button[data-t="' + r[0] + '"]')?.textContent.trim() || 'el módulo';
  function ir(r) { if (!r) return; irTab(r[0]); if (r[1]) document.querySelector('[data-bandeja-grupo="' + r[1] + '"]')?.click(); }

  // ---------- Acompañante: los pasos siguen a la vista mientras se trabaja en el módulo ----------
  const Pasos = (() => {
    let id = '', n = 0, el, token, luz, reloj, ult;
    const enVista = x => x.getClientRects().length > 0;
    // Si el control se repite (una vez por actividad), vale el más próximo a lo último que tocó la persona
    const cerca = l => { for (let p = ult; p && l.length > 1; p = p.parentElement) { const x = l.find(b => p.contains(b)); if (x) return x; } return l[0] || null; };
    document.addEventListener('click', ev => { if (el && !el.contains(ev.target)) ult = ev.target; }, true);
    function apagar() { luz?.classList.remove('gp-luz'); luz = null; }
    function senalar(mover) {
      const sel = ITEMS[id]?.p[n]?.[1], x = sel ? cerca([...document.querySelectorAll(sel)].filter(b => enVista(b) && !el.contains(b))) : null;
      if (x !== luz) { apagar(); luz = x || null; luz?.classList.add('gp-luz'); }
      if (luz && mover) luz.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      const b = el.querySelector('[data-pa="ver"]'); if (b) b.classList.toggle('hidden', !luz);
    }
    function pintar(mover) {
      const it = ITEMS[id], T = it.p.length;
      el.innerHTML = '<div class="gp-ph"><b>' + e(it.q) + '</b><button type="button" data-pa="cerrar" aria-label="Cerrar la guía" title="Cerrar">×</button></div>' +
        '<div class="gp-pb" role="img" aria-label="Paso ' + (n + 1) + ' de ' + T + '">' + it.p.map((x, i) => '<i' + (i <= n ? ' class="on"' : '') + '></i>').join('') + '</div>' +
        '<p aria-live="polite"><small>Paso ' + (n + 1) + ' de ' + T + '</small>' + e(it.p[n][0]) + '</p>' + (n === T - 1 && it.n ? '<p class="gp-pn">' + e(it.n) + '</p>' : '') +
        '<div class="acts"><button type="button" class="btn sec sm" data-pa="ant"' + (n ? '' : ' disabled') + '>Anterior</button><button type="button" class="btn sm" data-pa="sig">' + (n === T - 1 ? 'Terminar' : 'Siguiente') + '</button><button type="button" class="btn sec sm hidden" data-pa="ver">Mostrar dónde</button></div>';
      senalar(mover);
    }
    function cerrar() { apagar(); clearInterval(reloj); el?.remove(); el = null; id = ''; }
    function abrir(x) {
      if (typeof BotPOI !== 'undefined' && BotPOI.activo()) return BotPOI.guiar(x); // lo acompaña el bot
      cerrar(); id = x; n = 0; ult = null; token = S.token; ir(ITEMS[x].ir);
      el = document.createElement('aside'); el.className = 'gp-pasos'; el.setAttribute('aria-label', 'Guía paso a paso'); document.body.append(el);
      el.onclick = ev => {
        const a = ev.target.closest('[data-pa]')?.dataset.pa, foco = a; if (!a) return;
        if (a === 'cerrar' || (a === 'sig' && n === ITEMS[id].p.length - 1)) return cerrar();
        if (a === 'ver') return senalar(true);
        n += a === 'sig' ? 1 : -1; pintar(true);
        const b = el.querySelector('[data-pa="' + foco + '"]'); (b && !b.disabled ? b : el.querySelector('[data-pa="sig"]')).focus({preventScroll: true});
      };
      pintar(true); el.querySelector('[data-pa="sig"]').focus({preventScroll: true});
      // El módulo se redibuja al trabajar en él: se vuelve a buscar el control, sin mover la página
      reloj = setInterval(() => { if (S.token !== token) return cerrar(); senalar(false); }, 700);
    }
    return {abrir, cerrar};
  })();
  return {montar, buscar, ITEMS, GLOSARIO, TEMAS, lista, esDato, terminos, paraTi, ir, cerrarPasos: Pasos.cerrar};
})();
