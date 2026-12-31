# Marea PA

Planificador de pesca costera para Panamá. Toca un punto del mar y te dice cuándo salir, qué puedes encontrar, con qué señuelo y con qué bajo de línea.

## Qué hace

- **Veredicto del día**: mejores ventanas, puntaje de 0 a 100 por hora con su desglose y semáforo de mar.
- **Mapa con capas animadas**: viento, olas, temperatura del agua, corriente y lluvia, con línea de tiempo de 4 días.
- **Pronóstico de 7 días**: marea, períodos solunares, fase lunar y tabla cada 3 horas.
- **Tabla de mareas** de cualquier mes, calculada en el teléfono y sin internet.
- **Identificar un pez por foto**: 84 especies, en el propio teléfono; la foto no se envía.
- **Mis documentos**: carné de pesca, cédula, carné de residente o pasaporte, cifrados en el teléfono con PIN y disponibles sin señal. Avisa antes del vencimiento.
- **Cuenta opcional**: copia spots, capturas y fotos entre teléfonos. Sin cuenta, la app funciona igual.
- **Límites y reporte**: avisa de las especies de liberación obligatoria y del máximo por bote y día, y prepara un reporte de capturas en PDF o CSV.
- **Comparar spots**: tus lugares y los clásicos, ordenados por su mejor tramo de cada día.
- **Bitácora**: capturas con foto que registran solas la marea, el viento y la luna; patrones y exportación CSV.
- **Planear salida**: mensaje para WhatsApp, evento de calendario con aviso y lista de salida.
- **Guía**: 21 especies ilustradas, 10 señuelos con su técnica animada y normativa por zona.
- **Instalable y sin conexión**: guarda la app y el último pronóstico consultado.

## Estructura

Sitio estático, sin compilación ni dependencias que instalar. GitHub Pages lo sirve tal cual.

| Ruta | Contenido |
|---|---|
| `js/data.js` | Zonas, normativa, spots, especies, señuelos y bajos. **Aquí se edita el conocimiento local.** |
| `js/engine.js` | Cálculo puro: marea, luna, puntaje, ventanas, semáforo y recomendaciones |
| `js/sources.js` | Marea armónica y lectura del archivo de NOAA |
| `js/store.js` | Ajustes, spots, capturas, caché y red. Interruptor `OPEN_METEO` |
| `js/fishid.js`, `js/fishid.worker.js` | Identificador de peces |
| `js/docs.js` | Cartera de documentos cifrada |
| `js/account.js` | Cuenta y sincronización con Supabase |
| `js/rules.js` | Reglas de captura y reporte |
| `data/` | Costa, constantes de marea, poblados y clasificador de peces |
| `tools/noaa.py` | Genera el pronóstico propio desde los modelos abiertos de NOAA |
| `js/map.js` | Mapa, capas animadas y medición |
| `js/charts.js` | Gráficos SVG |
| `js/app.js` | Interfaz |
| `sw.js` | Funcionamiento sin conexión |

Al añadir un archivo nuevo a la app, inclúyelo también en la lista `SHELL` de `sw.js`.

## Pronóstico propio

`.github/workflows/pronostico.yml` ejecuta `tools/noaa.py` cada 6 horas: descarga de NOAA GFS y GFS-Wave sólo los campos necesarios, recorta Panamá y publica `panama.json` (unos 0.4 MB comprimido) en la rama `datos`. No usa claves ni tiene costo en un repositorio público. La rama se crea sola la primera vez que el flujo corre en `main`.

Mientras ese archivo no exista, o si deja de cubrir los dos días siguientes, la app recurre a Open-Meteo. GitHub puede pausar los flujos programados de un repositorio sin actividad durante 60 días: se reactivan en la pestaña Actions.

## Identificador de peces

