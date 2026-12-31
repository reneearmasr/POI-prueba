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
