import { ipcMain, BrowserWindow } from 'electron'
import { join } from 'path'
import { mkdirSync, createWriteStream, WriteStream, writeFileSync, readdirSync, existsSync, statSync } from 'fs'
import { spawn } from 'child_process'

let capturing = false
let stopRequested = false
let framesCaptured = 0
let targetFrames = 0
let sessionDir = ''
let imageDir = ''   // TIFF files here
let videoDir = ''
let rawFilePath = ''
let sessionTimestamp = ''
let camWidth = 0
let camHeight = 0
let camIsColor = false
let doGenerateMp4 = true
let doGenerateSer = true

let rawStream: WriteStream | null = null
let frameSink: ((rawData: Buffer) => void) | null = null

export function getCaptureFrameSink() {
  return frameSink
}

function getWin(): BrowserWindow | null {
  return BrowserWindow.getAllWindows()[0] ?? null
}

// ── Get bundled ffmpeg path ─────────────────────────────────────────────────

function getFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffmpegStatic = require('ffmpeg-static')
    if (ffmpegStatic && existsSync(ffmpegStatic)) return ffmpegStatic
  } catch { /* fallback */ }
  return 'ffmpeg'
}

// ── TIFF encoder (zero external deps) ──────────────────────────────────────
// Simple uncompressed 8-bit grayscale or RGB TIFF

function writeTIFF(filePath: string, data: Buffer, width: number, height: number, isColor: boolean): void {
  const samplesPerPixel = isColor ? 3 : 1;
  const photometric = isColor ? 2 : 1; // 2=RGB, 1=BlackIsZero
  const imageSize = width * height * samplesPerPixel;
  
  // Header: 8 bytes
  // IFD: 2 (count) + 12 * entries + 4 (next)
  // Entries: Width, Height, BitsPerSample, Compression, Photometric, StripOffsets, SamplesPerPixel, RowsPerStrip, StripByteCounts
  const entriesCount = isColor ? 10 : 9; // BitsPerSample needs 2 values for RGB, or we use a trick
  // To keep it simple, we'll use 8 bits for all samples. 
  // If samplesPerPixel > 1, BitsPerSample value is an offset to an array of shorts.
  
  const header = Buffer.alloc(8);
  header.write("II", 0); // Little Endian
  header.writeUInt16LE(42, 2);
  header.writeUInt32LE(8, 4); // IFD immediately after header

  const ifdOffset = 8;
  const entriesOffset = ifdOffset + 2;
  const valOffset = entriesOffset + entriesCount * 12 + 4;
  
  // For RGB, we need 3 shorts (8,8,8) for BitsPerSample
  const extraDataOffset = valOffset;
  const extraDataSize = isColor ? 6 : 0;
  const imageDataOffset = extraDataOffset + extraDataSize;

  const buf = Buffer.alloc(imageDataOffset + imageSize);
  header.copy(buf, 0);
  
  let currentEntry = entriesOffset;
  const writeEntry = (tag: number, type: number, count: number, val: number) => {
    buf.writeUInt16LE(tag, currentEntry);
    buf.writeUInt16LE(type, currentEntry + 2);
    buf.writeUInt32LE(count, currentEntry + 4);
    buf.writeUInt32LE(val, currentEntry + 8);
    currentEntry += 12;
  };

  buf.writeUInt16LE(entriesCount, ifdOffset);
  writeEntry(256, 3, 1, width);  // ImageWidth
  writeEntry(257, 3, 1, height); // ImageLength (Height)
  
  if (isColor) {
    writeEntry(258, 3, 3, extraDataOffset); // BitsPerSample (offset to 3 shorts)
    buf.writeUInt16LE(8, extraDataOffset);
    buf.writeUInt16LE(8, extraDataOffset + 2);
    buf.writeUInt16LE(8, extraDataOffset + 4);
  } else {
    writeEntry(258, 3, 1, 8); // BitsPerSample
  }
  
  writeEntry(259, 3, 1, 1);           // Compression (1 = none)
  writeEntry(262, 3, 1, photometric); // PhotometricInterpretation
  writeEntry(273, 4, 1, imageDataOffset); // StripOffsets
  writeEntry(277, 3, 1, samplesPerPixel); // SamplesPerPixel
  writeEntry(278, 3, 1, height);      // RowsPerStrip
  writeEntry(279, 4, 1, imageSize);   // StripByteCounts
  if (isColor) {
    writeEntry(284, 3, 1, 1); // PlanarConfiguration (1 = chunky)
  }

  buf.writeUInt32LE(0, currentEntry); // Next IFD

  // Copy Image Data (TIFF chunky is same as our raw RGB24 if isColor, or Gray)
  data.copy(buf, imageDataOffset);

  writeFileSync(filePath, buf);
}

