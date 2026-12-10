# Pruebas de aceptación de Peperoncino

Ejecutar con Node 24, Python 3 con Playwright, Chromium y las dependencias de desarrollo instaladas en la copia de Peperoncino. `check.mjs` recibe dos rutas de entrada, primero el repositorio de Peperoncino y después la copia de Montcastell con su página y el controlador `api/peperoncino.js`.

```sh
CHROMIUM_PATH=/ruta/a/chromium node check.mjs /ruta/a/Peperoncino /ruta/a/montcastell
```

La prueba compila el Worker desde el código fuente, aplica sus migraciones y semilla en una D1 temporal, prueba altas y permisos con identidades simuladas y sirve los archivos web de Montcastell bajo `localhost` para Chromium. Intercepta las solicitudes a la API de OpenAI en el proceso local. Utiliza direcciones terminadas en `.invalid`.

Los resultados se escriben en `results.json`. Un fallo marca el proceso con código 1. Para verificar sonido, latencia, identidad de usuario real y conservación en el despliegue, se requieren pruebas adicionales en el entorno de destino.

Para verificar los acuses con Resend simulado y el borrado privado, ejecutar también `node receipts.mjs /ruta/a/Peperoncino`.
