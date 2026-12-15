// Genera el icono PROVISIONAL resources/icon.ico (tarea T010).
// Diseño: círculo negro con un anillo rojo y un punto al centro (lenguaje circular, plan §9.2;
// "todo nace de un punto", plan §9.12). Colores = tokens --bg-0 y --urgent-max.
// Sin dependencias: escribe los PNG/BMP a mano. Uso: npm run icon (Node ejecuta .mts directo).
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../resources/icon.ico')
const SIZES = [16, 24, 32, 48, 64, 128, 256]
const RED = [0xff, 0x2a, 0x1f] // --urgent-max
const BG = [0x00, 0x00, 0x00] // --bg-0
const SS = 4 // submuestreo por eje para suavizar bordes

/** Píxeles RGBA, de arriba hacia abajo. */
function render(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4)
  const c = size / 2
  const rDisc = size * 0.5
  const rRingOut = size * 0.4
  const rRingIn = size * 0.3
  const rDot = size * 0.09
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let disc = 0
      let red = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const r = Math.hypot(x + (sx + 0.5) / SS - c, y + (sy + 0.5) / SS - c)
          if (r <= rDisc) {
            disc++
            if ((r >= rRingIn && r <= rRingOut) || r <= rDot) red++
          }
        }
      }
      const i = (y * size + x) * 4
      if (disc > 0) {
        const t = red / disc
        for (let k = 0; k < 3; k++) px[i + k] = Math.round(RED[k] * t + BG[k] * (1 - t))
      }
      px[i + 3] = Math.round((disc / (SS * SS)) * 255)
    }
  }
  return px
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size: number, px: Uint8Array): Buffer {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0 // filtro: ninguno
    Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * stride + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bits por canal
  ihdr[9] = 6 // RGBA
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

/** BMP de 32 bits (BGRA, de abajo hacia arriba) como lo espera un .ico. */
function bmp(size: number, px: Uint8Array): Buffer {
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8) // alto doble: imagen + máscara
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  header.writeUInt32LE(size * size * 4, 20)
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = ((size - 1 - y) * size + x) * 4
      const d = (y * size + x) * 4
      pixels[d] = px[s + 2]
      pixels[d + 1] = px[s + 1]
      pixels[d + 2] = px[s]
      pixels[d + 3] = px[s + 3]
    }
  }
  const mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size) // todo 0: manda el canal alfa
  return Buffer.concat([header, pixels, mask])
}

// Windows espera BMP en tamaños chicos y PNG en 256 px.
const images = SIZES.map((size) => {
  const px = render(size)
  return { size, data: size >= 256 ? png(size, px) : bmp(size, px) }
})

const head = Buffer.alloc(6)
head.writeUInt16LE(0, 0)
head.writeUInt16LE(1, 2) // tipo: icono
head.writeUInt16LE(images.length, 4)

let offset = 6 + 16 * images.length
const entries = images.map(({ size, data }) => {
  const e = Buffer.alloc(16)
  e[0] = size >= 256 ? 0 : size
  e[1] = size >= 256 ? 0 : size
  e.writeUInt16LE(1, 4)
  e.writeUInt16LE(32, 6)
  e.writeUInt32LE(data.length, 8)
  e.writeUInt32LE(offset, 12)
  offset += data.length
  return e
})

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, Buffer.concat([head, ...entries, ...images.map((i) => i.data)]))
console.log(`Icono provisional escrito en ${OUT}`)
