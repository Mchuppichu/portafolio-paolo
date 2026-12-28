# Fondo web

Plan de carrera con cuentas propias. Cada persona entra con su correo y ve solo sus datos.
No usa librerías externas: solo hace falta Node 22.13 o posterior.

## Probarlo en tu ordenador

    npm test
    DEV=1 npm start        # http://localhost:8080, código de invitación: fondo-dev

## Ponerlo en internet

Sirve cualquier alojamiento que ejecute un `Dockerfile` y ofrezca **un disco persistente**. Sin ese disco se perderían las cuentas en cada actualización.

1. Sube esta carpeta a un repositorio privado de GitHub y conéctalo al alojamiento.
2. Crea un disco persistente montado en `/data`.
3. Copia las variables de `.env.example` en los ajustes del alojamiento y rellénalas.
4. Usa una sola instancia: la base de datos es un archivo.
5. Comprueba que `/healthz` responde `{"ok":true}`.

Empieza con `SIGNUP=invite`. Para invitar, comparte `https://tu-direccion/entrar#invitacion=TU_CODIGO`.

## Strava

1. Crea la aplicación en https://www.strava.com/settings/api con el dominio de tu web.
2. Rellena `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` y `STRAVA_MAX` (las plazas que tengas concedidas).
3. Opcional: registra los avisos de Strava hacia `/strava/avisos` con `STRAVA_VERIFY_TOKEN`, para enterarte cuando alguien retira el permiso.
4. Antes de pedir la ampliación de plazas, revisa sus normas de marca: exigen su botón oficial de conexión y el texto «Powered by Strava».

Quien no tenga plaza puede escribir sus salidas o subir archivos GPX o TCX.

## Actualizar poco a poco

1. Cambia lo que quieras y sube la versión en `package.json`.
2. Explica el cambio en `public/novedades.json`: aparece en «Mi cuenta».
3. Sube el cambio a GitHub. Las pruebas se ejecutan solas y el alojamiento despliega la versión nueva.
4. Quien tenga la app abierta verá el aviso «Hay una versión nueva».

Si cambias la estructura de la base de datos, **añade** un paso al final de `MIGRATIONS` en `server/db.js` y no toques los anteriores. Antes de aplicarlo se guarda una copia.

## Añadir o corregir consejos

Están en `public/consejos.js`. Cada regla mira los datos de la persona y devuelve qué hacer, cuánta seguridad hay y su fuente. Comprueba la fuente antes de añadirla; si no hay, márcala como `practica`.

## Añadir o corregir carreras

Están en `public/carreras.js`, una por línea en `LISTA`: id, nombre, ciudad, zona, fecha, distancias, inscripción, fecha de cierre, web y si la fecha es estimada. Cambia `REVISADO` cuando las repases. No cambies los `id`: los planes guardados los usan. Las carreras pasadas se ocultan solas. `npm test` avisa si una línea está mal.

En el mismo archivo, `metas` y `nivel` deciden qué tiempos se proponen y si alguien llega a tiempo a una carrera.

## Administrar

    npm run admin -- cuentas                      # lista de cuentas
    npm run admin -- enlace correo@ejemplo.com    # enlace para cambiar la contraseña
    npm run admin -- copia                        # copia de seguridad ahora

Hay una copia diaria en `/data/copias`, que dura siete días. Está en el mismo disco: descarga una de vez en cuando.

## Antes de abrirlo al público

- Rellena `LEGAL_NAME` y `LEGAL_EMAIL`. La app guarda datos de salud: que alguien con conocimientos de protección de datos revise la página de privacidad.
- Configura el correo (`RESEND_API_KEY` y `MAIL_FROM`) para que cada persona pueda recuperar su contraseña sola.
