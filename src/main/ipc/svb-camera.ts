import { ipcMain, BrowserWindow } from 'electron'
import {
  loadSvbDll, svbList, svbOpen, svbClose,
  svbSetParam, svbGetParam, svbStartCapture, svbStopCapture, svbGetFrame, svbLogs, svbSetROI
} from '../svb-camera'
import { getCaptureFrameSink } from './capture'

// SVB_CONTROL_TYPE enum values
export const SVB_CTRL = {
  GAIN:     0,
  EXPOSURE: 1,
  GAMMA:    2,
  WB_R:     4,
  WB_G:     5,
  WB_B:     6,
  FLIP:     7,
}

interface ConnectedCamera {
  cameraId: number
  width: number
  height: number
  maxWidth: number
  maxHeight: number
  isColor: boolean
  capturing: boolean
}

let connected: ConnectedCamera | null = null

// Prevents loop leakage when stop & start are called concurrently
let currentLoopId = 0

function getWin(): BrowserWindow | null {
  return BrowserWindow.getAllWindows()[0] ?? null
}

export function registerSvbCameraHandlers(): void {
  // Check if DLL is available
  ipcMain.handle('svb:available', () => {
    const r = loadSvbDll()
    return r
  })

  // List connected SVBony cameras
  ipcMain.handle('svb:list', () => {
    const r = loadSvbDll()
    if (!r.ok) return { ok: false, error: r.error, cameras: [], logs: svbLogs() }
    try {
      const cameras = svbList()
      return { ok: true, cameras, logs: svbLogs() }
    } catch (e: any) {
      return { ok: false, error: e.message, cameras: [], logs: svbLogs() }
    }
  })

  // Connect to a camera
  ipcMain.handle('svb:connect', (_e, cameraId: number, scanIndex: number = 0) => {
    if (connected) svbClose(connected.cameraId)
    connected = null
    try {
      const res = svbOpen(cameraId, scanIndex)
      if (!res.ok) return { ok: false, error: res.error, logs: svbLogs() }
      connected = { 
        cameraId, 
        width: res.width!, 
        height: res.height!, 
        maxWidth: res.width!, 
        maxHeight: res.height!, 
        isColor: res.isColor!, 
        capturing: false 
      }
      return { ok: true, width: res.width, height: res.height, maxWidth: res.width, maxHeight: res.height, isColor: res.isColor, controls: res.controls }
    } catch (e: any) {
      return { ok: false, error: e.message, logs: svbLogs() }
    }
  })

  // Disconnect
  ipcMain.handle('svb:disconnect', () => {
    if (!connected) return { ok: true }
    connected.capturing = false
    svbClose(connected.cameraId)
    connected = null
    return { ok: true }
  })

  // Set a camera parameter (gain, exposure, etc.)
  ipcMain.handle('svb:setParam', (_e, controlType: number, value: number, auto: boolean = false) => {
    if (!connected) return { ok: false, error: 'Not connected' }
    try {
      svbSetParam(connected.cameraId, controlType, value, auto)
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  // Get a camera parameter
  ipcMain.handle('svb:getParam', (_e, controlType: number) => {
    if (!connected) return { ok: false, error: 'Not connected' }
    try {
      const value = svbGetParam(connected.cameraId, controlType)
      return { ok: true, value }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  // Set ROI
  ipcMain.handle('svb:setROI', (_e, startX: number, startY: number, width: number, height: number, bin: number = 1) => {
    if (!connected) return { ok: false, error: 'Not connected' }
    try {
      const wasCapturing = connected.capturing
      if (wasCapturing) {
        connected.capturing = false
        svbStopCapture(connected.cameraId)
      }
      
      const targetW = width === 9999 ? connected.maxWidth : width
      const targetH = height === 9999 ? connected.maxHeight : height
      const targetX = width === 9999 ? 0 : startX
      const targetY = height === 9999 ? 0 : startY

      svbSetROI(connected.cameraId, targetX, targetY, targetW, targetH, bin)
      
      // Update our stored dimensions for allocating buffer
      connected.width = targetW / bin
      connected.height = targetH / bin

      if (wasCapturing) {
        svbStartCapture(connected.cameraId)
        connected.capturing = true
      }
      return { ok: true, width: connected.width, height: connected.height, startX, startY }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  // Start preview loop
  ipcMain.handle('svb:startPreview', async (_e, opts: { exposure?: number; gain?: number; autoExposure?: boolean } = {}) => {
    if (!connected) return { ok: false, error: 'Not connected' }
    if (connected.capturing) return { ok: true }  // already running

    const cam = connected
    if (opts.exposure !== undefined || opts.autoExposure !== undefined) {
      svbSetParam(cam.cameraId, SVB_CTRL.EXPOSURE, opts.exposure ?? 10000, opts.autoExposure ?? false)
    }
    if (opts.gain !== undefined)     svbSetParam(cam.cameraId, SVB_CTRL.GAIN, opts.gain)

    const err = svbStartCapture(cam.cameraId)
    if (err !== 0) return { ok: false, error: `SVBStartVideoCapture error ${err}` }
    cam.capturing = true

    let lastIpcTime = 0
    let dynamicThrottleMs = 5
    let framesThisSecond = 0
    let lastFpsTime = Date.now()
    let currentFps = 0
    
    currentLoopId++
    const myLoopId = currentLoopId

    // Frame loop: drain continuously as fast as possible using the async worker thread
    const loop = async () => {
      if (!cam.capturing || currentLoopId !== myLoopId) return
      const waitMs = Math.min(5000, Math.max(200, (opts.exposure ?? 10000) / 1000 * 2 + 500))
      
      const frame = await svbGetFrame(cam.cameraId, cam.width, cam.height, cam.isColor, waitMs)
      
      if (currentLoopId !== myLoopId) return // Abort if another loop took over while we were sleeping
      
      if (frame && cam.capturing) {
        // Feed the frame to the capture system if it's recording (no extra SDK call needed!)
        const sink = getCaptureFrameSink()
        if (sink) {
          sink(frame.data, frame.width, frame.height, cam.isColor)
        }

        const now = Date.now()
        
        framesThisSecond++
        if (now - lastFpsTime >= 1000) {
          currentFps = framesThisSecond
          framesThisSecond = 0
          lastFpsTime = now
        }

        // Adaptive IPC throttle to prevent Node/Electron event loop saturation.
        // It measures how long serialization + IPC transmission takes, and configures
        // the wait time to leave plenty of breathing room for the event loop.
        if (now - lastIpcTime > dynamicThrottleMs) {
          const t0 = Date.now()
          const win = getWin()
          win?.webContents.send('camera:frame', {
            width:  frame.width,
            height: frame.height,
            fps: currentFps || framesThisSecond, // Provide actual hardware FPS to UI directly
            data:   new Uint8Array(frame.data.buffer, frame.data.byteOffset, frame.data.byteLength),
          })
          
          const ipcDuration = Date.now() - t0
          // Limit IPC overhead to ~60% of total time. Example: if serialization takes 10ms, wait 15ms.
          dynamicThrottleMs = Math.max(5, ipcDuration * 1.5)
          lastIpcTime = Date.now()
        }
      }
      
      // Loop immediately so we drain the camera frames as fast as they arrive
      if (cam.capturing && currentLoopId === myLoopId) {
        setImmediate(loop)
      }
    }
    setImmediate(loop)

    return { ok: true }
  })

  // Stop preview loop
  ipcMain.handle('svb:stopPreview', () => {
    if (!connected) return { ok: true }
    connected.capturing = false
    svbStopCapture(connected.cameraId)
    return { ok: true }
  })

  // Update exposure/gain while capturing
  ipcMain.handle('svb:updateParams', (_e, opts: { exposure?: number; gain?: number; autoExposure?: boolean }) => {
    if (!connected) return { ok: false, error: 'Not connected' }
    if (opts.exposure !== undefined || opts.autoExposure !== undefined) {
      svbSetParam(connected.cameraId, SVB_CTRL.EXPOSURE, opts.exposure ?? 10000, opts.autoExposure ?? false)
    }
    if (opts.gain !== undefined) {
      svbSetParam(connected.cameraId, SVB_CTRL.GAIN, opts.gain)
    }
    return { ok: true }
  })
}
