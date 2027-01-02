# POI de pruebas

Copia de prueba del Portal POI Multianual. **No es el portal real**: usa datos de prueba (`poi_api_prueba`) y muestra una franja roja en la parte superior.

- `index.html`: el portal, ya conectado a la copia de prueba.
- `seguimiento.js`: las pestañas Ejecución (SIAF), Seguimiento y Reportes, en revisión.
- `bot-poi.js` y `bot-poi.css`: el bot guía con brazos, para todos los perfiles. Lleva a los centros de costo por su programación; a los demás les muestra lo pendiente que les toca (sale de «Alertas de hoy») y a la OPP, los centros que no enviaron su programación. En Seguimiento físico acompaña a la unidad campo por campo hasta «Enviar a UPO», y a UPO en la revisión. Solo orienta: no llama a la API ni guarda datos del POI.
- `bot-voz.js`: las frases del bot con la voz «Guido» (ElevenLabs). Se baja recién cuando alguien activa «Voz». Si cambia un texto que el bot dice, hay que volver a grabarlo; sin grabación usa la voz en español de la PC.
- `supabase/`: código de las funciones de la base de pruebas (`poi_api_prueba` y las del esquema `poi_prueba`).
- `config.js`: dirección de la base de datos y clave publicable (es pública por diseño).

Lo que se sube a la rama `main` se publica en la página de pruebas en más o menos un minuto. Nada de este repositorio pasa solo al portal real.

No subir contraseñas, la clave de la copia ni datos personales: el repositorio es público.

## Probar el nuevo Inicio en Windows

1. Extrae el ZIP y abre la carpeta en VS Code.
2. En la terminal integrada, ejecuta `py -m http.server 8000 --bind 127.0.0.1`.
3. Abre http://127.0.0.1:8000 e ingresa con el acceso habitual de la copia de prueba.

Al ingresar se muestra **Inicio**, no Programación. Puedes elegir el mes para
la portada o ir a Seguimiento, Reportes y Modificaciones (Anexo 02). La
elección del mes no cambia el periodo de los módulos existentes. La fecha de
referencia SM2 usa la hora de Lima; el calendario mostrado no aplica reglas
ni plazos.

Las tarjetas de Inicio reutilizan el PA3 mensual y los datos de Programación
y Bandeja que devuelve `datos`; el mes afecta solo el importe PA3 y el
ámbito es el de la sesión (o el centro seleccionado por OPP). Se distingue
un cero informado de un dato no disponible. Cobertura y estados de fichas
mensuales quedan diferenciados porque la copia aún no registra esos estados.
«Gestión de usuarios y roles» abre el panel existente solo para OPP. No se
cambió el backend ni la lógica de los módulos. Los indicadores necesitan la
conexión original de la copia de prueba.

## PA2 en consulta y Reprogramación SM2

- **Programación → PA2:** la matriz muestra actividad, secuencia, tarea y
  acción. Las filas vigentes no se editan; la columna Método no se muestra,
  pero se conserva la regla de cálculo. Las etiquetas Plan de Gestión y PEI
  se leen de los vínculos vigentes devueltos para la acción (no se infiere
  contribución a un indicador por compartir la AEI de la actividad).
- **Altas PA2:** unidades con registro enviado/validado y periodo abierto
  pueden iniciar secuencia → tarea → acción, tarea → acción desde una
  secuencia, o acción desde su tarea. Se usan `crearMeta` (secuencia temporal
  sin techo) y `enviarAlta` (tarea/acción), con las validaciones del servicio.
  El flujo no es transaccional: si un paso falla, se muestran los ya
  confirmados y se exige actualizar antes de reintentar. No se registra una
  acción si la tarea aún no figura en los datos vigentes. No sobrescribe
  metas previas ni registra recursos; el PA3 y la importación quedan aparte.
