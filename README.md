# Hitster TV

Juego musical multijugador para **Smart TV** y **teléfonos móviles**, sin dependencias externas de Node.js.

## Características principales

- **Audio real en dos fases (sin sintetizador ni filtros DSP de voz)**:
  - **Mientras se adivina**: reproduce versiones **instrumentales o karaoke reales** (desde iTunes Search API / YouTube IFrame API).
  - **Al voltear la carta**: cambia automáticamente a la **versión original con voz** del artista junto con la portada y el año de lanzamiento.
- **9 expansiones combinables por género, época y mood**:
  1. 🇪🇸 **100% en Español**
  2. 🎸 **Rock**
  3. 💃 **Fiesta Latina / Perreo / Cumbia**
  4. 🕺 **60s–70s**
  5. 📼 **80s**
  6. 💿 **90s–2000s**
  7. ✨ **Pop Moderno**
  8. 🎬 **Soundtracks**
  9. 💔 **Cortavenas**
- **Fichas Hitster y Fase de Robo**: gana fichas acertando título y artista, cambia de canción, canjea 3 fichas por una carta o roba cartas en el turno rival.

## Estructura

- `server.js`: Servidor HTTP + WebSockets en tiempo real y motor dual de audio (karaoke/instrumental al adivinar + original con voz al revelar).
- `tv.html`: Pantalla principal para Smart TV con código QR, selector de las 9 expansiones combinables, tocadiscos animado y líneas temporales en vivo.
- `play.html`: Mando táctil móvil para unirse a la sala, combinar expansiones, ubicar canciones y robar cartas.
- `qr.js`: Generador SVG de códigos QR ISO/IEC 18004 sin dependencias.
- `songs.js`: Catálogo curado de 200 éxitos clasificados en las 9 expansiones combinables.

## Uso rápido

```bash
node server.js
```

1. Abre `http://localhost:3000/tv` en la TV o pantalla principal.
2. Escanea el código QR con los móviles conectados a la misma red Wi-Fi (o abre `http://<IP-LOCAL>:3000/play`).
3. Elige y combina tus expansiones favoritas e inicia la partida.