// ── Convert raw capture file → individual TIFF frames ──────────────────────

async function convertRawToTIFF(rawPath: string, imgDir: string, width: number, height: number, isColor: boolean, totalFrames: number) {
  const fs = await import('fs')
  const frameBytes = width * height * (isColor ? 3 : 1)
  const fd = fs.openSync(rawPath, 'r')
  const buf = Buffer.allocUnsafe(frameBytes)
  const win = getWin()

  for (let i = 0; i < totalFrames; i++) {
    fs.readSync(fd, buf, 0, frameBytes, i * frameBytes)
    const tiffPath = join(imgDir, `frame_${String(i).padStart(6, '0')}.tiff`)
    writeTIFF(tiffPath, buf, width, height, isColor)

    if (i % 10 === 0 && win) {
      win.webContents.send('capture:progress', {
        frames: i + 1, total: totalFrames,
        progress: (i + 1) / totalFrames,
        phase: 'converting',
      })
    }

    // Yield between frames to keep UI responsive
    await new Promise(r => setImmediate(r))
  }

  fs.closeSync(fd)
}

// ── Encode MP4 directly from raw file (no intermediate images needed!) ──────
// ffmpeg supports rawvideo input — feeds our .raw file directly.

function encodeMP4FromRaw(
  rawPath: string,
  mp4Path: string,
  width: number,
  height: number,
  isColor: boolean,
  totalFrames: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const pixFmt = isColor ? 'rgb24' : 'gray'
    const ffmpegPath = getFfmpegPath()
    console.log(`[Capture] ffmpeg path: ${ffmpegPath}`)
    console.log(`[Capture] Encoding: ${rawPath} → ${mp4Path}`)

    const args = [
      '-y',
      '-f',         'rawvideo',
      '-pixel_format', pixFmt,
      '-video_size', `${width}x${height}`,
      '-framerate',  '25',
      '-i',          rawPath,
      '-c:v',        'libx264',
      '-pix_fmt',    'yuv420p',
      '-crf',        '18',
      '-preset',     'fast',
      '-progress',   'pipe:1',
      mp4Path,
    ]

    console.log(`[Capture] ffmpeg args: ${args.join(' ')}`)
    const proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })

    const win = getWin()
    let stderrBuf = ''

    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      const m = text.match(/frame=\s*(\d+)/)
      if (m && win) {
        const f = parseInt(m[1], 10)
        win.webContents.send('capture:progress', {
          frames: f, total: totalFrames,
          progress: Math.min(f / totalFrames, 1),
          phase: 'encoding',
        })
      }
    })

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString()
    })

    proc.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        console.error(`[Capture] ffmpeg failed (code ${code}):\n${stderrBuf}`)
        reject(new Error(`ffmpeg exited with code ${code}`))
      }
    })

    proc.on('error', (err) => {
      console.error('[Capture] ffmpeg spawn error:', err.message)
      reject(err)
    })
  })
}

// ── Encode SER directly from raw file ──────────────────────────────────────