- **Cálculo:** se usa `contribuye` si está presente; los registros del portal
  anterior usan `repr` (representativa) como su bandera equivalente. Sin
  marca positiva la tarea o acción no aporta. En el nivel AOI se usa el
  conjunto de secuencias representativas del PA2, si están identificadas.
  Solo se habilita suma automática con unidades compatibles, fuentes
  completas y coincidencia de los doce meses. En otro caso se conserva el
  valor directo o se señala el dato faltante; no se inventa cero. El anual
  suma los meses para una fila acumulable; para una no acumulable muestra
  el mayor valor. Si no hay regla disponible muestra «—».
- **Reprogramación:** la fecha y la ventana son de simulación (20–25 de
  forma predeterminada). Solo se puede ajustar el mes de la fecha
  simulada en Lima. Los otros once meses quedan bloqueados. Los periodos
  cerrados son de solo consulta. No se permite trasladar metas entre meses. El sustento es obligatorio para ver el impacto
  y descargar la propuesta de prueba. Las alertas PA3 son referenciales.
- **Pendiente para SM2 operativo:** la API de este repositorio no incluye
  servicio SM2. Para habilitar remisión, revisión, devolución y aprobación
  se requiere un servicio del lado servidor que verifique rol, alcance,
  versión de la meta (bloqueo ante cambios concurrentes), hora de Lima,
  cierres y ejecuciones en trámite/validadas; registre la trazabilidad y
  active únicamente la versión formalmente aprobada. La simulación no
  usa NMP como sustituto ni escribe en la base.

## Acceso por usuario y unidad
La interfaz distingue roles y centros autorizados por el servidor. La pantalla permite administrar permisos de cuentas existentes cuando se activa el nuevo modelo en la base de pruebas. Mientras tanto, conserva el funcionamiento anterior. Consulta [instalación, activación y pruebas de roles](supabase/roles/README.md).

## Seguimiento físico SM1 (portal de prueba)

Bandeja por mes, estado y centro autorizado; cobertura, ficha, matriz PA2, avance mensual y acumulado SUMA, histórico, sustento y evidencia PDF. Diferencia la cantidad reportada por la unidad de la validada por Planeamiento. Cero es un registro; sin registro no se convierte en cero. Si el denominador es cero, el porcentaje no aplica.

Solo es editable un corte habilitado por periodo. UNIDAD guarda y remite fichas de su centro; SEC_UPO observa o valida fichas de los centros asignados; ADMIN administra su ámbito y también puede operar, sin autorrevisión. La validación conserva la cantidad remitida, no la reemplaza con un valor ingresado por el revisor. Estado, evidencia y versiones quedan registrados. En SM4 el análisis y las medidas son obligatorios si la ejecución difiere de la meta. La revisión en esta entrega admite una observación general y su respuesta.

### Activación separada (solo base de pruebas)

No se ejecuta al publicar los archivos. El propietario debe tener instalado y activo el modelo de roles de PR #6, corroborar el catálogo y cuenta ADMIN, revisar permisos y respaldar la función API anterior. Aplicar `Instalacion_seguimiento_fisico.sql` en una transacción desde una cuenta propietaria. No se abre ningún corte al instalar; el propietario habilita explícitamente un mes del periodo y deja cerrados los demás. Revisar cuotas y retención de evidencia de prueba antes de habilitar escrituras. Máximo 4 MiB por PDF, sólo descarga autenticada. No cargar evidencia institucional en este portal de pruebas.

Sin la API, la pestaña muestra la programación en consulta y no simula registros ni porcentajes de cobertura. El PA2 exportado por este portal no trae los metadatos de acumulación `PROMEDIO`, `ULTIMO` o `HITO` de Apps Script, ni un catálogo de hitos verificable; no se inventa su acumulado. La numeración y las reglas de agregación deben contrastarse con el PA2 real antes de activar. SM2 sigue siendo un simulador separado; este cambio no incorpora conciliación de SIAF (SM3), adjudicación de múltiples observaciones estructuradas ni aprobación de reprogramaciones.

