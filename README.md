# Hitster TV

Juego musical multijugador para **Smart TV** y **teléfonos móviles**, sin dependencias externas de Node.js.

## Estructura

- `server.js`: Servidor HTTP + WebSockets en tiempo real, motor de juego y resolución de fragmentos de 30s (iTunes Search API con caché).
- `tv.html`: Interfaz para la pantalla principal / TV con tocadiscos animado, código QR de sala y líneas temporales en vivo.
- `play.html`: Mando táctil para móviles (unirse a la sala, elegir hueco cronológico, bonus por acertar título/artista y robo con fichas Hitster).
- `qr.js`: Generador SVG de códigos QR ISO/IEC 18004 sin dependencias (compatible con Node.js y navegador).
- `songs.js`: Catálogo curado de éxitos desde los años 50 hasta los 2020s en inglés y español.

## Uso rápido

```bash
node server.js
```

1. Abre `http://localhost:3000/tv` en la TV o pantalla principal.
2. Escanea el código QR con los móviles conectados a la misma red Wi-Fi (o abre `http://<IP-LOCAL>:3000/play`).
3. ¡Inicia la partida y ordena las canciones cronológicamente!
