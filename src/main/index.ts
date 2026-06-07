import { app, BrowserWindow, ipcMain, session, dialog, protocol, net } from 'electron'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { pathToFileURL } from 'url'
import { registerCameraHandlers } from './ipc/camera'
import { registerMountHandlers } from './ipc/mount'
import { registerCaptureHandlers } from './ipc/capture'
import { registerSvbCameraHandlers } from './ipc/svb-camera'
import { registerZwoCameraHandlers } from './ipc/zwo-camera'
import { registerPlayerOneCameraHandlers } from './ipc/playerone-camera'
import { registerFilesHandlers } from './ipc/files'
import { ensureStarted, stopBridge } from './ascom-ps'

// Register the custom scheme 'media' as privileged before the app is ready.
// This is critical for Chromium to correctly support range requests, buffering,
// and video frame streaming/decoding over our custom protocol.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
      bypassCSP: true
    }
  }
])

// --- Persistencia del tema (claro/oscuro) entre sesiones ---
// Se guarda en userData/theme.json. El proceso principal lo necesita para
// fijar el backgroundColor de la BrowserWindow ANTES de que el renderer cargue,
// evitando el "flash" de tema incorrecto.
type Theme = 'light' | 'dark'
const THEME_BG: Record<Theme, string> = { light: '#fafafa', dark: '#0D0D0F' }

function getThemeFile(): string {
  return join(app.getPath('userData'), 'theme.json')
}

function readPersistedTheme(): Theme {
  try {
    const file = getThemeFile()
    if (existsSync(file)) {
      const data = JSON.parse(readFileSync(file, 'utf-8'))
      if (data?.theme === 'dark' || data?.theme === 'light') return data.theme
    }
  } catch {
    /* ignore */
  }
  return 'light'
}

function writePersistedTheme(theme: Theme): void {
  try {
    const dir = app.getPath('userData')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(getThemeFile(), JSON.stringify({ theme }), 'utf-8')
  } catch {
    /* ignore */
  }
}

function createWindow() {
  const theme = readPersistedTheme()
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: THEME_BG[theme],
    titleBarStyle: 'hidden',
    frame: false,
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  })

  // Mostrar la ventana sólo cuando el renderer haya pintado de verdad el
  // primer frame del splash (señal IPC `app:ready`), no en `ready-to-show`
  // (que es optimista y puede dispararse antes del primer paint real,
  // produciendo un flash blanco). Si el renderer no envía la señal en 1,5 s
  // (caso degenerado: error JS, etc.) caemos a `ready-to-show` como fallback.
  let shown = false
  const showOnce = () => {
    if (shown) return
    shown = true
    win.show()
  }
  ipcMain.once('app:ready', showOnce)
  win.once('ready-to-show', () => {
    setTimeout(showOnce, 1500)
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // Register media custom protocol for streaming local captures
  protocol.handle('media', (request) => {
    try {
      const url = new URL(request.url)
      const filePath = url.searchParams.get('path')
      if (!filePath) {
        return new Response('Missing path parameter', { status: 400 })
      }

      const { existsSync } = require('fs')
      if (!existsSync(filePath)) {
        return new Response('File not found', { status: 404 })
      }

      const fileUrl = pathToFileURL(filePath).toString()
      return net.fetch(fileUrl, {
        headers: request.headers,
        method: request.method
      })
    } catch (err) {
      console.error('[Protocol] media:// error:', err)
      return new Response('Failed to load media resource', { status: 500 })
    }
  })

  // Grant camera/microphone permissions automatically (desktop app, no browser prompt)
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(true)
  })
  session.defaultSession.setPermissionCheckHandler(() => true)

  ensureStarted()           // start PS bridge early so it's ready when UI loads
  registerCameraHandlers()
  registerMountHandlers()
  registerCaptureHandlers()
  registerSvbCameraHandlers()
  registerZwoCameraHandlers()
  registerPlayerOneCameraHandlers()
  registerFilesHandlers()
  createWindow()
})

ipcMain.on('window:close', () => BrowserWindow.getFocusedWindow()?.close())
ipcMain.on('window:minimize', () => BrowserWindow.getFocusedWindow()?.minimize())
ipcMain.on('window:setTheme', (_e, theme: Theme) => {
  if (theme !== 'dark' && theme !== 'light') return
  writePersistedTheme(theme)
  // Actualiza el backgroundColor de las ventanas abiertas para que los redraws
  // (resize, restore...) usen el color del tema actual.
  for (const w of BrowserWindow.getAllWindows()) {
    try { w.setBackgroundColor(THEME_BG[theme]) } catch { /* ignore */ }
  }
})
ipcMain.on('window:maximize', () => {
  const win = BrowserWindow.getFocusedWindow()
  win?.isMaximized() ? win.unmaximize() : win?.maximize()
})

ipcMain.handle('app:selectFolder', async () => {
  const win = BrowserWindow.getFocusedWindow()
  if (!win) return null
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory']
  })
  if (canceled || filePaths.length === 0) return null
  return filePaths[0]
})

ipcMain.handle('app:getFreeSpace', async (_e, path: string) => {
  const fs = await import('fs')
  try {
    // fs.statfsSync was added in Node 18.15.0
    if (typeof fs.statfsSync === 'function') {
      const stats = fs.statfsSync(path)
      return Number(stats.bavail) * Number(stats.bsize)
    }
    return 0
  } catch (err) {
    console.error('[Main] getFreeSpace error:', err)
    return 0
  }
})

app.on('window-all-closed', () => {
  stopBridge()
  app.quit()
})