### Pruebas locales
- `node tests/sm2-mes.test.cjs`
- Instalar `@electric-sql/pglite@0.6.4` para desarrollo y ejecutar `node tests/sm1-bd.test.mjs`; usa funciones de negocio simuladas y datos ficticios.
- `npm install --no-save --package-lock=false jsdom exceljs@4.4.0` y `node tests/sm1-sm2-interfaz.test.cjs` valida navegación y controles en DOM local.

## Restablecimiento de contraseñas (base de pruebas)
En **Gestión de usuarios y roles**, un ADMIN puede establecer una contraseña nueva para otra cuenta activa no administradora. Se exige confirmar la contraseña y la acción. La clave se ingresa en campos enmascarados, no se muestra después de guardar y no se envía por correo. Entregarla al titular por el canal seguro acordado para la prueba. Esta opción no cambia la contraseña del administrador ni activa cuentas.

El servidor comprueba el rol vigente y deja constancia del cambio sin guardar la contraseña en la auditoría. Después de un restablecimiento, la cuenta debe iniciar sesión nuevamente.

La opción aparece cuando la API anuncia que está disponible. **Publicar en GitHub no instala la migración:** en la base de pruebas con PR #6 y PR #7 ya instalados, respaldar las definiciones actuales de `poi_prueba.api(jsonb)` y `poi_prueba.restablecer_clave(jsonb,jsonb)` y ejecutar `Instalacion_restablecer_claves.sql` completo. No reaplicar migraciones anteriores. Validar primero con una cuenta de prueba no administradora y no restablecer todas las claves en un solo paso.

## Permisos por módulo y contribuciones PG/PEI

`Instalacion_permisos_contribucion.sql` instala la ficha y reemplaza el router en una
transacción. Solo en la base de pruebas, después de roles, SM1 y restablecimiento de
claves. Respaldar la definición de `poi_prueba.api(jsonb)` antes de aplicarlo; no volver a
ejecutar migraciones anteriores sobre este router. No cambia contraseñas, perfiles ni cortes.

- Gestión de usuarios: exclusivamente ADMIN nominal. Plan de Gestión y su descarga:
  JEFE_OPP y JEFE_UPO, consulta. La API no entrega su conjunto de datos a otros perfiles;
  la matriz PA2 solo recibe etiquetas de vínculo para las acciones de su ámbito.
- Guía del Asistente (`guia-poi.js`): preguntas y pasos escritos a mano, con búsqueda local.
  No usa IA, no llama a la API ni guarda datos. Si cambia un botón o una regla del portal,
  actualizar también su respuesta.
- Asistente POI: ocho perfiles activos; consulta únicamente estados SM1 del centro
  seleccionado y autorizado por la misma API. No usa IA externa y no escribe.
- La ficha **Contribución PG/PEI** se abre desde una acción PA2, separada de las
  metas vigentes. UNIDAD formula mecanismos, productos, medios y componente PG.
  SEC_UPO valida esos campos de las unidades asignadas y formula ambos tipos y
  la variable PEI. JEFE_UPO solo puede validar los tres últimos campos, sin editarlos.
- Componente PG y variable PEI requieren conformidad del responsable nominal
  distinto del formulador y autorizado en el centro. Solo roles operativos pueden
  conformar. No se asignan responsables por nombre de área ni se habilita conformidad
  para jefaturas de consulta.
- PG requiere un vínculo existente y exacto con la intervención. TI/UPO debe cargar
  responsables nominales validados en `contribucion_pg_responsable`. Los campos PEI
  requieren que UPO cargue el vínculo autorizado de la acción y la ficha del indicador
  (código y orden) en `contribucion_pei_vinculo`; sin padrón no se infieren ni activan.
- La reformulación reinicia la conformidad y validación; cada operación conserva
  revisión, actor y fecha. No se habilitan escrituras en periodos cerrados.

Pruebas con datos ficticios: `node supabase/roles/roles-poi.test.mjs`,
`node tests/modulos-roles.test.cjs`, `node tests/contribucion-bd.test.mjs` y
`node tests/contribucion-ui.test.cjs`.

