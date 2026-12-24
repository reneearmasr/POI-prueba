# POI de pruebas

Copia de prueba del Portal POI Multianual. **No es el portal real**: usa datos de prueba (`poi_api_prueba`) y muestra una franja roja en la parte superior.

- `index.html`: el portal, ya conectado a la copia de prueba.
- `seguimiento.js`: las pestañas Ejecución (SIAF), Seguimiento y Reportes, en revisión.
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

Este repositorio aún no ofrece estados de fichas del seguimiento mensual.
La portada muestra «—» en cobertura y estados en lugar de inventar ceros.
No se cambió el backend ni la lógica de los módulos. Para ver los datos que
ya ofrece el portal se necesita la conexión original de la copia de prueba.
