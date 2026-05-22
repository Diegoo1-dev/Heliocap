import { ipcMain, shell } from 'electron'
import { join, basename, dirname } from 'path'
import { readdirSync, existsSync, statSync, rmSync, renameSync, readFileSync } from 'fs'
import { deflateSync } from 'zlib'

// ── TIFF 8-Bit reader (zero external deps) ────────────────────

interface ImageFrame {
  width: number
  height: number
  channels: number // 1=mono, 3=color
  data: Buffer     // raw pixels
}

function readTIFF(filePath: string): ImageFrame | null {
  try {
    const buf = readFileSync(filePath);
    if (buf.length < 8) return null;
    const isLE = buf.toString("ascii", 0, 2) === "II";
    const magic = isLE ? buf.readUInt16LE(2) : buf.readUInt16BE(2);
    if (magic !== 42) return null;

    let ifdOffset = isLE ? buf.readUInt32LE(4) : buf.readUInt32BE(4);
    const entriesCount = isLE ? buf.readUInt16LE(ifdOffset) : buf.readUInt16BE(ifdOffset);
    
    let width = 0, height = 0, channels = 1, dataOffset = 0, dataSize = 0;

    for (let i = 0; i < entriesCount; i++) {
        const entryStart = ifdOffset + 2 + i * 12;
        const tag = isLE ? buf.readUInt16LE(entryStart) : buf.readUInt16BE(entryStart);
        const type = isLE ? buf.readUInt16LE(entryStart + 2) : buf.readUInt16BE(entryStart + 2);
        const count = isLE ? buf.readUInt32LE(entryStart + 4) : buf.readUInt32BE(entryStart + 4);
        const val = isLE ? buf.readUInt32LE(entryStart + 8) : buf.readUInt32BE(entryStart + 8);

        if (tag === 256) width = val;
        if (tag === 257) height = val;
        if (tag === 273) dataOffset = val;
        if (tag === 277) channels = val;
        if (tag === 279) dataSize = val;
    }

    if (!width || !height || !dataOffset || !dataSize) return null;
    const data = buf.slice(dataOffset, dataOffset + dataSize);
    return { width, height, channels, data };
  } catch {
    return null;
  }
}

// ── PNG encoder (zero external deps — uses Node built-in zlib) ───────────────

function crc32(buf: Buffer): number {
  let crc = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0)
  }
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const t = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([t, data])
  const crc = Buffer.allocUnsafe(4)
  crc.writeUInt32BE(crc32(crcInput), 0)
  const len = Buffer.allocUnsafe(4)
  len.writeUInt32BE(data.length, 0)
  return Buffer.concat([len, t, data, crc])
}

function encodePNG(frame: ImageFrame): Buffer {
  const { width, height, channels, data } = frame
  const isColor = channels === 3

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

  const ihdr = Buffer.allocUnsafe(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8               // bit depth
  ihdr[9] = isColor ? 2 : 0 // color type: 2=RGB, 0=grayscale
  ihdr[10] = ihdr[11] = ihdr[12] = 0

  const rowBytes = isColor ? width * 3 : width
  const raw = Buffer.allocUnsafe(height * (1 + rowBytes))

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + rowBytes)
    raw[rowStart] = 0 // filter type: None

    if (isColor) {
      // TIFF chunky RGB → PNG interleaved RGB
      const rBase = 0
      const gBase = width * height
      const bBase = width * height * 2
      for (let x = 0; x < width; x++) {
        const pi = rowStart + 1 + x * 3
        const fi = y * width + x
        raw[pi]     = data[rBase + fi]
        raw[pi + 1] = data[gBase + fi]
        raw[pi + 2] = data[bBase + fi]
      }
    } else {
      data.copy(raw, rowStart + 1, y * width, (y + 1) * width)
    }
  }

  const idat = deflateSync(raw, { level: 6 })

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function downsampleFrame(frame: ImageFrame, maxDim: number): ImageFrame {
  const { width, height, channels, data } = frame
  const max = Math.max(width, height)
  if (max <= maxDim) return frame

  const scale = maxDim / max
  const newWidth = Math.floor(width * scale)
  const newHeight = Math.floor(height * scale)

  const newSize = newWidth * newHeight * channels
  const newData = Buffer.alloc(newSize)

  const isColor = channels === 3
  
  if (isColor) {
    const rBase = 0
    const gBase = width * height
    const bBase = width * height * 2

    const newRBase = 0
    const newGBase = newWidth * newHeight
    const newBBase = newWidth * newHeight * 2

    for (let dy = 0; dy < newHeight; dy++) {
      const sy = Math.min(height - 1, Math.floor(dy / scale))
      for (let dx = 0; dx < newWidth; dx++) {
        const sx = Math.min(width - 1, Math.floor(dx / scale))
        const fi = sy * width + sx
        const newFi = dy * newWidth + dx

        newData[newRBase + newFi] = data[rBase + fi]
        newData[newGBase + newFi] = data[gBase + fi]
        newData[newBBase + newFi] = data[bBase + fi]
      }
    }
  } else {
    for (let dy = 0; dy < newHeight; dy++) {
      const sy = Math.min(height - 1, Math.floor(dy / scale))
      for (let dx = 0; dx < newWidth; dx++) {
        const sx = Math.min(width - 1, Math.floor(dx / scale))
        newData[dy * newWidth + dx] = data[sy * width + sx]
      }
    }
  }

  return {
    width: newWidth,
    height: newHeight,
    channels,
    data: newData
  }
}