## Alta nominal de jefaturas y sectoristas

Tras aplicar `Instalacion_permisos_contribucion.sql`, respalda el router de la
base de pruebas y ejecuta `Instalacion_alta_usuarios.sql` completo. No crea
cuentas ni cambia claves al instalar. No reapliques migraciones anteriores sobre
este router. Tras volver a entrar como ADMIN, abre **Gestión de usuarios y
roles → Crear usuario**.

- **Jefaturas:** JEFE_OPP, JEFE_UPO y JEFE_UP consultan todas las unidades,
  sin asignarles centros manualmente. Se mantiene la excepción ya aprobada
  para las tres validaciones del JEFE_UPO.
- **Sectoristas:** SEC_UPO y SEC_UP requieren uno o más centros del catálogo.
  El servidor verifica el rol de ADMIN, centros y usuario nominal único.
- Ingresa el usuario, nombre de la persona y contraseña inicial. La pantalla no
  recupera ni envía claves por correo. La auditoría registra quién creó la cuenta
  y su alcance, sin contraseña. No compartas la contraseña en el repositorio.

Pruebas locales: `node tests/alta-usuarios-ui.test.cjs` y
`node supabase/roles/alta-usuarios.test.mjs`.

### Metas de Seguimiento Físico (SM1)

Después de la instalación de Seguimiento Físico, ejecuta
[`Instalacion_metas_contribucion_sm1.sql`](Instalacion_metas_contribucion_sm1.sql)
en la base de pruebas. No vuelve a instalar SM1 ni modifica sus datos. La API
anuncia el cambio con `metas_contribucion: true` en `sm1Datos`.

Las acciones con **Contribuye = Sí** suman a su tarea; las tareas con **Sí**,
a su secuencia y a la actividad. Una secuencia no aporta su meta directa a la
actividad. Se suman únicamente unidades de medida compatibles, y una meta
mensual faltante no vale cero. Si no hay hijos que aporten, se mantiene el
registro directo; si las unidades son incompatibles se muestra el aviso
«Revisar UM». Las metas PA2, reprogramaciones e historial almacenado no se
reescriben. El avance calculado usa la misma jerarquía; reabre los borradores
para consultar sus cálculos antes de remitirlos.

### Altas múltiples de programación física (PA2)

- Desde **Programación → Actividad operativa → PA 2**, las unidades pueden agregar en un lote hasta 60 filas: secuencias a la actividad, tareas a una secuencia y acciones bajo una tarea. Una fila puede ir sola o con varios hijos. Las secuencias temporales no generan asignación presupuestal; para el alta directa requieren una secuencia base de la AOI y el periodo activo principal.
- **En registro / Observado:** las nuevas filas se guardan juntas en PA2. La operación no reescribe las filas originales ni incorpora recursos de PA3. La programación cerrada es de solo consulta.
- **Enviado / Validado:** el lote se remite a UPO sin incorporar filas al PA2 vigente. **Altas PA2 · Revisión UPO**, en esa actividad, permite al sectorista UPO de un centro asignado dar conformidad u observar (con motivo). La conformidad queda registrada; no sustituye el procedimiento de incorporación al POI vigente. La unidad consulta el resultado en **Mis solicitudes**.
- La instalación en **Supabase de POI-prueba** requiere ejecutar `Instalacion_altas_multiples_pa2.sql`, con las migraciones de roles, seguimiento y contribuciones ya instaladas. Conserva cambios del router ajenos a esta función y no cambia metas al instalar. Si arroja incompatibilidad, no reemplaces el router; revisa el primer error. Las nuevas opciones se habilitan al recargar tras instalar la migración.
- Pruebas locales: `node tests/pa2-lotes-bd.test.mjs` y `node tests/pa2-lotes-ui.test.cjs`.

### Reporte gerencial del POI (pruebas)

