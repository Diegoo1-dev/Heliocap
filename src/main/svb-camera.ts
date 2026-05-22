/**
 * SVBony Camera SDK bridge via koffi FFI.
 * Loads SVBCameraSDK.dll and exposes list/connect/capture/disconnect.
 * Frame loop runs async (koffi thread pool) so it never blocks Node's event loop.
 */

import koffi from 'koffi'
import { join } from 'path'
import { app } from 'electron'
const _logs: string[] = []
function log(msg: string) {
  const line = `[SVB] ${msg}`
  console.log(line)
  _logs.push(line)
}
export function svbLogs(): string[] { return [..._logs] }

// ── DLL path ──────────────────────────────────────────────────────────────────
function dllPath(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'SVBCameraSDK.dll')
  }
  // dev: resources/ at project root, two levels up from src/main/
  return join(__dirname, '../../resources/SVBCameraSDK.dll')
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface SvbCameraInfo {
  scanIndex: number
  cameraId: number
  friendlyName: string
  sn: string
  portType: string
}

export interface SvbControlCaps {
  name: string
  min: number
  max: number
  defaultValue: number
  isAutoSupported: boolean
  controlType: number
}

// ── Module state ──────────────────────────────────────────────────────────────
let lib: koffi.IKoffiLib | null = null
let loadError: string | null = null

// SDK function handles
let fnGetNum: koffi.KoffiFunction
let fnGetInfo: koffi.KoffiFunction
let fnGetProperty: koffi.KoffiFunction
let fnOpen: koffi.KoffiFunction
let fnClose: koffi.KoffiFunction
let fnGetNumControls: koffi.KoffiFunction
let fnGetControlCaps: koffi.KoffiFunction
let fnGetControlValue: koffi.KoffiFunction
let fnSetControlValue: koffi.KoffiFunction
let fnSetOutputImageType: koffi.KoffiFunction
let fnSetROIFormat: koffi.KoffiFunction
let fnSetCameraMode: koffi.KoffiFunction
let fnStartCapture: koffi.KoffiFunction
let fnStopCapture: koffi.KoffiFunction
let fnGetVideoData: koffi.KoffiFunction

// Win32 API to debug SDK failures
let fnGetLastErr: koffi.KoffiFunction

