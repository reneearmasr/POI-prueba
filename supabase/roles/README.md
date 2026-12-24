# Roles y alcance del portal de prueba
     
| Rol | Ámbito | Operaciones |
| --- | --- | --- |
| ADMIN | Todas | Gestión de permisos y operaciones administrativas habilitadas en la copia de prueba |
| UNIDAD | Un centro | Consulta, registro y envío según reglas del periodo |
| SEC_UPO, SEC_UP | Centros asignados | Consulta; no se habilitan validaciones ni aprobaciones sin definición del flujo |
| JEFE_UO | Un centro | Consulta |
| JEFE_OPP, JEFE_UPO, JEFE_UP | Todos, seleccionados uno a uno | Consulta |

La descarga institucional completa queda reservada a ADMIN. Los reportes por centro conservan el ámbito de la sesión. Este módulo administra cuentas existentes: asigna rol, centros y estado. No crea credenciales. No convierte a todos los OPP en administradores. Al activar, únicamente la cuenta OPP expresamente designada gana rol ADMIN. Las cuentas AREA existentes son UNIDAD cuando su centro figura en el catálogo validado. El resto de las cuentas requiere asignación. Los perfiles se consultan en el servidor; un cambio invalida la sesión previa. El registro de cambios no incluye credenciales.

## Instalación y activación separadas

1. El propietario de la base debe comparar las firmas y el código exportado con la base de pruebas actual. Revisar el dueño de `public.poi_api_prueba`, los privilegios sobre el esquema y si existen otras rutas públicas que llaman funciones del esquema o leen sus tablas. Los roles web no deben tener acceso directo al esquema. No modificar esquemas compartidos fuera del alcance.
2. En una sola transacción, instalar `control.sql`, y después los archivos actualizados `../funciones/token.sql`, `../funciones/login.sql` y `../funciones/api.sql`, en ese orden. La instalación queda deshabilitada por defecto. No cambia el wrapper público. Las nuevas funciones deben ejecutarse bajo el mismo propietario del wrapper o una cuenta con los permisos específicos necesarios. No otorgar ejecución directa al cliente.
3. Cargar en `poi_prueba.rol_poi_centro` los códigos **validados** contra el catálogo oficial. Los centros distintos encontrados en el POI sirven sólo para conciliación, no como padrón oficial. Revisar cobertura de cuentas AREA y designar de manera expresa la cuenta OPP activa que será ADMIN.
4. Tras comprobar el portal y la ventana de cambio, el propietario ejecuta `select poi_prueba.roles_activar('<cuenta OPP autorizada>');` en una transacción. Cerrar e iniciar sesión de nuevo con cuentas nominales; no se admite la clave única cuando el modelo está activo. Probar con una unidad, un sectorista, un jefe y la cuenta administradora. Verificar consultas, alta permitida, descarga institucional y trazabilidad.
5. Si hay un incidente, pausar el acceso y restaurar las definiciones respaldadas previa aprobación del responsable. Deshabilitar el modelo por SQL reintroduce los permisos OPP anteriores y la clave única: no hacerlo como paso automático. Conservar la auditoría.

Publicar archivos en GitHub no ejecuta SQL. El portal nuevo tolera que la base todavía use los permisos anteriores: no muestra la edición de permisos hasta recibir la confirmación de roles desde el servidor.

## Prueba automatizada

En un checkout de desarrollo, instalar `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4` y ejecutar `node supabase/roles/roles-poi.test.mjs`. PostgreSQL local y datos ficticios. La prueba usa el RPC, sesión y política reales con funciones de negocio simuladas; no sustituye la validación de las funciones, vistas, permisos y datos en el entorno Supabase.
