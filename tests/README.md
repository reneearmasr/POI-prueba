# Pruebas del portal de pruebas

Desde la raíz, con Node.js 24:

```sh
npm ci --ignore-scripts
npm test
```

GitHub Actions ejecuta la misma suite al abrir o actualizar una propuesta hacia
`main` y al publicar en `main`. Los datos de las pruebas son ficticios: se usa
un DOM local y bases PostgreSQL efímeras (PGlite), sin credenciales de Supabase
ni escrituras en el portal publicado. Para exigir este control antes de
fusionar propuestas, un administrador debe configurar el check `pruebas`
como obligatorio en la protección de `main`.

## Verificación de migraciones y rendimiento

- Los instaladores SQL y sus pruebas se versionan con el código. Una migración
  no se aplica al publicar en GitHub: en pruebas debe registrarse el archivo y
  SHA del commit, dependencias, fecha, resultado, respaldo y verificación
  posterior. Si el router es incompatible, no reemplazarlo ni encadenar otro
  instalador sin revisar el primer error.
- Esta suite no mide el tiempo de respuesta en Supabase. Antes de la marcha
  blanca, usar un conjunto ficticio representativo y medir la apertura de la
  matriz PA2, la revisión de fichas SM1/SM4, el tablero y las exportaciones;
  registrar tamaño del conjunto, usuarios simultáneos, latencia p50/p95
  y porcentaje de errores en cada escenario, incluyendo el cierre mensual.