// ── Load DLL ──────────────────────────────────────────────────────────────────
export function loadSvbDll(): { ok: boolean; error?: string } {
  if (lib) return { ok: true }
  if (loadError) return { ok: false, error: loadError }

  try {
    const path = dllPath()
    lib = koffi.load(path)

    // Use raw void* for structs to avoid koffi char-array encoding issues.
    // We read struct fields manually from Buffers.

    // Functions — all struct params as 'void *' (raw buffer)
    fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
    fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
    fnGetProperty = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])
    fnOpen = lib.func('SVBOpenCamera', 'int', ['int'])
    fnClose = lib.func('SVBCloseCamera', 'int', ['int'])
    fnGetNumControls = lib.func('SVBGetNumOfControls', 'int', ['int', 'void *'])
    fnGetControlCaps = lib.func('SVBGetControlCaps', 'int', ['int', 'int', 'void *'])
    fnGetControlValue = lib.func('SVBGetControlValue', 'int', ['int', 'int', 'void *', 'void *'])
    fnSetControlValue = lib.func('SVBSetControlValue', 'int', ['int', 'int', 'long', 'int'])
    fnSetOutputImageType = lib.func('SVBSetOutputImageType', 'int', ['int', 'int'])
    fnSetROIFormat = lib.func('SVBSetROIFormat', 'int', ['int', 'int', 'int', 'int', 'int', 'int'])
    fnSetCameraMode = lib.func('SVBSetCameraMode', 'int', ['int', 'int'])
    fnStartCapture = lib.func('SVBStartVideoCapture', 'int', ['int'])
    fnStopCapture = lib.func('SVBStopVideoCapture', 'int', ['int'])
    fnGetVideoData = lib.func('SVBGetVideoData', 'int', ['int', 'void *', 'long', 'int'])

    const k32 = koffi.load('kernel32.dll')
    fnGetLastErr = k32.func('GetLastError', 'uint32', [])

    return { ok: true }
  } catch (e: any) {
    loadError = e.message
    lib = null
    return { ok: false, error: e.message }
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

// sizeof(SVB_CAMERA_INFO) = 32+32+32+4+4 = 104
const SVB_CAMERA_INFO_SIZE = 104
// sizeof(SVB_CAMERA_PROPERTY) = 8+8+4+4+(16*4)+(8*4)+4+4 = 128
const SVB_CAMERA_PROPERTY_SIZE = 128
// sizeof(SVB_CONTROL_CAPS) = 64+128+8+8+8+4+4+4+32 = 260
const SVB_CONTROL_CAPS_SIZE = 260

export function svbList(): SvbCameraInfo[] {
  const r = loadSvbDll()
  if (!r.ok) return []
  const n = fnGetNum()
  log(`SVBGetNumOfConnectedCameras = ${n}`)
  const cameras: SvbCameraInfo[] = []
  for (let i = 0; i < n; i++) {
    const buf = Buffer.alloc(SVB_CAMERA_INFO_SIZE, 0)
    const ret = fnGetInfo(buf, i)
    log(`SVBGetCameraInfo(${i}) ret=${ret} hex=${buf.toString('hex')}`)
    const cameraId = buf.readInt32LE(100)
    const friendlyName = readCStr(buf, 0, 32)
    log(`parsed: cameraId=${cameraId} name="${friendlyName}"`)
    cameras.push({
      scanIndex: i,
      cameraId,
      friendlyName,
      sn: readCStr(buf, 32, 32),
      portType: readCStr(buf, 64, 32),
    })
  }
  return cameras
}

export function svbOpen(cameraId: number, scanIndex: number = 0): { ok: boolean; error?: string; width?: number; height?: number; isColor?: boolean; controls?: SvbControlCaps[] } {
  // Re-enumerate to refresh SDK internal state before opening
  const n = fnGetNum()
  log(`svbOpen: re-enumerate found ${n} cameras`)
  let freshCameraId = cameraId
  for (let i = 0; i < n; i++) {
    const buf = Buffer.alloc(SVB_CAMERA_INFO_SIZE, 0)
    const ret = fnGetInfo(buf, i)
    const id = buf.readInt32LE(100)
    log(`  re-enum[${i}] ret=${ret} cameraId=${id}`)
    if (i === scanIndex) freshCameraId = id
  }

  // Try opening with fresh cameraId
  fnGetLastErr() // clear previous error (by doing a dummy call? No, it returns current error, but we want it right after Open)
  let err = fnOpen(freshCameraId)
  let sysErr = fnGetLastErr()
  log(`SVBOpenCamera(freshCameraId=${freshCameraId}) ret=${err}, GetLastError=${sysErr}`)
  if (err !== 0 && freshCameraId !== scanIndex) {
    err = fnOpen(scanIndex)
    sysErr = fnGetLastErr()
    const errMsg = (err === 1)
      ? `SVBOpenCamera error 1: WinUSB driver missing or camera locked by NVIDIA Broadcast/OBS! Install official SVBONY Native Drivers.`
      : `SVBOpenCamera error ${err} SysErr: ${sysErr} (tried freshId=${freshCameraId}, index=${scanIndex})`;
    log(`SVBOpenCamera(scanIndex=${scanIndex}) ret=${err}, GetLastError=${sysErr}`)
    if (err !== 0) return { ok: false, error: errMsg }
  } else if (err !== 0) {
    const errMsg = (err === 1)
      ? `SVBOpenCamera error 1: WinUSB driver missing or camera locked by NVIDIA Broadcast/OBS! Install official SVBONY Native Drivers.`
      : `SVBOpenCamera error ${err} SysErr: ${sysErr} (freshCameraId=${freshCameraId})`;
    return { ok: false, error: errMsg }
  }

  // SVB_CAMERA_PROPERTY layout (64-bit MSVC, long=4 bytes on Windows):
  // long MaxHeight (4), long MaxWidth (4), int IsColorCam (4), int BayerPattern (4),
  // int SupportedBins[16] (64), int SupportedVideoFormat[8] (32), int MaxBitDepth (4), int IsTriggerCam (4)
  const propBuf = Buffer.alloc(SVB_CAMERA_PROPERTY_SIZE, 0)
  fnGetProperty(cameraId, propBuf)
  const maxHeight = propBuf.readInt32LE(0)
  const maxWidth = propBuf.readInt32LE(4)
  const isColor = propBuf.readInt32LE(8) === 1

  // Use RGB24 for color cameras, Y8 for mono
  const imgType = isColor ? 10 : 5  // SVB_IMG_RGB24=10, SVB_IMG_Y8=5
  fnSetOutputImageType(cameraId, imgType)
  fnSetROIFormat(cameraId, 0, 0, maxWidth, maxHeight, 1)
  fnSetCameraMode(cameraId, 0)

  // Get controls
  const nCtrlBuf = Buffer.alloc(4, 0)
  fnGetNumControls(cameraId, nCtrlBuf)
  const nCtrl = nCtrlBuf.readInt32LE(0)
  const controls: SvbControlCaps[] = []
  for (let i = 0; i < nCtrl; i++) {
    const capsBuf = Buffer.alloc(SVB_CONTROL_CAPS_SIZE, 0)
    fnGetControlCaps(cameraId, i, capsBuf)
    const cap = {
      name: readCStr(capsBuf, 0, 64),
      max: capsBuf.readInt32LE(192),
      min: capsBuf.readInt32LE(196),
      defaultValue: capsBuf.readInt32LE(200),
      isAutoSupported: capsBuf.readInt32LE(204) === 1,
      controlType: capsBuf.readInt32LE(208),
    }
    log(`Control[${i}]: name="${cap.name}", type=${cap.controlType}, range=[${cap.min}, ${cap.max}], default=${cap.defaultValue}`)
    controls.push(cap)
  }

  return { ok: true, width: maxWidth, height: maxHeight, isColor, controls }
}

export function svbClose(cameraId: number): void {
  try { fnStopCapture(cameraId) } catch { }
  try { fnClose(cameraId) } catch { }
}

export function svbSetParam(cameraId: number, controlType: number, value: number, auto: boolean = false): void {
  const ret = fnSetControlValue(cameraId, controlType, value, auto ? 1 : 0)
  if (ret !== 0) {
    log(`SVBSetControlValue(id=${cameraId}, type=${controlType}, val=${value}, auto=${auto}) failed with ret=${ret}`)
  } else {
    log(`SVBSetControlValue(id=${cameraId}, type=${controlType}, val=${value}, auto=${auto}) success`)
  }
}

export function svbSetROI(cameraId: number, startX: number, startY: number, width: number, height: number, bin: number): void {
  fnSetROIFormat(cameraId, startX, startY, width, height, bin)
}

export function svbGetParam(cameraId: number, controlType: number): { value: number, auto: boolean } {
  const valBuf = Buffer.alloc(4, 0)
  const autoBuf = Buffer.alloc(4, 0)
  fnGetControlValue(cameraId, controlType, valBuf, autoBuf)
  return { value: valBuf.readInt32LE(0), auto: autoBuf.readInt32LE(0) === 1 }
}

export function svbStartCapture(cameraId: number): number {
  return fnStartCapture(cameraId)
}

export function svbStopCapture(cameraId: number): void {
  try { fnStopCapture(cameraId) } catch { }
}

/**
 * Get one frame asynchronously (runs in koffi thread pool).
 * Returns raw Buffer (RGB24 or Y8), or null on timeout.
 */
export function svbGetFrame(
  cameraId: number,
  width: number,
  height: number,
  isColor: boolean,
  waitMs: number
): Promise<{ data: Buffer; width: number; height: number } | null> {
  const bytesPerPixel = isColor ? 3 : 1
  const rawBuf = Buffer.alloc(width * height * bytesPerPixel)

  return new Promise((resolve) => {
    fnGetVideoData.async(cameraId, rawBuf, rawBuf.length, waitMs, (err: any, ret: number) => {
      if (err || ret !== 0) {
        resolve(null)
        return
      }
      resolve({ data: rawBuf, width, height })
    })
  })
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function readCStr(buf: Buffer, offset: number, maxLen: number): string {
  const slice = buf.slice(offset, offset + maxLen)
  const nullIdx = slice.indexOf(0)
  return slice.slice(0, nullIdx >= 0 ? nullIdx : maxLen).toString('utf8').trim()
}

export function svbFlush(cameraId: number, width: number, height: number, isColor: boolean): number {
  if (!fnGetVideoData) return 0
  const bytesPerPixel = isColor ? 3 : 1
  const rawBuf = Buffer.alloc(width * height * bytesPerPixel)
  let flushed = 0
  
  // Drain the SDK internal frame queue (timeout 0)
  while (true) {
    const err = fnGetVideoData(cameraId, rawBuf, rawBuf.length, 0)
    if (err !== 0) break // buffer is empty
    flushed++
    if (flushed > 100) break // safety limit
  }
  return flushed
}