// Helper to get total size of folder recursively
function getFolderSize(dirPath: string): number {
  let totalSize = 0
  if (!existsSync(dirPath)) return 0
  try {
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
  } catch (e) {
    console.error('Error getting size for', dirPath, e)
  }
  return totalSize
}

export function registerFilesHandlers() {
  // List all sessions (subfolders) inside the base output directory
  ipcMain.handle('files:listSessions', async (_e, baseDir: string) => {
    if (!existsSync(baseDir)) {
      return []
    }

    try {
      const entries = readdirSync(baseDir)
      const sessions: any[] = []

      for (const entry of entries) {
        const sessionPath = join(baseDir, entry)
        const stats = statSync(sessionPath)

        if (stats.isDirectory()) {
          // It's a capture session directory!
          const rawDir = join(sessionPath, 'raw')
          const imageDir = join(sessionPath, 'image')
          const videoDir = join(sessionPath, 'video')

          let hasRaw = false
          let rawSize = 0
          if (existsSync(join(rawDir, 'frames.raw'))) {
            hasRaw = true
            rawSize = statSync(join(rawDir, 'frames.raw')).size
          }

          let imagesCount = 0
          let tiffFiles: string[] = []
          if (existsSync(imageDir)) {
            tiffFiles = readdirSync(imageDir).filter(f => f.toLowerCase().endsWith('.tiff') || f.toLowerCase().endsWith('.tif'))
            imagesCount = tiffFiles.length
          }

          let mp4Path: string | null = null
          let serPath: string | null = null
          let mp4Size = 0
          let serSize = 0
          if (existsSync(videoDir)) {
            const videoFiles = readdirSync(videoDir)
            const mp4File = videoFiles.find(f => f.toLowerCase().endsWith('.mp4'))
            const serFile = videoFiles.find(f => f.toLowerCase().endsWith('.ser'))
            if (mp4File) {
              mp4Path = join(videoDir, mp4File)
              mp4Size = statSync(mp4Path).size
            }
            if (serFile) {
              serPath = join(videoDir, serFile)
              serSize = statSync(serPath).size
            }
          }

          // Let's also check if there are already stacked results in the main session or image folder
          let stackedTiffPath: string | null = null
          let stackedPngPath: string | null = null
          
          // Search in imageDir or parent session directory for files starting with "stacked"
          const searchDirs = [sessionPath, imageDir]
          for (const sDir of searchDirs) {
            if (existsSync(sDir)) {
              const files = readdirSync(sDir)
              const tiffFile = files.find(f => f.toLowerCase().startsWith('stacked') && f.toLowerCase().endsWith('.tiff'))
              const pngFile = files.find(f => f.toLowerCase().startsWith('stacked') && f.toLowerCase().endsWith('.png'))
              if (tiffFile) stackedTiffPath = join(sDir, tiffFile)
              if (pngFile) stackedPngPath = join(sDir, pngFile)
            }
          }

          const folderSize = getFolderSize(sessionPath)

          sessions.push({
            path: sessionPath,
            name: entry,
            createdTime: stats.birthtimeMs || stats.mtimeMs,
            size: folderSize,
            hasRaw,
            rawSize,
            imagesCount,
            imagesDir: existsSync(imageDir) ? imageDir : null,
            mp4Path,
            mp4Size,
            serPath,
            serSize,
            stackedTiffPath,
            stackedPngPath
          })
        }
      }

      // Sort by creation time (newest first)
      sessions.sort((a, b) => b.createdTime - a.createdTime)
      return sessions
    } catch (err) {
      console.error('[Files Backend] Error listing sessions:', err)
      return []
    }
  })

  // Delete an entire session directory
  ipcMain.handle('files:deleteSession', async (_e, sessionDir: string) => {
    try {
      if (existsSync(sessionDir)) {
        rmSync(sessionDir, { recursive: true, force: true })
        return { ok: true }
      }
      return { ok: false, error: 'Directory does not exist' }
    } catch (err: any) {
      console.error('[Files Backend] Error deleting session:', err)
      return { ok: false, error: err.message }
    }
  })

  // Rename a session directory
  ipcMain.handle('files:renameSession', async (_e, sessionDir: string, newName: string) => {
    try {
      if (!existsSync(sessionDir)) {
        return { ok: false, error: 'Directory does not exist' }
      }

      // Sanitize new name to prevent path traversal
      const sanitizedName = basename(newName).replace(/[\\/:*?"<>|]/g, '_')
      const parentDir = dirname(sessionDir)
      const targetPath = join(parentDir, sanitizedName)

      if (existsSync(targetPath)) {
        return { ok: false, error: 'A directory with that name already exists' }
      }

      renameSync(sessionDir, targetPath)
      return { ok: true, newPath: targetPath, newName: sanitizedName }
    } catch (err: any) {
      console.error('[Files Backend] Error renaming session:', err)
      return { ok: false, error: err.message }
    }
  })

  // Open directory in native File Explorer
  ipcMain.handle('files:openInExplorer', async (_e, dirPath: string) => {
    try {
      if (existsSync(dirPath)) {
        await shell.openPath(dirPath)
        return { ok: true }
      }
      return { ok: false, error: 'Directory does not exist' }
    } catch (err: any) {
      console.error('[Files Backend] Error opening explorer:', err)
      return { ok: false, error: err.message }
    }
  })

  // Open a file with the system default application
  ipcMain.handle('files:openFile', async (_e, filePath: string) => {
    try {
      if (existsSync(filePath)) {
        await shell.openPath(filePath)
        return { ok: true }
      }
      return { ok: false, error: 'File does not exist' }
    } catch (err: any) {
      console.error('[Files Backend] Error opening file:', err)
      return { ok: false, error: err.message }
    }
  })

  // Decode a TIFF file, downsample it to a fast/lightweight thumbnail, and return base64-encoded PNG
  ipcMain.handle('files:readTiffPreview', async (_e, filePath: string) => {
    try {
      if (!existsSync(filePath)) return null
      const frame = readTIFF(filePath)
      if (!frame) return null
      const thumbnailFrame = downsampleFrame(frame, 240)
      const pngBuf = encodePNG(thumbnailFrame)
      return `data:image/png;base64,${pngBuf.toString('base64')}`
    } catch (err) {
      console.error('[Files Backend] Error reading TIFF preview:', err)
      return null
    }
  })

  // Decode a TIFF file and return the full resolution base64-encoded PNG
  ipcMain.handle('files:readTiffFull', async (_e, filePath: string) => {
    try {
      if (!existsSync(filePath)) return null
      const frame = readTIFF(filePath)
      if (!frame) return null
      const pngBuf = encodePNG(frame)
      return `data:image/png;base64,${pngBuf.toString('base64')}`
    } catch (err) {
      console.error('[Files Backend] Error reading TIFF full resolution:', err)
      return null
    }
  })

  // List all TIFF images in the session's image directory
  ipcMain.handle('files:listImages', async (_e, imagesDir: string) => {
    try {
      if (!existsSync(imagesDir)) return []
      const files = readdirSync(imagesDir)
        .filter(f => f.toLowerCase().endsWith('.tiff') || f.toLowerCase().endsWith('.tif'))
        .map(f => ({
          name: f,
          path: join(imagesDir, f),
          size: statSync(join(imagesDir, f)).size
        }))
      return files
    } catch (err) {
      console.error('[Files Backend] Error listing images:', err)
      return []
    }
  })

  // Delete raw frames file of a session
  ipcMain.handle('files:deleteRaw', async (_e, sessionDir: string) => {
    try {
      const rawFile = join(sessionDir, 'raw', 'frames.raw')
      if (existsSync(rawFile)) {
        rmSync(rawFile, { force: true })
      }
      const rawDir = join(sessionDir, 'raw')
      if (existsSync(rawDir) && readdirSync(rawDir).length === 0) {
        rmSync(rawDir, { recursive: true, force: true })
      }
      return { ok: true }
    } catch (err: any) {
      console.error('[Files Backend] Error deleting RAW files:', err)
      return { ok: false, error: err.message }
    }
  })

  // Delete SER video file of a session
  ipcMain.handle('files:deleteSer', async (_e, serPath: string) => {
    try {
      if (existsSync(serPath)) {
        rmSync(serPath, { force: true })
      }
      const videoDir = dirname(serPath)
      if (existsSync(videoDir) && readdirSync(videoDir).length === 0) {
        rmSync(videoDir, { recursive: true, force: true })
      }
      return { ok: true }
    } catch (err: any) {
      console.error('[Files Backend] Error deleting SER file:', err)
      return { ok: false, error: err.message }
    }
  })

  // Delete TIFF images directory of a session
  ipcMain.handle('files:deleteTiffs', async (_e, imagesDir: string) => {
    try {
      if (existsSync(imagesDir)) {
        rmSync(imagesDir, { recursive: true, force: true })
      }
      return { ok: true }
    } catch (err: any) {
      console.error('[Files Backend] Error deleting TIFF directory:', err)
      return { ok: false, error: err.message }
    }
  })

  // Delete MP4 video file of a session
  ipcMain.handle('files:deleteMp4', async (_e, mp4Path: string) => {
    try {
      if (existsSync(mp4Path)) {
        rmSync(mp4Path, { force: true })
      }
      const videoDir = dirname(mp4Path)
      if (existsSync(videoDir) && readdirSync(videoDir).length === 0) {
        rmSync(videoDir, { recursive: true, force: true })
      }
      return { ok: true }
    } catch (err: any) {
      console.error('[Files Backend] Error deleting MP4 file:', err)
      return { ok: false, error: err.message }
    }
  })
}