El menú **Reporte Gerencial** abre un tablero independiente. Las descargas siguen en **Reportes**. Se selecciona un mes de corte; jefaturas con alcance institucional y ADMIN pueden ver el consolidado. Unidad, jefatura de unidad y sectoristas solo consultan el centro autorizado seleccionado. No escribe datos ni toca el flujo de altas PA2.

- **Financiero:** muestra PIM y compromiso del extracto SIAF del mismo año y mes, y devengado acumulado hasta el mes de corte. No reutiliza PIM ni compromisos del último corte para meses históricos. La priorización de rezagos se basa en brechas observadas, no en umbrales arbitrarios. Brecha y concentración solo se calculan al cierre del mes y sobre partidas coincidentes SIAF↔PA3 (secuencia, rubro y clasificador), con centro de costo inequívoco. Muestra cuántas partidas se pudieron comparar; el SIAF sin centro inequívoco se cuenta solo para los montos institucionales, sin asignarlo a una unidad ni actividad. Los extractos simulados se identifican.
- **Físico:** compara por actividad y centro el avance validado SM1 con su meta mensual vigente PA2. Solo las metas positivas con avance válido entran en cumplimiento; la cobertura considera todas las fichas esperadas, incluidas las de meta cero. Rezago persistente requiere dos meses consecutivos comparables. El detalle presenta SM4 únicamente para rezagos validados del ámbito autorizado. No mezcla unidades de medida ni reconstruye versiones históricas.
- **Instalación de prueba:** ejecutar `Instalacion_reporte_gerencial.sql` en Supabase de **POI-prueba** luego de tener roles nominales y SM1 con metas por contribución. La migración añade el reporte al router sin sustituir otras funcionalidades. No cambia datos ni activa la migración de altas PA2. Si el router es incompatible, la instalación se revierte.
- **Pruebas locales:** `node tests/reporte-gerencial-bd.test.mjs` y `node tests/reporte-gerencial-ui.test.cjs`.

