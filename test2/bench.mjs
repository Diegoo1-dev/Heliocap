/**
 * test2/bench.mjs
 * 
 * Benchmark script for SVBony SV705C:
 * 1. Test 1 – Raw frame rate (how fast can we pull frames from SDK alone)
 * 2. Test 2 – Frame rate while encoding PNG synchronously  
 * 3. Test 3 – Frame rate while copying buffer to async queue (our new approach)
 * 4. Test 4 – PNG encode time per frame
 * 
 * Run: node test2/bench.mjs
 */

import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'
import zlib from 'zlib'
import { writeFileSync, mkdirSync } from 'fs'
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const koffi = require('../node_modules/koffi/index.js')

const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')

// ─── Load SDK ─────────────────────────────────────────────────────────────────

const lib = koffi.load(DLL_PATH)
const fnGetNum        = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo       = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnGetProperty   = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])
const fnOpen          = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose         = lib.func('SVBCloseCamera', 'int', ['int'])
const fnSetOutputType = lib.func('SVBSetOutputImageType', 'int', ['int', 'int'])
const fnSetROI        = lib.func('SVBSetROIFormat', 'int', ['int', 'int', 'int', 'int', 'int', 'int'])
const fnSetMode       = lib.func('SVBSetCameraMode', 'int', ['int', 'int'])
const fnSetParam      = lib.func('SVBSetControlValue', 'int', ['int', 'int', 'long', 'int'])
const fnStartCapture  = lib.func('SVBStartVideoCapture', 'int', ['int'])
const fnStopCapture   = lib.func('SVBStopVideoCapture', 'int', ['int'])
const fnGetFrame      = lib.func('SVBGetVideoData', 'int', ['int', 'void *', 'long', 'int'])

// ─── Connect camera ───────────────────────────────────────────────────────────

function connectCamera() {
  const n = fnGetNum()
  if (n === 0) throw new Error('No cameras found!')
  console.log(`Found ${n} camera(s)`)

  const infoBuf = Buffer.alloc(104, 0)
  fnGetInfo(infoBuf, 0)
  const cameraId = infoBuf.readInt32LE(100)
  const name = infoBuf.slice(0, 32).toString('utf8').replace(/\0/g, '').trim()
  console.log(`Camera: ${name} (ID=${cameraId})`)

  let err = fnOpen(cameraId)
  if (err !== 0) {
    err = fnOpen(0)
    if (err !== 0) throw new Error(`SVBOpenCamera failed: ${err}`)
  }

  // Read max resolution
  const propBuf = Buffer.alloc(128, 0)
  fnGetProperty(cameraId, propBuf)
  const maxHeight = propBuf.readInt32LE(0)
  const maxWidth  = propBuf.readInt32LE(4)
  const isColor   = propBuf.readInt32LE(8) === 1

  console.log(`Resolution: ${maxWidth}x${maxHeight}, Color: ${isColor}`)

  // Use RGB24 or Y8
  const imgType = isColor ? 10 : 5
  fnSetOutputType(cameraId, imgType)
  fnSetROI(cameraId, 0, 0, maxWidth, maxHeight, 1)
  fnSetMode(cameraId, 0)

  // Set exposure to 10ms (10000µs) and gain to 100
  fnSetParam(cameraId, 1, 10000, 0)  // exposure
  fnSetParam(cameraId, 0, 100, 0)    // gain

  return { cameraId, width: maxWidth, height: maxHeight, isColor }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getFrameSync(cameraId, buf) {
  const err = fnGetFrame(cameraId, buf, buf.length, 2000)
  return err === 0
}

async function getFrameAsync(cameraId, buf) {
  return new Promise((resolve) => {
    fnGetFrame.async(cameraId, buf, buf.length, 2000, (err, ret) => {
      resolve(ret === 0)
    })
  })
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8)
  return c ^ 0xFFFFFFFF
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0)
  const typeB = Buffer.from(type, 'ascii')
  const crcData = Buffer.concat([typeB, data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcData) >>> 0, 0)
  return Buffer.concat([len, typeB, data, crc])
}

function encodeRawToPNG(raw, width, height, isColor) {
  // Convert RGB24→RGBA or Y8→RGBA
  const numPixels = width * height
  const rgba = Buffer.alloc(numPixels * 4)
  if (isColor && raw.length === numPixels * 3) {
    for (let i = 0, j = 0; i < numPixels; i++, j += 3) {
      rgba[i*4]   = raw[j]
      rgba[i*4+1] = raw[j+1]
      rgba[i*4+2] = raw[j+2]
      rgba[i*4+3] = 255
    }
  } else {
    for (let i = 0; i < numPixels; i++) {
      const v = raw[i]
      rgba[i*4] = rgba[i*4+1] = rgba[i*4+2] = v; rgba[i*4+3] = 255
    }
  }

  const rowBytes = width * 4
  const scanlines = Buffer.alloc((rowBytes + 1) * height)
  for (let y = 0; y < height; y++) {
    scanlines[y * (rowBytes + 1)] = 0
    rgba.copy(scanlines, y * (rowBytes + 1) + 1, y * rowBytes, (y+1) * rowBytes)
  }
  const compressed = zlib.deflateSync(scanlines, { level: 1 })

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))])
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

