/**
 * SVBony test with CoInitializeEx — DirectShow requires COM initialization.
 * The SDK uses CKCamDSFilter64.ax (DirectShow filter) internally.
 * Node.js doesn't call CoInitialize, so COM calls fail with ERROR_INVALID_WINDOW_HANDLE.
 */
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const koffi = require('../node_modules/koffi/index.js')

const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')

// Load Ole32 for COM initialization
const ole32 = koffi.load('ole32.dll')
const k32   = koffi.load('kernel32.dll')

const fnCoInitEx  = ole32.func('CoInitializeEx', 'int', ['void *', 'uint32'])
const fnCoUninit  = ole32.func('CoUninitialize', 'void', [])
const fnGetLastErr = k32.func('GetLastError', 'uint32', [])

// COINIT_APARTMENTTHREADED = 0x2, COINIT_MULTITHREADED = 0x0
const COINIT_MULTITHREADED     = 0x0
const COINIT_APARTMENTTHREADED = 0x2

console.log('=== SVBony COM Init Test ===\n')

// Try apartment-threaded first (most DirectShow filters prefer this)
let hr = fnCoInitEx(null, COINIT_APARTMENTTHREADED)
console.log(`CoInitializeEx(APARTMENTTHREADED) hr=0x${(hr >>> 0).toString(16)} (${hr === 0 ? 'S_OK' : hr === 1 ? 'S_FALSE (already init)' : 'FAILED'})`)

// Now load SVBony DLL and test
const lib = koffi.load(DLL_PATH)

const fnGetNum  = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen    = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose   = lib.func('SVBCloseCamera', 'int', ['int'])
const fnGetProp = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])

function readCStr(buf, offset, maxLen) {
  const slice = buf.slice(offset, offset + maxLen)
  const i = slice.indexOf(0)
  return slice.slice(0, i >= 0 ? i : maxLen).toString('utf8').trim()
}

const n = fnGetNum()
console.log(`SVBGetNumOfConnectedCameras = ${n}`)

if (n === 0) { console.log('No cameras!'); process.exit(1) }

const buf = Buffer.alloc(104, 0)
fnGetInfo(buf, 0)
const cameraId = buf.readInt32LE(100)
const name = readCStr(buf, 0, 32)
console.log(`Camera[0]: name="${name}" cameraId=${cameraId}\n`)

console.log('--- Trying SVBOpenCamera after CoInitializeEx ---')
for (const id of [cameraId, 0, 1, 2]) {
  // Close first just in case
  fnClose(id)
  const ret = fnOpen(id)
  const winErr = fnGetLastErr()
  console.log(`SVBOpenCamera(${id}) = ${ret} (${ret === 0 ? 'SUCCESS!' : 'fail'}), GetLastError=${winErr}`)
  if (ret === 0) {
    console.log(`✓ OPENED with id=${id}!`)

    const propBuf = Buffer.alloc(128, 0)
    const propRet = fnGetProp(id, propBuf)
    const maxH = propBuf.readInt32LE(0)
    const maxW = propBuf.readInt32LE(4)
    const isColor = propBuf.readInt32LE(8)
    console.log(`  SVBGetCameraProperty ret=${propRet}: ${maxW}x${maxH}, color=${isColor}`)

    fnClose(id)
    break
  }
}

fnCoUninit()
console.log('\nDone.')
