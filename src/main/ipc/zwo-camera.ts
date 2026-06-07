import { ipcMain } from 'electron'

export function registerZwoCameraHandlers(): void {
  ipcMain.handle('zwo:available', () => {
    return { ok: true }
  })

  ipcMain.handle('zwo:list', () => {
    return {
      ok: true,
      cameras: [
        { CameraID: 1, Name: 'ZWO ASI120MM Mini' },
        { CameraID: 2, Name: 'ZWO ASI533MC Pro' }
      ]
    }
  })

  ipcMain.handle('zwo:connect', (_e, cameraId: number) => {
    return {
      ok: true,
      width: 1280,
      height: 960,
      maxWidth: 1280,
      maxHeight: 960,
      isColor: false,
      controls: []
    }
  })

  ipcMain.handle('zwo:disconnect', () => {
    return { ok: true }
  })

  ipcMain.handle('zwo:setParam', () => {
    return { ok: true }
  })

  ipcMain.handle('zwo:getParam', () => {
    return { ok: true, value: 0 }
  })

  ipcMain.handle('zwo:startPreview', () => {
    return { ok: true }
  })

  ipcMain.handle('zwo:stopPreview', () => {
    return { ok: true }
  })

  ipcMain.handle('zwo:setROI', () => {
    return { ok: true }
  })
}
