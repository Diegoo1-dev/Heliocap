/**
 * SVBony deep diagnostic test
 * - Checks GetLastError after SVBOpenCamera
 * - Checks device symbolic links
 * - Tries SetupAPI enumeration
 * - Tries loading DLL from multiple paths
 */
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'
import { execSync } from 'child_process'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const koffi = require('../node_modules/koffi/index.js')

const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')
const lib = koffi.load(DLL_PATH)
const k32 = koffi.load('kernel32.dll')

const fnGetNum    = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo   = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen      = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose     = lib.func('SVBCloseCamera', 'int', ['int'])
const fnGetLastError = k32.func('GetLastError', 'uint32', [])

function readCStr(buf, offset, maxLen) {
  const slice = buf.slice(offset, offset + maxLen)
  const i = slice.indexOf(0)
  return slice.slice(0, i >= 0 ? i : maxLen).toString('utf8').trim()
}

const WIN_ERRORS = {
  0: 'ERROR_SUCCESS',
  2: 'ERROR_FILE_NOT_FOUND',
  3: 'ERROR_PATH_NOT_FOUND',
  5: 'ERROR_ACCESS_DENIED',
  6: 'ERROR_INVALID_HANDLE',
  32: 'ERROR_SHARING_VIOLATION',
  33: 'ERROR_LOCK_VIOLATION',
  87: 'ERROR_INVALID_PARAMETER',
  122: 'ERROR_INSUFFICIENT_BUFFER',
  995: 'ERROR_OPERATION_ABORTED',
  1168: 'ERROR_NOT_FOUND',
  1784: 'ERROR_INVALID_USER_BUFFER',
}

console.log('=== SVBony Deep Diagnostic ===\n')

// 1. Basic enumeration
const n = fnGetNum()
console.log(`Cameras found: ${n}`)

const buf = Buffer.alloc(104, 0)
fnGetInfo(buf, 0)
const cameraId = buf.readInt32LE(100)
console.log(`Camera[0] name="${readCStr(buf, 0, 32)}" cameraId=${cameraId}\n`)

// 2. GetLastError test for all open attempts
console.log('--- SVBOpenCamera + GetLastError ---')
for (const id of [0, 1, 2, cameraId]) {
  const ret = fnOpen(id)
  const winErr = fnGetLastError()
  console.log(`SVBOpenCamera(${id}) = ${ret}, GetLastError = ${winErr} (${WIN_ERRORS[winErr] || 'UNKNOWN'})`)
  if (ret === 0) { console.log('  ✓ OPENED!'); fnClose(id) }
}

// 3. Check running processes that might hold the camera
console.log('\n--- Processes that might use the camera ---')
try {
  const procs = execSync('tasklist /FI "IMAGENAME eq SharpCap*" /FI "IMAGENAME eq FireCapture*" /FI "IMAGENAME eq SVBony*" 2>&1', { encoding: 'utf8' })
  console.log(procs.trim() || '(none)')
} catch(e) { console.log('(could not check)') }

// 4. Check if device path \\.\SVBCamera0 or similar is accessible
console.log('\n--- Checking device symbolic links ---')
const k32_2 = koffi.load('kernel32.dll')
const fnCreateFile = k32_2.func('CreateFileW', 'void *', [
  'str16', 'uint32', 'uint32', 'void *', 'uint32', 'uint32', 'void *'
])
const fnCloseHandle = k32_2.func('CloseHandle', 'int', ['void *'])

const GENERIC_READ  = 0x80000000
const OPEN_EXISTING = 3
const FILE_SHARE_READ  = 0x00000001
const FILE_SHARE_WRITE = 0x00000002
const INVALID_HANDLE = Buffer.alloc(8) // will check if -1

for (let i = 0; i <= 3; i++) {
  const paths = [`\\\\.\\SVBCamera${i}`, `\\\\.\\SVBCameraDevice${i}`, `\\\\.\\SVBONY${i}`]
  for (const p of paths) {
    const h = fnCreateFile(p, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, null, OPEN_EXISTING, 0, null)
    const err = fnGetLastError()
    const valid = h && !Buffer.isBuffer(h) ? true : false
    console.log(`CreateFile("${p}") err=${err} (${WIN_ERRORS[err] || err})`)
    if (err === 0) { fnCloseHandle(h); console.log('  ✓ Device path accessible!') }
  }
}

// 5. WMI: list Win32_PnPEntity for SVBony
console.log('\n--- WMI: SVBony PnP devices ---')
try {
  const wmi = execSync(
    `powershell -Command "Get-WmiObject Win32_PnPEntity | Where-Object {$_.Name -like '*SVB*' -or $_.Manufacturer -like '*SVB*'} | Select-Object Name, DeviceID, Status, Manufacturer | Format-List"`,
    { encoding: 'utf8', timeout: 10000 }
  )
  console.log(wmi.trim())
} catch(e) { console.log('WMI query failed:', e.message.slice(0, 100)) }

// 6. Check registry for SVBony
console.log('\n--- Registry: SVBony entries ---')
try {
  const reg = execSync(
    `reg query "HKLM\\SYSTEM\\CurrentControlSet\\Services" /f "SVB" /k 2>&1`,
    { encoding: 'utf8', timeout: 5000 }
  )
  console.log(reg.trim().slice(0, 500))
} catch(e) { console.log('(no entries found)') }

console.log('\nDone.')