El codificador de imagen es [BioCLIP](https://huggingface.co/imageomics/bioclip) en [ONNX int8](https://huggingface.co/TomHarteveld/bioclip-vision-onnx) (89 MB, descargado de Hugging Face sólo si el usuario lo pide, con versión fija y huella SHA-256 verificada). Encima lleva un clasificador lineal propio de 84 especies, `data/fish-id.json`, ajustado con 3538 fotos abiertas de iNaturalist (`tools/fotos-peces.json`).

Medido con 1067 fotos de 2025 y 2026 que no se usaron en el ajuste, sabiendo la costa: acierta a la primera el 75 % y entre tres opciones el 90 %. Cuando dice "Muy probable" (47 % de las fotos) acierta el 98 %. Varias corvinas y róbalos tienen muy pocas fotos de referencia: ahí es menos fiable.

## Mis documentos

Las fotos y los números se cifran con AES-GCM. La llave es aleatoria y se guarda envuelta con otra derivada del PIN (PBKDF2, 600 000 vueltas). Nada se envía a un servidor ni entra en la copia de seguridad. Quedan sin cifrar sólo el tipo de documento y la fecha de vencimiento, para poder avisar.

Límites: un PIN numérico protege frente a quien toma el teléfono, no frente a un análisis forense del dispositivo. Si se olvida, los documentos no se recuperan. Todas las páginas de `cristian-rj.github.io` comparten almacenamiento en el navegador; un dominio propio separaría la app del resto.

## Cuenta y nube

Proyecto de Supabase `marea-pa`. La estructura de la base de datos está en `supabase/migrations/` y las funciones en `supabase/functions/`.

- La clave de `js/account.js` es pública a propósito: cada usuario sólo llega a sus filas y a su carpeta de fotos por las reglas de la base de datos (RLS). La clave secreta nunca va en este repositorio.
- Se sincroniza por diferencias. Si dos teléfonos cambian lo mismo, gana la edición más reciente; los borrados también viajan.
- Los documentos de identidad no se suben nunca.
- Se crea la cuenta con usuario, correo y contraseña, y se entra con el usuario o el correo. Lo hace la función `supabase/functions/acceso/`, que limita los intentos y no revela el correo de nadie.
- El correo no se verifica y no hay recuperación de contraseña: para eso hace falta un servicio de envío propio (SMTP en el panel de Supabase). El correo de prueba de Supabase sólo escribe a los miembros del equipo.
- En el plan gratuito, Supabase pausa el proyecto tras una semana con poca actividad. La app sigue funcionando sin sincronizar hasta que se reactive.

## Reglas de pesca

Salen de los [Decretos Ejecutivos 9 y 10 de 2026](https://s3-legispan.asamblea.gob.pa/legispan/GACETAS/2020/2026/30543-E_2026.pdf) (Gaceta Oficial 30543-E) y están en `js/rules.js`, `js/data.js` y `js/docs.js`.

- Hasta 25 peces retenidos por bote y día, o 15 en salida turística. No hay tallas mínimas en los decretos: ARAP puede fijarlas por resolución, así que conviene revisar las novedades.
- Liberación obligatoria: picudos, pez gallo, cubera del Caribe, tiburones y rayas. Sábalo real: 1 por bote y día.
- El pez espada aparece con 1 permitido en el Decreto 9 y como liberación obligatoria en el Decreto 10, específico de picudos. La app aplica el más estricto.
- El reporte reúne los datos que piden los decretos, pero no se envía a ARAP: no encontramos publicado su canal digital ni un formato oficial. La app sólo cuenta lo que anota su usuario, no lo de todo el bote.

## Desarrollo

```bash
python3 -m http.server 8000
```

```bash
node --test
```

## Cómo se calcula el puntaje

| Factor | Pacífico | Caribe |
|---|---|---|
| Movimiento de agua | 36 | 16 |
| Luz | 25 | 33 |
| Clima y mar | 15 | 25 |
| Amplitud del día | 11 | 4 |
| Período solunar | 7 | 14 |
| Fase lunar | 6 | 8 |

Con mar peligroso (viento ≥ 38 km/h, rachas ≥ 55 km/h, olas ≥ 2.2 m o tormenta probable) el puntaje se limita a 30. Los pesos y umbrales están en `js/engine.js`.

## Datos y licencias

- **NOAA GFS y GFS-Wave**: dominio público, también para uso comercial.
- **Marea**: constantes de NOAA CO-OPS (dominio público) y [TICON-4](https://doi.org/10.17882/109129) (CC BY 4.0), motor [Slackwater](https://openwaters.io/tides/slackwater/) (MIT).
- **Open-Meteo**: respaldo, corrientes y búsqueda de lugares que no estén en la lista local. Su plan gratuito es [sólo para uso no comercial](https://open-meteo.com/en/terms). **Antes de monetizar, pon `OPEN_METEO` en `false`** en `js/store.js`: se pierde sólo la capa de corriente y el respaldo.
- **BioCLIP** y **ONNX Runtime Web**: MIT. Los autores de BioCLIP piden, sin exigirlo la licencia, que los productos derivados también sean abiertos.
- **Poblados**: GeoNames (CC BY 4.0).
- **Mapas**: OpenStreetMap, Esri y OpenSeaMap. Revisa sus condiciones de uso antes de un lanzamiento comercial.
- **Costa**: Natural Earth (dominio público). **Iconos**: Lucide (ISC). **Mapa**: Leaflet (BSD-2). **Tipografías**: SIL OFL.

La marea es una predicción astronómica: no incluye el efecto del viento ni de la presión. Viento y olas vienen de modelos de unos 25 km. No usar para navegación.