function encodeSERFromRaw(rawPath: string, serPath: string, width: number, height: number, totalFrames: number) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fs = require('fs')
  const header = Buffer.alloc(178)
  header.write('LUCAM-RECORDER', 0, 14, 'ascii')
  header.writeInt32LE(0, 14) // LuID
  header.writeInt32LE(0, 18) // ColorID (mono = 0)
  header.writeInt32LE(0, 22) // LittleEndian
  header.writeInt32LE(width, 26)
  header.writeInt32LE(height, 30)
  header.writeInt32LE(8, 34) // PixelDepthPerPlane
  header.writeInt32LE(totalFrames, 38)
  
  const fdOut = fs.openSync(serPath, 'w')
  fs.writeSync(fdOut, header)
  
  const chunkSize = 1024 * 1024 // 1MB
  const buf = Buffer.allocUnsafe(chunkSize)
  const fdIn = fs.openSync(rawPath, 'r')
  let bytesRead = 0
  while ((bytesRead = fs.readSync(fdIn, buf, 0, chunkSize, null)) > 0) {
    fs.writeSync(fdOut, buf, 0, bytesRead)
  }
  fs.closeSync(fdIn)
  fs.closeSync(fdOut)
}

// ── Finish: convert + encode ─────────────────────────────────────────────────

async function finishCapture() {
  frameSink = null

  // Close the raw stream and wait for flush
  await new Promise<void>(resolve => {
    if (rawStream) {
      rawStream.end(resolve)
      rawStream = null
    } else {
      resolve()
    }
  })

  const actualFrames = framesCaptured
  const win = getWin()

  if (actualFrames === 0) {
    if (win) win.webContents.send('capture:done', { frames: 0, imageDir, videoFile: null })
    capturing = false
    return
  }

  console.log(`[Capture] Finishing: ${actualFrames} frames, raw file: ${rawFilePath}`)
  console.log(`[Capture] raw file exists: ${existsSync(rawFilePath)}`)

  // Phase 1: raw → TIFF
  mkdirSync(imageDir, { recursive: true })
  if (win) win.webContents.send('capture:progress', { frames: 0, total: actualFrames, progress: 0, phase: 'converting' })

  try {
    await convertRawToTIFF(rawFilePath, imageDir, camWidth, camHeight, camIsColor, actualFrames)
    console.log(`[Capture] TIFF conversion done: ${imageDir}`)
  } catch (e: any) {
    console.error('[Capture] TIFF conversion error:', e.message)
  }

  // Phase 2: raw → MP4 (direct, no PNG intermediate!)
  const mp4Path = join(videoDir, `sol_${sessionTimestamp}.mp4`)
  if (doGenerateMp4) {
    if (win) win.webContents.send('capture:progress', { frames: 0, total: actualFrames, progress: 0, phase: 'encoding' })

    try {
      await encodeMP4FromRaw(rawFilePath, mp4Path, camWidth, camHeight, camIsColor, actualFrames)
      console.log(`[Capture] MP4 done: ${mp4Path}`)
    } catch (e: any) {
      console.error('[Capture] MP4 encoding failed:', e.message)
    }
  }

  // Phase 3: raw → SER
  const serPath = join(videoDir, `sol_${sessionTimestamp}.ser`)
  if (doGenerateSer) {
    try {
      encodeSERFromRaw(rawFilePath, serPath, camWidth, camHeight, actualFrames)
      console.log(`[Capture] SER done: ${serPath}`)
    } catch (e: any) {
      console.error('[Capture] SER encoding failed:', e.message)
    }
  }

  function getFolderSize(dirPath: string): number {
    let totalSize = 0
    if (!existsSync(dirPath)) return 0
    const files = readdirSync(dirPath)
    for (const file of files) {
      const filePath = join(dirPath, file)
      const stats = statSync(filePath)
      if (stats.isDirectory()) {
        totalSize += getFolderSize(filePath)
      } else {
        totalSize += stats.size
      }
    }
    return totalSize
  }

  if (win) {
    const totalBytes = getFolderSize(sessionDir)
    
    win.webContents.send('capture:done', {
      frames: actualFrames,
      imageDir,
      videoFile: (doGenerateMp4 && existsSync(mp4Path)) ? mp4Path : null,
      bytesWritten: totalBytes
    })
  }

  capturing = false
  stopRequested = false
}

