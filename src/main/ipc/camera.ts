import { ipcMain, BrowserWindow } from 'electron'
import { call } from '../ascom-ps'

let previewRunning = false
let previewTimer: NodeJS.Timeout | null = null
let currentExposure = 0.001  // seconds
let currentGain = 150

function stopPreview() {
  previewRunning = false
  if (previewTimer) { clearTimeout(previewTimer); previewTimer = null }
}

function startPreview() {
  if (previewRunning) return
  previewRunning = true

  const loop = async () => {
    if (!previewRunning) return
    try {
      const res = await call('camera:expose', { duration: currentExposure })
      if (res.ok) {
        const win = BrowserWindow.getAllWindows()[0]
        if (win && !win.isDestroyed()) {
          win.webContents.send('camera:frame', {
            width:  res.width,
            height: res.height,
            data:   res.data,
          })
        }
      }
    } catch (e) {
      console.error('Preview loop error:', e)
    }
    if (previewRunning) {
      // Schedule next frame. Min 50ms between frames.
      previewTimer = setTimeout(loop, Math.max(50, currentExposure * 1000 + 30))
    }
  }
  loop()
}

export function registerCameraHandlers() {
  ipcMain.handle('ascom:diagnostics', async () => {
    try { return await call('diagnostics') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('camera:choose', async () => {
    try { return await call('camera:choose') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('camera:list', async () => {
    try {
      const res = await call('camera:list')
      return res.devices ?? []
    } catch (e: any) {
      console.error('camera:list error', e.message)
      return []
    }
  })

  ipcMain.handle('camera:connect', async (_e, driverId: string) => {
    try {
      stopPreview()
      return await call('camera:connect', { driverId })
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  ipcMain.handle('camera:disconnect', async () => {
    stopPreview()
    try { return await call('camera:disconnect') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('camera:setParam', async (_e, key: string, value: number) => {
    try {
      if (key === 'gain') {
        currentGain = Math.round(value)
        return await call('camera:setGain', { gain: currentGain })
      }
      if (key === 'exposure') {
        currentExposure = Math.max(0.0001, value / 1_000_000) // µs → seconds
      }
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  ipcMain.handle('camera:startPreview', async (_e, params: { exposure: number; gain: number }) => {
    stopPreview()
    currentExposure = Math.max(0.0001, params.exposure / 1_000_000)
    currentGain     = Math.round(params.gain)
    try {
      await call('camera:setGain', { gain: currentGain })
    } catch { /* gain may not be settable */ }
    startPreview()
    return { ok: true }
  })

  ipcMain.handle('camera:stopPreview', async () => {
    stopPreview()
    return { ok: true }
  })

  ipcMain.handle('camera:status', async () => {
    try { return await call('camera:status') }
    catch { return { connected: false } }
  })
}
