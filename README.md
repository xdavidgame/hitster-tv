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
- **Motor de audio híbrido con Web Audio API**:
  - **Solo Multitracks Reales (Stems)**: reproduce 4 pistas MP3 separadas sincronizadas (`drums`, `bass`, `other`, `vocals`) y desbloquea una capa cada 10s: Batería (1,000 pts) → + Bajo (800 pts) → + Guitarra/Sintes (600 pts) → + Voz al 70% (400 pts) → Master 100% (200 pts).
  - **Todas las Playlists (Filtro Automático + Stems)**: combina los multitracks reales con todo el catálogo de Hitster aplicando filtros `BiquadFilterNode` + cancelación vocal Mid-Side en tiempo real (`lowpass 130 Hz` → `290 Hz` → `1,400 Hz` sin centro vocal → `bandpass 200–4,500 Hz` → bypass) sin reiniciar `currentTime` (6s por etapa en previews de 30s).
- **Consola en TV y autocompletado en móvil**: consola de 5 bloques iluminables en TV, avatares con candado verde 🔒 al acertar, buscador con autocompletado sobre todo el catálogo en el móvil y bloqueo solo por etapa si fallas.
- **Descarga de stems (`scripts/fetch_stems.js`)**: descarga y normaliza con `ffmpeg` a MP3 ligero (96 kbps) **5 canciones famosas de muestra** por defecto desde Chorus Encore (ampliable con `--limit=N` y respaldo MUSDB18) en `public/stems/`, generando el índice `data/multitracks_catalog.json`.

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
- `scripts/fetch_stems.js` / `data/multitracks_catalog.json`: Descargador de stems reales a 96 kbps y catálogo generado.
- `tv.html` / `play.html`: Vistas principales con selector de modo de juego en el Lobby.
- `qr.js` / `songs.js`: Generador SVG de códigos QR y catálogo musical.

## Uso rápido

```bash
# Opcional: regenerar o ampliar los stems de muestra (por defecto 5 pistas famosas a 96 kbps)
node scripts/fetch_stems.js

# Iniciar el servidor
node server.js
```

1. Abre `http://localhost:3000/tv` en la TV o pantalla principal.
2. Escanea el código QR con los móviles conectados a la misma red Wi-Fi (`http://<IP-LOCAL>:3000/play`).
3. Elige **Hitster Musical**, **Completa la Frase** o **Desbloquea la Pista** en el Lobby e inicia la partida.