// ── IPC handlers ─────────────────────────────────────────────────────────────

export function registerCaptureHandlers() {
  ipcMain.handle('capture:start', async (_e, opts: {
    frames: number
    outputDir: string
    width?: number
    height?: number
    isColor?: boolean
    generateMp4?: boolean
    generateSer?: boolean
  }) => {
    if (capturing) return { ok: false, error: 'Already capturing' }

    targetFrames  = opts.frames  ?? 1000
    camWidth      = (opts.width   ?? 0) & ~1
    camHeight     = (opts.height  ?? 0) & ~1
    doGenerateMp4 = opts.generateMp4 ?? true
    doGenerateSer = opts.generateSer ?? true
    
    // Explicitly down-convert all captures to Luminance (1 channel)
    // to save massive amounts of disk write bandwidth and resources per user request.
    const cameraWasColor = opts.isColor ?? true
    camIsColor = false // Trick all subsequent encoders (Python/FFmpeg) to treat raw file as 'gray'.

    if (!camWidth || !camHeight) {
      return { ok: false, error: 'Camera dimensions not provided (width/height required)' }
    }

    capturing      = true
    stopRequested  = false
    framesCaptured = 0

    const getNaturalName = () => {
      const d = new Date()
      const months = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ]
      const day = d.getDate()
      const month = months[d.getMonth()]
      const year = d.getFullYear()
      const pad = (n: number) => String(n).padStart(2, '0')
      const hour = pad(d.getHours())
      const min = pad(d.getMinutes())
      const sec = pad(d.getSeconds())
      return `Captura_${day}_de_${month}_${year}_a_las_${hour}-${min}-${sec}`
    }
    sessionTimestamp = getNaturalName()

    sessionDir = join(opts.outputDir, sessionTimestamp)
    const rawDir = join(sessionDir, 'raw')
    imageDir     = join(sessionDir, 'image')
    videoDir     = join(sessionDir, 'video')
    rawFilePath  = join(rawDir, 'frames.raw')

    mkdirSync(rawDir,  { recursive: true })
    mkdirSync(videoDir, { recursive: true })
    // imageDir will be created in finishCapture

    rawStream = createWriteStream(rawFilePath)

    // Sink: copies raw bytes only. Fast enough to not affect FPS.
    frameSink = (rawData: Buffer) => {
      if (!capturing || stopRequested || framesCaptured >= targetFrames) return

      let copy: Buffer
      if (cameraWasColor) {
        // High-performance CPU extraction of Luminance: (R + 2G + B) / 4
        // Eliminates 66% of the payload data
        const numPixels = camWidth * camHeight
        copy = Buffer.allocUnsafe(numPixels)
        for (let i = 0, j = 0; i < numPixels; i++, j += 3) {
          copy[i] = (rawData[j] + (rawData[j+1] << 1) + rawData[j+2]) >> 2
        }
      } else {
        copy = Buffer.allocUnsafe(rawData.length)
        rawData.copy(copy)
      }

      rawStream!.write(copy)
      framesCaptured++

      if (framesCaptured % 25 === 0 || framesCaptured >= targetFrames) {
        const win = getWin()
        if (win) {
          win.webContents.send('capture:progress', {
            frames: framesCaptured, total: targetFrames,
            progress: Math.min(framesCaptured / targetFrames, 1),
            phase: 'capturing',
          })
        }
      }

      if (framesCaptured >= targetFrames) {
        frameSink = null
        finishCapture()
      }
    }

    return { ok: true, sessionDir }
  })

  ipcMain.handle('capture:stop', async () => {
    stopRequested = true
    frameSink = null
    finishCapture()
    return { ok: true, frames: framesCaptured }
  })
}
