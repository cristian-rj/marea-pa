# Marea PA

Planificador de pesca costera para Panamá. Toca un punto del mar y te dice cuándo salir, qué puedes encontrar, con qué señuelo y con qué bajo de línea.

## Qué hace

- **Veredicto del día**: mejores ventanas, puntaje de 0 a 100 por hora con su desglose y semáforo de mar.
- **Mapa con capas animadas**: viento, olas, temperatura del agua, corriente y lluvia, con línea de tiempo de 4 días.
- **Pronóstico de 7 días**: marea, períodos solunares, fase lunar y tabla cada 3 horas.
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
| `js/store.js` | Ajustes, spots, capturas, caché y consultas a Open-Meteo |
| `js/map.js` | Mapa, capas animadas y medición |
| `js/charts.js` | Gráficos SVG |
| `js/app.js` | Interfaz |
| `sw.js` | Funcionamiento sin conexión |

Al añadir un archivo nuevo a la app, inclúyelo también en la lista `SHELL` de `sw.js`.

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

- **Open-Meteo**: el plan gratuito es [sólo para uso no comercial](https://open-meteo.com/en/terms). Para monetizar la app hace falta una suscripción.
- **Mapas**: OpenStreetMap, Esri y OpenSeaMap. Revisa sus condiciones de uso antes de un lanzamiento comercial.
- **Costa**: Natural Earth (dominio público). **Iconos**: Lucide (ISC). **Mapa**: Leaflet (BSD-2). **Tipografías**: SIL OFL.

Las mareas provienen de un modelo global de unos 8 km de resolución. No usar para navegación.