#### Dashboard e indicadores de evolución
- Instalar `Instalacion_dashboard_gerencial.sql` en **POI-prueba**, después de `Instalacion_reporte_gerencial.sql` (#25). Si el tablero abre pero no muestra evolución, comprobar que la actualización SQL se aplicó. La instalación reemplaza solo la función de lectura.
- La tendencia financiera muestra montos mensuales del desglose SIAF. La comparación PA3 se grafica solo para partidas coincidentes; el mes parcial no se compara. El ranking ordena unidades por porcentaje del PIM o por logro frente a PA3; las partidas sin centro inequívoco no se atribuyen a una unidad.
- La tendencia física muestra cumplimiento y cobertura validada por mes. El semáforo de prueba cruza un umbral de cobertura del 80 % para la lectura física. Para una base comparable, verde ≥100 %, ámbar 80 % a menos de 100 %, rojo <80 %; sin base suficiente, gris. Los umbrales son referenciales, no institucionales.
- No se proyectan resultados con un extracto simulado o sin una serie oficial de cierres mensuales. Las series no imputan faltantes ni usan PIM histórico no disponible.

### Los montos solo cambian con nota de modificación
- Circuito: el recurso, la tarea o el sec_func nuevo se crea en Programación con S/ 0; una nota de modificación le da crédito; después se solicita su certificación. Es el mismo cambio del POI real.
- PA 3: montos de 2027 bloqueados; 2028 y 2029 se programan en pantalla dentro del techo APM (`Instalacion_abrir_2028_2029.sql`, **ya instalada**); «Otro clasificador…» permite elegir fuente y clasificador que la meta aún no tiene. La nota ya no tiene «+ Recurso nuevo».
- Se repuso la función del botón «+ recurso» del PA 3 (`nuevoRec`), que se había perdido en el rediseño de la matriz PA 2.
- `Instalacion_montos_solo_con_nota.sql` cambia `guardar_ao`, `enviar_nmp` y `alta_fila`, y crea `partida_nueva`. **Ya está instalada** en la base de pruebas (28/12/2026). La importación de formatos no cambia.

### Código AOI en las notas de modificación
- La nota se elige por actividad operativa (código AOI) y sec_func. `Instalacion_nmp_anexos_aoi.sql` cambia `nmp_anexos` para que el Excel y el PDF lleven ese código también desde la bandeja general. **Ya está instalada** en la base de pruebas (29/12/2026).

### Certificación de locadores
- `locadores-cert.js` y `locadores-cert.css`: en la solicitud de certificación, el recurso con clasificador `2.3.2.9.1.1` se abre con «Ingresar locadores». Se indica la cantidad, se llenan datos comunes y se registra una fila por persona. Cuantía = armadas × pago por armada.
- «Importar mi Excel» reconoce las columnas de un Excel propio del área (nombres distintos, apellidos separados, montos por mes) y deja revisarlas antes de importar. El archivo se lee en el navegador. La lista de nombres reconocidos es `LOC_BUS`.
- Para enviar exige nombre, DNI, RUC, objeto, armadas, plazo y cuantía; el DNI no se exige si el RUC empieza en 15 o 17. Es validación de la pantalla: no cambia la base ni las columnas del formato, y cada locador sigue siendo una línea de `S.certL`.

### Solicitud de certificación por pasos
- Primero se elige actividad operativa, sec_func, tarea y recursos; luego el asunto y el detalle. Botones: Enviar, Guardar avance, Descargar borrador (Excel) y Cancelar solicitud. Es la misma pantalla del POI real.
- `Instalacion_avance_certificacion.sql` crea el guardado de avances (`poi_prueba.cert_borrador`, acción `borradorCert`). **Ya está instalada** en la base de pruebas (28/12/2026). Guarda quien puede enviar la solicitud. Si después se reemplaza completa la función `poi_prueba.api`, hay que volver a ejecutarla; sin ella la pantalla funciona, pero oculta «Guardar avance».

## Derivar certificaciones a OPP (OA, UA y OGRH)

Con el rol UNIDAD, OA y UA reciben la bandeja de bienes, servicios y activos, y OGRH la de gastos de personal, y pueden derivar u observar.
`resolver_cert` sigue comprobando el área (`cert_revisa`): las demás unidades no reciben la bandeja ni pueden derivar.
Se instala con `Instalacion_derivar_certificaciones.sql`.

## Actividades operativas por AEI (Articulación al PEI)

Cada AEI despliega sus actividades operativas con indicador, unidad, metas de los tres años y programado del primero,
en las mismas columnas de años que los logros del PEI. Los datos llegan en `acts` de cada AEI (`poi_prueba.pei_json`);
se instala con `Instalacion_pei_actividades.sql` (ya aplicado). No infiere a qué indicador del PEI contribuye cada actividad.

## Devengado de cada locador (Formato H)

En **Ejecución**, debajo de cada recurso con locadores certificados aparece **Locadores (n)**: el total del contenedor y, al abrirlo, el certificado, compromiso, devengado, girado y saldo de cada uno.

- Se enlaza por N° de CCP, sec_func, rubro, clasificador y RUC. Sin N° de CCP registrado en la certificación no hay enlace.
- **RUC fuera de la certificación** muestra a quien tiene ejecución en un CCP del portal pero no figura en su certificación (por ejemplo, un RUC mal escrito).
- Un mismo RUC en dos recursos del mismo CCP y partida no se reparte: el SIAF da un solo monto.
- Solo ADMIN ve **Cargar Formato H** (CSV «Gastos con clasificador» del HOGI). El archivo se lee en el navegador y solo se envían CCP, partida, RUC y montos del clasificador 2.3.2.9.1.1; el año debe ser el del POI abierto. No subir ese CSV al repositorio.
- Base: `Instalacion_devengado_locadores.sql` (tablas `siaf_locador` y `siaf_locador_corte`). Los datos 2027 cargados son simulados.

### Ventana de reprogramación física (SM2), solo POI-prueba
- Después de las migraciones SM2 multimes, de subsanación y de aplicación, ejecutar **`Instalacion_ventana_sm2.sql`** de principio a fin, únicamente en el esquema de prueba. El frontend deja el alta bloqueada si no puede confirmar la regla en el servidor.
- La fecha de control es la de Lima. Del 20 al 25, inclusive, la unidad puede enviar o subsanar cambios desde el mes de control hasta diciembre; los meses previos no admiten cambios. Consulta, historial y revisión de folios se mantienen fuera de la ventana. La aplicación conserva sus autorizaciones y no acepta meses vencidos, aunque se indique otra fecha de vigencia.
- Para simular en laboratorio, un operador autorizado de la base puede fijar temporalmente la fecha global del SM2 (no la fecha de registro de SM1/SM4). No se simula mediante el navegador. Vaciar el valor al terminar. Ejemplo en base de **prueba**:
  ```sql
  INSERT INTO poi_prueba.sm2_reloj_prueba(unico,fecha_simulada)
  VALUES (true, DATE '2027-03-20')
  ON CONFLICT (unico) DO UPDATE SET fecha_simulada=EXCLUDED.fecha_simulada;

  -- Al terminar:
  UPDATE poi_prueba.sm2_reloj_prueba SET fecha_simulada=NULL WHERE unico;
  ```
- El piloto anterior de un solo mes queda como historial para la unidad. Nueva reprogramación usa el PA2 vigente; copiar un folio es opcional y no recupera celdas de meses vencidos ni bases incompatibles.

## Alertas del día en Inicio

Inicio muestra, en este orden: ámbito y mes, resumen, **Alertas de hoy**, corte mensual y el calendario de referencia plegado.

- `Instalacion_alertas_poi.sql` (ya instalado) crea `poi_prueba.alertas_poi` y la acción de lectura `alertasPoi`. No usa IA ni devuelve nombres, RUC o DNI. Cada perfil recibe solo su ámbito; OA, UA y OGRH ven además lo que les toca derivar.
- Reglas de la base: `supabase/funciones/alertas_poi.sql`. Título, responsable y destino de cada una: `alertas-poi.js`.
- Umbrales de prueba: 5 días calendario de espera; devengado menor al 80 % de lo programado hasta el último mes completo del corte.
- Las solicitudes observadas avisan 15 días, porque se reenvían con otro número.

## Actividad operativa nueva

En **Programación**, con una unidad elegida, el botón **+ Actividad nueva** crea la ficha (AOI) y su primera meta sin crédito. Lo usan ADMIN y UNIDAD, esta última solo con su registro abierto.

- Sin código de CEPLAN queda uno provisional (`AOI-N001`); se reemplaza una sola vez en el PA 1 y no si ya tiene seguimiento físico o SM2.
- **Sec_func automático:** toda meta nueva toma el siguiente al último de la data SIAF del año (si no hay corte, de las metas de la Ley) y queda **por confirmar**. SEC_UP, en sus centros, o ADMIN lo confirma o corrige en la ficha de la meta. Mientras tanto no se cruza con el SIAF en Ejecución ni en el Reporte Gerencial. `Instalacion_sec_func_automatico.sql` (ya instalado): tabla `sec_func_pend`, acción `confirmarSecFunc`.
- **Cerrar versión:** si se agrega una columna a `ao`, `partida`, `pm2_tarea` o `pm3_recurso`, vuelve a ejecutar `Instalacion_versiones_columnas.sql` (ya instalado).
- **Eliminar:** «Eliminar actividad» o «Eliminar meta» borra lo creado en el portal con sus tareas y recursos. Se impide si viene de la Ley o ya tiene notas, certificaciones, borradores, seguimiento o versión cerrada; con el sec_func confirmado solo ADMIN. Acción `eliminarNueva`, `Instalacion_eliminar_nueva.sql` (ya instalado).
- `Instalacion_actividad_nueva.sql` (ya instalado): `poi_prueba.crear_actividad` y `poi_prueba.codigo_aoi`.
