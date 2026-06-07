import { contextBridge, ipcRenderer } from 'electron'

// Custom APIs for renderer
const api = {
  window: {
    close: () => ipcRenderer.send('window:close'),
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    setTheme: (theme: string) => ipcRenderer.send('window:setTheme', theme),
  },
  app: {
    selectFolder: () => ipcRenderer.invoke('app:selectFolder'),
    getFreeSpace: (path: string) => ipcRenderer.invoke('app:getFreeSpace', path),
    ready: () => ipcRenderer.send('app:ready'),
  },
  camera: {
    diagnostics: () => ipcRenderer.invoke('ascom:diagnostics'),
    list: () => ipcRenderer.invoke('camera:list'),
    choose: () => ipcRenderer.invoke('camera:choose'),
    connect: (id: string) => ipcRenderer.invoke('camera:connect', id),
    disconnect: () => ipcRenderer.invoke('camera:disconnect'),
    status: () => ipcRenderer.invoke('camera:status'),
    setParam: (k: string, v: number) => ipcRenderer.invoke('camera:setParam', k, v),
    startPreview: (opts: any) => ipcRenderer.invoke('camera:startPreview', opts),
    stopPreview: () => ipcRenderer.invoke('camera:stopPreview'),
    onFrame: (cb: (data: any) => void) => {
      ipcRenderer.on('camera:frame', (_e, data) => cb(data))
    },
    removeFrameListener: () => {
      ipcRenderer.removeAllListeners('camera:frame')
    },
  },
  mount: {
    list: () => ipcRenderer.invoke('mount:list'),
    choose: () => ipcRenderer.invoke('mount:choose'),
    connect: (id: string) => ipcRenderer.invoke('mount:connect', id),
    disconnect: () => ipcRenderer.invoke('mount:disconnect'),
    gotoSun: () => ipcRenderer.invoke('mount:gotoSun'),
    home: () => ipcRenderer.invoke('mount:home'),
    abort: () => ipcRenderer.invoke('mount:abort'),
    setTracking: (mode: string) => ipcRenderer.invoke('mount:setTracking', mode),
    coords: () => ipcRenderer.invoke('mount:coords'),
    status: () => ipcRenderer.invoke('mount:status'),
    move: (axis: number, rate: number) => ipcRenderer.invoke('mount:move', axis, rate),
    pulseGuide: (direction: number, duration: number) => ipcRenderer.invoke('mount:pulseGuide', direction, duration),
    setLocation: (lat: number, lon: number) => ipcRenderer.invoke('mount:setLocation', lat, lon),
  },
  capture: {
    start: (opts: { frames: number; outputDir: string; duration?: number; generateMp4?: boolean; generateSer?: boolean }) =>
      ipcRenderer.invoke('capture:start', opts),
    stop: () => ipcRenderer.invoke('capture:stop'),
    onProgress: (cb: (data: any) => void) => {
      ipcRenderer.on('capture:progress', (_e, data) => cb(data))
    },
    onDone: (cb: (data: any) => void) => {
      ipcRenderer.on('capture:done', (_e, data) => cb(data))
    },
    removeListeners: () => {
      ipcRenderer.removeAllListeners('capture:progress')
      ipcRenderer.removeAllListeners('capture:done')
    }
  },
  svb: {
    available: () => ipcRenderer.invoke('svb:available'),
    list: () => ipcRenderer.invoke('svb:list'),
    connect: (cameraId: number, scanIndex?: number) => ipcRenderer.invoke('svb:connect', cameraId, scanIndex ?? 0),
    disconnect: () => ipcRenderer.invoke('svb:disconnect'),
    setParam: (type: number, value: number, auto?: boolean) => ipcRenderer.invoke('svb:setParam', type, value, auto),
    getParam: (type: number) => ipcRenderer.invoke('svb:getParam', type),
    startPreview: (opts?: any) => ipcRenderer.invoke('svb:startPreview', opts),
    stopPreview: () => ipcRenderer.invoke('svb:stopPreview'),
    updateParams: (opts: any) => ipcRenderer.invoke('svb:updateParams', opts),
    setROI: (startX: number, startY: number, width: number, height: number, bin?: number) => 
      ipcRenderer.invoke('svb:setROI', startX, startY, width, height, bin)
  },
  zwo: {
    available: () => ipcRenderer.invoke('zwo:available'),
    list: () => ipcRenderer.invoke('zwo:list'),
    connect: (cameraId: number) => ipcRenderer.invoke('zwo:connect', cameraId),
    disconnect: () => ipcRenderer.invoke('zwo:disconnect'),
    setParam: (type: number, value: number, auto?: boolean) => ipcRenderer.invoke('zwo:setParam', type, value, auto),
    getParam: (type: number) => ipcRenderer.invoke('zwo:getParam', type),
    startPreview: (opts?: any) => ipcRenderer.invoke('zwo:startPreview', opts),
    stopPreview: () => ipcRenderer.invoke('zwo:stopPreview'),
    setROI: (startX: number, startY: number, width: number, height: number, bin?: number) => 
      ipcRenderer.invoke('zwo:setROI', startX, startY, width, height, bin)
  },
  playerone: {
    available: () => ipcRenderer.invoke('playerone:available'),
    list: () => ipcRenderer.invoke('playerone:list'),
    connect: (cameraId: number) => ipcRenderer.invoke('playerone:connect', cameraId),
    disconnect: () => ipcRenderer.invoke('playerone:disconnect'),
    setParam: (type: number, value: number, auto?: boolean) => ipcRenderer.invoke('playerone:setParam', type, value, auto),
    getParam: (type: number) => ipcRenderer.invoke('playerone:getParam', type),
    startPreview: (opts?: any) => ipcRenderer.invoke('playerone:startPreview', opts),
    stopPreview: () => ipcRenderer.invoke('playerone:stopPreview'),
    setROI: (startX: number, startY: number, width: number, height: number, bin?: number) => 
      ipcRenderer.invoke('playerone:setROI', startX, startY, width, height, bin)
  },
  files: {
    listSessions: (baseDir: string) => ipcRenderer.invoke('files:listSessions', baseDir),
    deleteSession: (sessionDir: string) => ipcRenderer.invoke('files:deleteSession', sessionDir),
    renameSession: (sessionDir: string, newName: string) => ipcRenderer.invoke('files:renameSession', sessionDir, newName),
    openInExplorer: (dirPath: string) => ipcRenderer.invoke('files:openInExplorer', dirPath),
    openFile: (filePath: string) => ipcRenderer.invoke('files:openFile', filePath),
    readTiffPreview: (filePath: string) => ipcRenderer.invoke('files:readTiffPreview', filePath),
    readTiffFull: (filePath: string) => ipcRenderer.invoke('files:readTiffFull', filePath),
    listImages: (imagesDir: string) => ipcRenderer.invoke('files:listImages', imagesDir),
    deleteRaw: (sessionDir: string) => ipcRenderer.invoke('files:deleteRaw', sessionDir),
    deleteSer: (serPath: string) => ipcRenderer.invoke('files:deleteSer', serPath),
    deleteTiffs: (imagesDir: string) => ipcRenderer.invoke('files:deleteTiffs', imagesDir),
    deleteMp4: (mp4Path: string) => ipcRenderer.invoke('files:deleteMp4', mp4Path)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('heliocap', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.heliocap = api
}
