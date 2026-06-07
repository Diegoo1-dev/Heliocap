import { ipcMain } from 'electron'

export function registerPlayerOneCameraHandlers(): void {
  ipcMain.handle('playerone:available', () => {
    return { ok: true }
  })

  ipcMain.handle('playerone:list', () => {
    return {
      ok: true,
      cameras: [
        { CameraID: 1, Name: 'Apollo-M MAX' }
      ]
    }
  })

  ipcMain.handle('playerone:connect', (_e, cameraId: number) => {
    return {
      ok: true,
      width: 1936,
      height: 1216,
      maxWidth: 1936,
      maxHeight: 1216,
      isColor: false,
      controls: []
    }
  })

  ipcMain.handle('playerone:disconnect', () => {
    return { ok: true }
  })

  ipcMain.handle('playerone:setParam', () => {
    return { ok: true }
  })

  ipcMain.handle('playerone:getParam', () => {
    return { ok: true, value: 0 }
  })

  ipcMain.handle('playerone:startPreview', () => {
    return { ok: true }
  })

  ipcMain.handle('playerone:stopPreview', () => {
    return { ok: true }
  })

  ipcMain.handle('playerone:setROI', () => {
    return { ok: true }
  })
}
