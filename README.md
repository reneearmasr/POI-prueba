# POI de pruebas

Copia de prueba del Portal POI Multianual. **No es el portal real**: usa datos de prueba (`poi_api_prueba`) y muestra una franja roja en la parte superior.

- `index.html`: el portal, ya conectado a la copia de prueba.
- `seguimiento.js`: las pestañas Ejecución (SIAF), Seguimiento y Reportes, en revisión.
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
  forma predeterminada). Los meses anteriores y periodos cerrados se
  mantienen bloqueados. Se puede ajustar al alza o a la baja, o trasladar
  metas sin variar el total. El sustento es obligatorio para ver el impacto
  y descargar la propuesta de prueba. Las alertas PA3 son referenciales.
- **Pendiente para SM2 operativo:** la API de este repositorio no incluye
  servicio SM2. Para habilitar remisión, revisión, devolución y aprobación
  se requiere un servicio del lado servidor que verifique rol, alcance,
  versión de la meta (bloqueo ante cambios concurrentes), hora de Lima,
  cierres y ejecuciones en trámite/validadas; registre la trazabilidad y
  active únicamente la versión formalmente aprobada. La simulación no
  usa NMP como sustituto ni escribe en la base.

## Acceso por usuario y unidad: prueba y servidor

- El navegador no ofrece cambio rápido de cuenta. Para otra identidad se
  cierra sesión y se vuelve a autenticar. La contraseña no se guarda y se
  elimina el almacenamiento anterior de la prueba en la primera carga.
- Solo el rol administrador que la API antigua devuelve como `OPP` ve el
  selector institucional y el listado de usuarios. Para otras sesiones
  el portal fija las consultas al centro asignado por el servidor.
- Estas medidas **no cambian roles ni permisos de la API**. La copia usa
  `poi_api_prueba`, cuya implementación y datos de usuarios no están en
  este repositorio. La pantalla solo consulta roles existentes.
- Para activar gestión de roles: revocar sesiones de prueba y sustituir las
  claves compartidas por cuentas nominales; separar ADMIN del rol de
  Planeamiento; resolver rol, ámbito y estado desde la sesión en el servidor;
  negar por defecto; filtrar las lecturas y exportaciones; verificar permisos
  por registro al modificar, validar o descargar; auditar altas, bajas y
  cambios de rol, y revocar sesiones cuando cambien los permisos.
- Antes de usar datos institucionales, validar en un entorno autorizado dos
  cuentas de unidades distintas y una cuenta ADMIN, incluidos los reportes,
  descargas, expedientes y operaciones de administración. OPP/sectoristas
  deben recibir ámbitos explícitos, no acceso administrativo por pertenecer
  a la oficina.
