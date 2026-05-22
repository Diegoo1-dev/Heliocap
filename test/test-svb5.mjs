import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const koffi = require('../node_modules/koffi/index.js')

const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')

const user32  = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')

const fnGetModHandle = kernel32.func('GetModuleHandleW', 'void *', ['str16'])
const fnGetLastErr   = kernel32.func('GetLastError', 'uint32', [])

const fnCreateWindow  = user32.func('CreateWindowExW', 'void *', [
  'uint32', 'str16', 'str16', 'uint32',
  'int', 'int', 'int', 'int',
  'void *', 'void *', 'void *', 'void *'
])
const fnDestroyWindow    = user32.func('DestroyWindow', 'int', ['void *'])

const lib = koffi.load(DLL_PATH)
const fnGetNum  = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen    = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose   = lib.func('SVBCloseCamera', 'int', ['int'])

console.log('=== SVBony Window Test ===\n')

const hInst = fnGetModHandle(null)

// Create an actual hidden top-level window instead of a message-only window where we might pass -3 wrong
const hwnd = fnCreateWindow(
  0,           // dwExStyle
  'STATIC',   // lpClassName
  'SVBNotify', // lpWindowName
  0,           // dwStyle
  0, 0, 0, 0, // x, y, w, h
  null,        // hWndParent = NULL -> top level window
  null,        // hMenu
  hInst,       // hInstance
  null         // lpParam
)
const createErr = fnGetLastErr()
console.log(`CreateWindowEx err=${createErr}, hwnd=${hwnd ? 'valid' : 'null'}`)

const n = fnGetNum()
const buf = Buffer.alloc(104, 0)
fnGetInfo(buf, 0)
const cameraId = buf.readInt32LE(100)
console.log(`SVBGetNum=${n}, cameraId=${cameraId}\n`)

const deviceId = buf.readUInt32LE(96); for (const id of [cameraId, 0, 1, deviceId]) {
  fnClose(id)
  const ret = fnOpen(id)
  const winErr = fnGetLastErr()
  console.log(`SVBOpenCamera(${id}) = ${ret}, GetLastError=${winErr}`)
  if (ret === 0) {
    console.log('✓ CAMERA OPENED!')
    fnClose(id)
  }
}

if (hwnd) fnDestroyWindow(hwnd)
console.log('\nDone.')
