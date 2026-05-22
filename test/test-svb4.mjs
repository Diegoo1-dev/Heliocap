/**
 * Test actual device path access + SetupAPI GUID enumeration
 * The device's SymbolicName is: \??\USB#VID_F266&PID_9A0A#8&1dc14b6f&0&8#{a5dcbf10-...}
 * We test if CreateFile on this path works, and what GUIDs SetupAPI finds.
 */
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const koffi = require('../node_modules/koffi/index.js')

const k32 = koffi.load('kernel32.dll')
const fnCreateFile  = k32.func('CreateFileW', 'void *', ['str16', 'uint32', 'uint32', 'void *', 'uint32', 'uint32', 'void *'])
const fnCloseHandle = k32.func('CloseHandle', 'int', ['void *'])
const fnGetLastErr  = k32.func('GetLastError', 'uint32', [])

const GENERIC_READ  = 0x80000000
const GENERIC_WRITE = 0x40000000
const FILE_SHARE_READ  = 0x1
const FILE_SHARE_WRITE = 0x2
const OPEN_EXISTING = 3
const INVALID_HANDLE_VALUE = BigInt('0xFFFFFFFFFFFFFFFF')

function tryOpen(devPath, desc) {
  const h = fnCreateFile(devPath, 0, FILE_SHARE_READ | FILE_SHARE_WRITE, null, OPEN_EXISTING, 0, null)
  const err = fnGetLastErr()
  const isValid = h !== null && Buffer.isBuffer(h) ? h.readBigUInt64LE(0) !== INVALID_HANDLE_VALUE : false
  console.log(`  ${desc}: err=${err} handle=${h ? 'got ptr' : 'null'}`)
  if (err === 0 || err === 5 || err === 32 || err === 2) {
    const errName = {0:'SUCCESS', 5:'ACCESS_DENIED', 32:'SHARING_VIOLATION', 2:'FILE_NOT_FOUND'}[err]
    console.log(`    → ${errName}`)
  }
  if (err === 0 && h) { try { fnCloseHandle(h) } catch {} }
  return err
}

console.log('=== Device Path & SetupAPI Test ===\n')

// 1. Try the actual symbolic name from registry
console.log('--- Actual device paths ---')
const actualPath = '\\\\?\\USB#VID_F266&PID_9A0A#8&1dc14b6f&0&8#{a5dcbf10-6530-11d2-901f-00c04fb951ed}'
tryOpen(actualPath, 'actual USB device interface path')

// 2. Try some known camera interface GUIDs
const cameraGUIDs = [
  '{e5323777-f976-4f5b-9b55-b94699c46e44}', // WinUSB camera
  '{6bdd1fc6-810f-11d0-bec7-08002be2092f}', // Image class
  '{a5dcbf10-6530-11d2-901f-00c04fb951ed}', // USB device interface
]
for (const guid of cameraGUIDs) {
  const p = `\\\\?\\USB#VID_F266&PID_9A0A#8&1dc14b6f&0&8#${guid}`
  tryOpen(p, `GUID ${guid}`)
}

// 3. Load SVBCameraSDK.dll and check what ID the SDK returns vs what it opened last time
const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')
const lib = koffi.load(DLL_PATH)
const fnGetNum  = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen    = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose   = lib.func('SVBCloseCamera', 'int', ['int'])

function readCStr(buf, offset, maxLen) {
  const slice = buf.slice(offset, offset + maxLen)
  const i = slice.indexOf(0)
  return slice.slice(0, i >= 0 ? i : maxLen).toString('utf8').trim()
}

console.log('\n--- SDK: Double-enumerate test ---')
// Enumerate twice — check if IDs are consistent
for (let attempt = 0; attempt < 3; attempt++) {
  const n = fnGetNum()
  const buf = Buffer.alloc(104, 0)
  fnGetInfo(buf, 0)
  const cId = buf.readInt32LE(100)
  const devId = buf.readUInt32LE(96)
  console.log(`  attempt ${attempt}: n=${n}, cameraId=${cId}, deviceId=0x${devId.toString(16)}`)
}

console.log('\n--- SDK: Open attempts ---')
const buf2 = Buffer.alloc(104, 0)
fnGetInfo(buf2, 0)
const cameraId = buf2.readInt32LE(100)

// Try closing first
for (let i = 0; i <= 5; i++) fnClose(i)

for (const id of [cameraId, 0, 1, 2, 3, 4, 5]) {
  const ret = fnOpen(id)
  const winErr = fnGetLastErr()
  console.log(`  SVBOpenCamera(${id}) = ${ret}, GetLastError=${winErr}`)
  if (ret === 0) { console.log(`  ✓ SUCCESS with id=${id}!`); fnClose(id); break }
}

console.log('\nDone.')
