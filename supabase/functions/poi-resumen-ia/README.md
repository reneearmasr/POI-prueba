# Piloto de análisis físico POI

Solo para POI-prueba. El escenario ficticio no lee fichas reales ni usa SIAF. No representa un cierre institucional. El botón local de simulación está disponible para los perfiles que ya pueden entrar en Asistente POI. La opción con IA se reserva a ADMIN y queda desactivada por defecto.

## Habilitar el piloto real con IA

1. Verificar en el Dashboard que es el proyecto de pruebas y que `poi_api_prueba` usa el esquema de pruebas. El endpoint rechaza otros proyectos.
2. Configurar desde Supabase Secrets: `OPENAI_API_KEY` (clave de un proyecto de pruebas con límites de uso), `POI_IA_MODELO` (modelo habilitado con Structured Outputs) y `POI_IA_PILOTO=true`. No pegar valores en GitHub, consola del navegador ni el chat. El servidor usa `SUPABASE_URL` y `SUPABASE_ANON_KEY` del runtime.
3. Desde el checkout, instalar la CLI de Supabase y desplegar solo esta Edge Function con `supabase functions deploy poi-resumen-ia --project-ref <proyecto-de-pruebas> --no-verify-jwt`. No usa una cuenta de servicio: verifica el token POI consultando la API existente y exige rol ADMIN del lado servidor. Requiere protección presupuestal del proyecto OpenAI; la caché por mes es local a cada instancia y no equivale a una cuota global.
4. En una rama de POI-prueba, añadir `resumenIaPiloto: true` al objeto de config.js y publicar ese cambio aparte. Probar como ADMIN y como UNIDAD. Para desactivar inmediatamente, cambiar el secreto `POI_IA_PILOTO` a `false` y quitar el indicador del frontend.

La llamada envía únicamente tres tipos de hallazgo ficticio; no incluye tokens del POI, nombres, centro, comentarios ni fichas originales. Se usa salida estructurada y se aceptan solo tres códigos distintos del catálogo. Las cifras, las fuentes y las acciones sugeridas las incorpora la plataforma. Si la API no responde se informa el error, sin presentar una simulación como resultado de IA. El PPTX lleva el modo de generación y el aviso de datos simulados.

Referencias: [salidas estructuradas](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses) y [secretos de Supabase](https://supabase.com/docs/guides/functions/secrets).
