# Portafolio de Paolo Campos

La web personal y las apps que aparecen en ella.

| Carpeta | Qué es | Dónde funciona |
|---|---|---|
| raíz (`index.html`, `fotos/`, `icons/`, `rutas.json`) | El portafolio | En cualquier alojamiento de páginas estáticas |
| `apps/stickers` | Stickers con los datos de un entreno | En Claude; fuera, sin conexión directa con Strava |
| `apps/fondo` | Entrenador personal conectado a Strava | Solo en Claude, que guarda el plan y da acceso a Strava |
| `apps/tu-ano` | Vídeo con las rutas del año | En Claude; fuera, sin conexión directa con Strava |
| `apps/fondo-web` | Fondo con cuentas para más personas | En un servidor propio; ver su `README.md` |

## Verlo en tu ordenador

```
python3 -m http.server 8000
```

Abre `http://localhost:8000`. Abrir `index.html` con doble clic no carga las rutas.

## Lo que no está aquí

Este repositorio es público. Por eso faltan `apps/fondo/rutas.json` y `apps/fondo/portada.json`, que guardan rutas personales con fecha y hora. Fondo funciona sin ellos, pero no dibuja la ruta de la portada ni el vídeo del año. No los subas: están en `.gitignore`.

## Actualizar

Esto es una copia del 28 de diciembre de 2026. Los cambios hechos en Claude no llegan aquí solos, ni al revés. Los datos de Strava de `index.html` (`svData`) y `rutas.json` los renueva una tarea programada en la versión de Claude.
