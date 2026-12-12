/**
 * Zero-dependency ISO/IEC 18004 QR Code SVG Generator (Byte Mode, ECC Level L/M)
 * Works in both Node.js (CommonJS) and Browser (window.QR).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QR = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Capacities for Byte mode at ECC Level M (index = version 1..10)
  // [totalCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataCwGroup1, numBlocksGroup2, dataCwGroup2]
  const VERSION_TABLE_M = [
    null,
    [26, 10, 1, 16, 0, 0],   // v1: 14 bytes max
    [44, 16, 1, 28, 0, 0],   // v2: 26 bytes max
    [70, 26, 1, 44, 0, 0],   // v3: 42 bytes max
    [100, 18, 2, 32, 0, 0],  // v4: 62 bytes max
    [134, 24, 2, 43, 0, 0],  // v5: 84 bytes max
    [172, 16, 4, 27, 0, 0],  // v6: 106 bytes max
    [196, 18, 4, 31, 0, 0],  // v7: 122 bytes max
    [242, 22, 2, 38, 2, 39], // v8: 152 bytes max
    [292, 22, 3, 36, 2, 37], // v9: 180 bytes max
    [346, 26, 4, 43, 1, 44]  // v10: 213 bytes max
  ];

  const ALIGNMENT_POSITIONS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50]
  ];

  // GF(256) tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      EXP[i] = EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function polyMul(p, q) {
    const res = new Uint8Array(p.length + q.length - 1);
    for (let i = 0; i < p.length; i++) {
      for (let j = 0; j < q.length; j++) {
        res[i + j] ^= gfMul(p[i], q[j]);
      }
    }
    return res;
  }

  function rsGeneratorPoly(degree) {
    let g = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      g = polyMul(g, new Uint8Array([1, EXP[i]]));
    }
    return g;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) {
        rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
      }
      rem[ecLen - 1] = gfMul(gen[ecLen], factor);
    }
    return rem;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff) {
        const next = str.charCodeAt(++i);
        const cp = ((c - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function pickVersion(byteLength) {
    for (let v = 1; v <= 10; v++) {
      const info = VERSION_TABLE_M[v];
      const totalDataCw = info[2] * info[3] + info[4] * info[5];
      const lenBits = v <= 9 ? 8 : 16;
      const maxBytes = Math.floor((totalDataCw * 8 - 4 - lenBits) / 8);
      if (byteLength <= maxBytes) return v;
    }
    throw new Error('QR payload too long (max 213 UTF-8 bytes)');
  }

  function buildCodewords(bytes, version) {
    const info = VERSION_TABLE_M[version];
    const ecLen = info[1];
    const g1Blocks = info[2];
    const g1DataCw = info[3];
    const g2Blocks = info[4];
    const g2DataCw = info[5];
    const totalDataCw = g1Blocks * g1DataCw + g2Blocks * g2DataCw;

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }

    // Mode indicator: Byte mode = 0100
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    const capacityBits = totalDataCw * 8;
    const terminator = Math.min(4, capacityBits - bits.length);
    pushBits(0, terminator);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = new Uint8Array(totalDataCw);
    for (let i = 0; i < bits.length / 8; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      dataCodewords[i] = b;
    }

    const padBytes = [0xec, 0x11];
    for (let i = bits.length / 8, p = 0; i < totalDataCw; i++, p ^= 1) {
      dataCodewords[i] = padBytes[p];
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < g1Blocks; b++) {
      const slice = dataCodewords.slice(offset, offset + g1DataCw);
      offset += g1DataCw;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecLen));
    }
    for (let b = 0; b < g2Blocks; b++) {
      const slice = dataCodewords.slice(offset, offset + g2DataCw);
      offset += g2DataCw;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecLen));
    }

    const interleaved = [];
    const maxDataLen = Math.max(g1DataCw, g2DataCw);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        interleaved.push(ecBlocks[b][i]);
      }
    }
    return interleaved;
  }

  function createEmptyMatrix(size) {
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    return { size, modules, isFunc };
  }

  function setFunctionModule(grid, x, y, dark) {
    if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) return;
    grid.modules[y][x] = dark ? 1 : 0;
    grid.isFunc[y][x] = 1;
  }

  function drawFinder(grid, cx, cy) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const dark = dist !== 2 && dist !== 4;
        setFunctionModule(grid, x, y, dark);
      }
    }
  }

  function drawAlignment(grid, cx, cy) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunctionModule(grid, cx + dx, cy + dy, dist !== 1);
      }
    }
  }

  function drawFunctionPatterns(grid, version) {
    const size = grid.size;

    // Timing patterns
    for (let i = 0; i < size; i++) {
      setFunctionModule(grid, 6, i, i % 2 === 0);
      setFunctionModule(grid, i, 6, i % 2 === 0);
    }

    // Finder patterns + separators
    drawFinder(grid, 3, 3);
    drawFinder(grid, size - 4, 3);
    drawFinder(grid, 3, size - 4);

    // Alignment patterns
    const coords = ALIGNMENT_POSITIONS[version];
    for (let i = 0; i < coords.length; i++) {
      for (let j = 0; j < coords.length; j++) {
        if (
          (i === 0 && j === 0) ||
          (i === 0 && j === coords.length - 1) ||
          (i === coords.length - 1 && j === 0)
        ) {
          continue;
        }
        drawAlignment(grid, coords[i], coords[j]);
      }
    }

    // Reserve format information areas
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunctionModule(grid, 8, i, false);
        setFunctionModule(grid, i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      setFunctionModule(grid, size - 1 - i, 8, false);
    }
    for (let i = 0; i < 7; i++) {
      setFunctionModule(grid, 8, size - 1 - i, false);
    }
    // Dark module
    setFunctionModule(grid, 8, size - 8, true);

    // Version info for version >= 7
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) {
        rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      }
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunctionModule(grid, a, b, bit);
        setFunctionModule(grid, b, a, bit);
      }
    }
  }

  function drawFormatBits(grid, mask) {
    // ECC Level M = 00
    const data = (0b00 << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const bits = ((data << 10) | rem) ^ 0x5412;
    const size = grid.size;

    // First copy (top-left)
    for (let i = 0; i <= 5; i++) setFunctionModule(grid, 8, i, ((bits >>> i) & 1) !== 0);
    setFunctionModule(grid, 8, 7, ((bits >>> 6) & 1) !== 0);
    setFunctionModule(grid, 8, 8, ((bits >>> 7) & 1) !== 0);
    setFunctionModule(grid, 7, 8, ((bits >>> 8) & 1) !== 0);
    for (let i = 9; i < 15; i++) setFunctionModule(grid, 14 - i, 8, ((bits >>> i) & 1) !== 0);

    // Second copy (top-right and bottom-left)
    for (let i = 0; i < 8; i++) {
      setFunctionModule(grid, size - 1 - i, 8, ((bits >>> i) & 1) !== 0);
    }
    for (let i = 8; i < 15; i++) {
      setFunctionModule(grid, 8, size - 15 + i, ((bits >>> i) & 1) !== 0);
    }
    setFunctionModule(grid, 8, size - 8, true);
  }

  function placeCodewords(grid, codewords) {
    const size = grid.size;
    let bitIdx = 0;
    const totalBits = codewords.length * 8;

    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!grid.isFunc[y][x] && bitIdx < totalBits) {
            const bit = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
            grid.modules[y][x] = bit ? 1 : 0;
            bitIdx++;
          }
        }
      }
    }
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyMask(grid, mask) {
    for (let y = 0; y < grid.size; y++) {
      for (let x = 0; x < grid.size; x++) {
        if (!grid.isFunc[y][x] && maskBit(mask, x, y)) {
          grid.modules[y][x] ^= 1;
        }
      }
    }
  }

  function penaltyScore(grid) {
    const n = grid.size;
    const m = grid.modules;
    let score = 0;

    // Rule 1: runs of same color >= 5
    for (let y = 0; y < n; y++) {
      let runColor = m[y][0];
      let runLen = 1;
      for (let x = 1; x < n; x++) {
        if (m[y][x] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = m[y][x];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }

    for (let x = 0; x < n; x++) {
      let runColor = m[0][x];
      let runLen = 1;
      for (let y = 1; y < n; y++) {
        if (m[y][x] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = m[y][x];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const c = m[y][x];
        if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) {
          score += 3;
        }
      }
    }

    // Rule 4: dark ratio
    let dark = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) dark += m[y][x];
    }
    const total = n * n;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    if (k > 0) score += k * 10;

    return score;
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(String(text));
    const version = pickVersion(bytes.length);
    const size = version * 4 + 17;
    const codewords = buildCodewords(bytes, version);

    let bestGrid = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const grid = createEmptyMatrix(size);
      drawFunctionPatterns(grid, version);
      placeCodewords(grid, codewords);
      applyMask(grid, mask);
      drawFormatBits(grid, mask);
      const score = penaltyScore(grid);
      if (score < bestScore) {
        bestScore = score;
        bestGrid = grid;
      }
    }

    return bestGrid;
  }

  function toSVG(text, options) {
    const opts = options || {};
    const margin = opts.margin !== undefined ? opts.margin : 3;
    const darkColor = opts.dark || '#0d0f14';
    const lightColor = opts.light || '#ffffff';
    const sizePx = opts.size || 240;

    const grid = encodeMatrix(text);
    const total = grid.size + margin * 2;
    const paths = [];

    for (let y = 0; y < grid.size; y++) {
      for (let x = 0; x < grid.size; x++) {
        if (grid.modules[y][x]) {
          paths.push(`M${x + margin},${y + margin}h1v1h-1z`);
        }
      }
    }

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
      `width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code">` +
      `<rect width="${total}" height="${total}" fill="${lightColor}" rx="2"/>` +
      `<path d="${paths.join('')}" fill="${darkColor}"/>` +
      `</svg>`
    );
  }

  return {
    encodeMatrix,
    toSVG
  };
});
