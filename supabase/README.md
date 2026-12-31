# Funciones de la base de pruebas

Copia del código que está en Supabase, exportada el 24/12/2026. La versión que funciona es la de la base: cambiar un archivo aquí **no** cambia la base.

- `funciones/api.sql` (`poi_prueba.api`): recibe todos los pedidos del portal (`accion`) y los deriva. **Este es el código que antes estaba en `poi_api_prueba`; se edita aquí.**
- `funciones/poi_api_prueba.sql` (`public.poi_api_prueba`): pase directo a `poi_prueba.api`. No hace falta cambiarlo.
- Las demás son las funciones del esquema `poi_prueba`.

## Para hacer un cambio

1. Edita el archivo `.sql`.
2. Ejecútalo en DBeaver con el usuario de la base de pruebas.
3. Prueba el portal y sube el archivo a este repositorio.

No subir contraseñas ni datos personales: el repositorio es público.

## Solicitud de acceso

`Instalacion_solicitud_acceso.sql` agrega la tabla `acceso_solicitud` y las funciones `acceso_*`. `solicitarAcceso` funciona sin sesión; `accesoSolicitudes` es solo para ADMIN, UP y UPO. La tabla guarda datos personales: no la exportes ni la subas aquí.

## Asistentes y Administrador 2

`Instalacion_roles_asistentes.sql` agrega `ASIS_UP` y `ASIS_UPO` (consulta de los centros asignados) y `ADMIN2` (facultades de ADMIN, salvo nombrar o cambiar administradores). Si se vuelve a instalar `Instalacion_alta_usuarios.sql`, `Instalacion_solicitud_acceso.sql` u otra que reemplace funciones de roles, bandeja o SM2, ejecútala de nuevo al final.

## Revisión previa de los asistentes

`Instalacion_revision_previa.sql` agrega `revision_previa_nota`, `revision_marca` y `revision_previa`. El asistente sugiere «Conforme» u «Observar» en notas y certificaciones (UP) o fichas físicas y SM2 (UPO). No cambia el estado de la solicitud; decide el sectorista.
