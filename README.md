# Hitster TV — Paquete de Party Games

Plataforma multijugador local para **Smart TV** y **teléfonos móviles** (sin dependencias externas de Node.js), con sala compartida, unión por código QR, reconexión automática y **3 juegos completos** intercambiables desde el Lobby.

## Juegos incluidos

### 1. 🎵 Hitster Musical (1+ jugadores)
- **Audio real en dos fases (sin sintetizador ni filtros DSP de voz)**:
  - **Mientras se adivina**: reproduce versiones **instrumentales o karaoke reales** (iTunes Search API / YouTube IFrame API).
  - **Al voltear la carta**: reproduce la **versión original con voz** junto con portada y año de lanzamiento.
- **9 expansiones combinables**: 🇪🇸 100% en Español, 🎸 Rock, 💃 Fiesta Latina / Perreo / Cumbia, 🕺 60s–70s, 📼 80s, 💿 90s–2000s, ✨ Pop Moderno, 🎬 Soundtracks y 💔 Cortavenas (200 canciones).
- **Fichas Hitster y Fase de Robo**.

### 2. 💬 Completa la Frase — estilo Quiplash (3 a 12 jugadores)
- **Fase 1 (Escritura — 60s)**: cada jugador recibe 2 frases absurdas en español (banco de 62 frases normales + botón **Ayúdame** para autocompletar respuestas graciosas). Emparejamiento 1 vs 1 sin enfrentamientos consigo mismo.
- **Fase 2 (Duelos y Votación — 20s)**: respuestas anónimas lado a lado en TV, votación desde los móviles ajenos al duelo, revelación con porcentajes y bono de **+250 pts (Quiplash)** por unanimidad. Ronda 2 vale **puntos dobles (×2)**.
- **Fase 3 (Ronda Final — todos contra todos)**: una frase única (banco de 20 retos finales) con votación por medallas (🥇 Oro +500, 🥈 Plata +300, 🥉 Bronce +150).
- **Fase 4 (Podio y Regreso al Lobby)**: podio animado con medallas, premios especiales, efectos de sonido independientes vía Web Audio API y botón para volver al Lobby sin volver a escanear el QR.

### 3. 🎚️ Desbloquea la Pista — estilo Bandle (2 a 12 jugadores)
- **Motor de audio híbrido con Web Audio API (7 etapas progresivas)**:
  - **Solo Multitracks Reales (Stems)**: reproduce las pistas separadas sincronizadas en 7 capas (~7.5s por capa):
    1. **Bombo y Pulso (1,200 pts)**: `drums` con filtro `lowpass` 350 Hz.
    2. **Batería Completa (1,000 pts)**: `drums` al 100% sin filtro.
    3. **+ Línea de Bajo (800 pts)**: entra `bass` al 100%.
    4. **+ Acompañamiento / Armonía (600 pts)**: `keys`/`rhythm` o `other` al 50% con `lowpass` 900 Hz.
    5. **+ Riff / Guitarra / Sinte Líder (400 pts)**: `other` (y `guitar`) al 100% sin filtros (instrumental completa sin voz).
    6. **+ Voz al 70% (250 pts)**: entra `vocals` al 70%.
    7. **Master Completo (100 pts)**: mezcla original al 100%.
  - **Todas las Playlists (Filtro Automático + Stems)**: combina los multitracks reales con todo el catálogo de Hitster aplicando un grafo continuo de 7 buses paralelos con `BiquadFilterNode` y cancelación vocal *Mid-Side* sin reiniciar `currentTime` (~4.5s por etapa en previews de 30s).
- **Consola en TV y autocompletado en móvil**: consola de 7 bloques iluminables en TV, avatares con candado verde 🔒 al acertar, selector de **5, 10 o 20 rondas** con orden aleatorio sin repetición entre partidas consecutivas, buscador con autocompletado sobre todo el catálogo en el móvil y bloqueo solo por etapa si fallas.
- **Descarga de stems (`scripts/fetch_stems.js`)**: descarga y normaliza con `ffmpeg` a MP3 ligero (88–96 kbps) canciones famosas reales desde Chorus Encore (con respaldo MUSDB18) en `public/stems/`, generando el índice `data/multitracks_catalog.json` (con soporte `--add=N` y `--limit=N`).

## Estructura modular

- `server.js`: Orquestador HTTP + WebSockets, gestión de salas, QR y despacho por `gameMode`.
- `games/hitster.js`: Motor y API de audio dual de Hitster Musical.
- `games/quiplash.js`: Motor y máquina de estados de Completa la Frase.
- `games/quiplash-prompts.json`: Banco de frases y respuestas de ayuda en español.
- `games/sfx.js`: Efectos de sonido independientes en TV para Completa la Frase y Bandle.
- `games/quiplash-tv.js` / `games/quiplash-play.js`: Vistas de TV y móvil para Completa la Frase.
- `games/bandle.js`: Motor multijugador y rutas `/api/bandle/{catalog,stem,audio}` de Desbloquea la Pista.
- `games/bandle-audio.js`: Motor híbrido Web Audio API (stems sincronizados + grafo de filtros en vivo).
- `games/bandle-tv.js` / `games/bandle-play.js`: Vistas de TV y móvil para Desbloquea la Pista.
- `scripts/ensure_stems.js`: Caché bajo demanda y precarga desde el CDN del GitHub Release (`v1.0-stems`) para despliegues efímeros en Render (sirve las 128 canciones al instante sin requerir `ffmpeg` ni descargas masivas en el arranque).
- `scripts/fetch_stems.js` / `data/multitracks_catalog.json`: Descargador de stems reales a 88–96 kbps y catálogo de 128 canciones multitrack.
- `tv.html` / `play.html`: Vistas principales con selector de modo de juego en el Lobby.
- `qr.js` / `songs.js`: Generador SVG de códigos QR y catálogo musical.

## Uso rápido y despliegue en Render

```bash
# Inicia el servidor inmediatamente con las 128 canciones disponibles
npm start
```

- **Local / LAN**: abre `http://localhost:3000/tv` en la TV, escanea el QR con los móviles (`http://<IP-LOCAL>:3000/play`) y elige **Hitster Musical**, **Completa la Frase** o **Desbloquea la Pista**.
- **Render (sistema de archivos efímero)**: el servidor arranca en milisegundos exponiendo las 128 canciones del catálogo y descarga/cachea cada stem (~600 KB) y portada bajo demanda desde el CDN de GitHub (`v1.0-stems`), precargando la ronda en curso y la siguiente en segundo plano (opcionalmente `npm run download-stems` predescarga el paquete completo).