// ─── Tests ────────────────────────────────────────────────────────────────────

async function testRawFPS(cam, durationSec = 5) {
  console.log(`\n=== TEST 1: Raw async frame rate (${durationSec}s) ===`)
  const bpp = cam.isColor ? 3 : 1
  const buf = Buffer.alloc(cam.width * cam.height * bpp)
  fnStartCapture(cam.cameraId)

  let count = 0
  const end = Date.now() + durationSec * 1000
  while (Date.now() < end) {
    const ok = await getFrameAsync(cam.cameraId, buf)
    if (ok) count++
  }
  fnStopCapture(cam.cameraId)

  const fps = count / durationSec
  console.log(`  Frames: ${count}, FPS: ${fps.toFixed(1)}`)
  return fps
}

async function testFPSWithSyncPNG(cam, durationSec = 5) {
  console.log(`\n=== TEST 2: FPS with SYNC PNG encode+write per frame (${durationSec}s) ===`)
  const bpp = cam.isColor ? 3 : 1
  const buf = Buffer.alloc(cam.width * cam.height * bpp)
  mkdirSync(path.join(__dirname, 'out_sync'), { recursive: true })
  fnStartCapture(cam.cameraId)

  let count = 0
  const end = Date.now() + durationSec * 1000
  while (Date.now() < end) {
    const ok = await getFrameAsync(cam.cameraId, buf)
    if (!ok) continue
    const png = encodeRawToPNG(buf, cam.width, cam.height, cam.isColor)
    writeFileSync(path.join(__dirname, 'out_sync', `f${count}.png`), png)
    count++
  }
  fnStopCapture(cam.cameraId)

  const fps = count / durationSec
  console.log(`  Frames: ${count}, FPS: ${fps.toFixed(1)}`)
  return fps
}

async function testFPSWithAsyncQueue(cam, durationSec = 5) {
  console.log(`\n=== TEST 3: FPS with async queue (copy+ background PNG) (${durationSec}s) ===`)
  const bpp = cam.isColor ? 3 : 1
  const buf = Buffer.alloc(cam.width * cam.height * bpp)
  const outDir = path.join(__dirname, 'out_test3')
  mkdirSync(outDir, { recursive: true })
  fnStartCapture(cam.cameraId)

  const queue = []
  let draining = false
  let written = 0

  async function drain() {
    if (draining) return
    draining = true
    while (queue.length > 0) {
      const { data, idx } = queue.shift()
      const png = encodeRawToPNG(data, cam.width, cam.height, cam.isColor)
      writeFileSync(path.join(outDir, `f${idx}.png`), png)
      written++
      await new Promise(r => setImmediate(r))
    }
    draining = false
  }

  let count = 0
  const end = Date.now() + durationSec * 1000
  while (Date.now() < end) {
    const ok = await getFrameAsync(cam.cameraId, buf)
    if (!ok) continue
    const copy = Buffer.allocUnsafe(buf.length)
    buf.copy(copy)
    queue.push({ data: copy, idx: count })
    count++
    drain() // non-blocking kick
  }
  fnStopCapture(cam.cameraId)

  // Wait for queue to drain
  while (draining || queue.length > 0) await sleep(100)

  const fps = count / durationSec
  console.log(`  Received frames: ${count}, FPS: ${fps.toFixed(1)}, Written: ${written}`)
  return fps
}

async function testPNGEncodeTime(cam) {
  console.log(`\n=== TEST 4: PNG encode time per frame ===`)
  const bpp = cam.isColor ? 3 : 1
  const buf = Buffer.alloc(cam.width * cam.height * bpp)
  fnStartCapture(cam.cameraId)
  const ok = await getFrameAsync(cam.cameraId, buf)
  fnStopCapture(cam.cameraId)
  if (!ok) { console.log('  Could not get frame'); return }

  const N = 5
  const t0 = Date.now()
  for (let i = 0; i < N; i++) {
    encodeRawToPNG(buf, cam.width, cam.height, cam.isColor)
  }
  const elapsed = Date.now() - t0
  console.log(`  ${N} PNG encodes in ${elapsed}ms → ${(elapsed/N).toFixed(0)}ms per frame`)
  console.log(`  Max sustainable FPS with sync PNG: ${(1000 / (elapsed/N)).toFixed(1)}`)
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  let cam
  try {
    cam = connectCamera()
  } catch (e) {
    console.error('ERROR:', e.message)
    process.exit(1)
  }

  try {
    await testPNGEncodeTime(cam)
    await sleep(1000)
    await testRawFPS(cam, 5)
    await sleep(1000)
    await testFPSWithAsyncQueue(cam, 5)
  } finally {
    fnClose(cam.cameraId)
    console.log('\nCamera closed.')
  }
}

main().catch(console.error)
