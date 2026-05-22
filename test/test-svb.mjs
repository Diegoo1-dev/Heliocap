/**
 * SVBony SDK test — run with: node test/test-svb.mjs
 * Tests every SDK call step-by-step and reports results.
 */

import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const koffi = require('../node_modules/koffi/index.js')

const DLL = path.join(__dirname, '../resources/SVBCameraSDK.dll')
console.log('Loading DLL:', DLL)

let lib
try {
  lib = koffi.load(DLL)
  console.log('✓ DLL loaded')
} catch (e) {
  console.error('✗ Failed to load DLL:', e.message)
  process.exit(1)
}

// ── Function bindings ──────────────────────────────────────────────────────
const fnGetSDKVersion   = lib.func('SVBGetSDKVersion', 'str', [])
const fnGetNum          = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo         = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnGetProperty     = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])
const fnOpen            = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose           = lib.func('SVBCloseCamera', 'int', ['int'])
const fnGetNumControls  = lib.func('SVBGetNumOfControls', 'int', ['int', 'void *'])
const fnGetControlCaps  = lib.func('SVBGetControlCaps', 'int', ['int', 'int', 'void *'])
const fnSetOutputType   = lib.func('SVBSetOutputImageType', 'int', ['int', 'int'])
const fnSetROI          = lib.func('SVBSetROIFormat', 'int', ['int', 'int', 'int', 'int', 'int', 'int'])
const fnSetMode         = lib.func('SVBSetCameraMode', 'int', ['int', 'int'])
const fnStart           = lib.func('SVBStartVideoCapture', 'int', ['int'])
const fnStop            = lib.func('SVBStopVideoCapture', 'int', ['int'])
const fnGetFrame        = lib.func('SVBGetVideoData', 'int', ['int', 'void *', 'long', 'int'])

// ── Helpers ────────────────────────────────────────────────────────────────
function readCStr(buf, offset, maxLen) {
  const slice = buf.slice(offset, offset + maxLen)
  const nullIdx = slice.indexOf(0)
  return slice.slice(0, nullIdx >= 0 ? nullIdx : maxLen).toString('utf8').trim()
}

const SVB_CAMERA_INFO_SIZE    = 104
const SVB_CAMERA_PROPERTY_SIZE = 128
const SVB_CONTROL_CAPS_SIZE   = 260

// ── Test ───────────────────────────────────────────────────────────────────
console.log('\n=== SVBony SDK Test ===\n')

// SDK version
const sdkVer = fnGetSDKVersion()
console.log('SDK version:', sdkVer)

// Count cameras
const n = fnGetNum()
console.log(`SVBGetNumOfConnectedCameras = ${n}`)
if (n === 0) { console.log('No cameras found. Exiting.'); process.exit(0) }

// Get info for all cameras
let cameraId = -1
for (let i = 0; i < n; i++) {
  const buf = Buffer.alloc(SVB_CAMERA_INFO_SIZE, 0)
  const ret = fnGetInfo(buf, i)
  const name = readCStr(buf, 0, 32)
  const sn   = readCStr(buf, 32, 32)
  const port = readCStr(buf, 64, 32)
  const devId = buf.readUInt32LE(96)
  const camId = buf.readInt32LE(100)
  console.log(`\nCamera[${i}]: ret=${ret}`)
  console.log(`  Name: ${name}`)
  console.log(`  SN: ${sn}`)
  console.log(`  Port: ${port}`)
  console.log(`  DeviceID: 0x${devId.toString(16)} (${devId})`)
  console.log(`  CameraID: ${camId}`)
  console.log(`  Raw hex (offsets 92-104): ${buf.slice(92, 104).toString('hex')}`)
  if (i === 0) cameraId = camId
}

// Try to close any stuck handles first
console.log('\nTrying pre-close for IDs 0-3...')
for (let id = 0; id <= 3; id++) {
  const r = fnClose(id)
  if (r === 0) console.log(`  SVBCloseCamera(${id}) = 0 (success - was open!)`)
}

// Try opening with various IDs
console.log('\nTrying SVBOpenCamera with different IDs...')
let openedId = -1
for (const id of [cameraId, 0, 1, 2, 3]) {
  const r = fnOpen(id)
  console.log(`  SVBOpenCamera(${id}) = ${r}`)
  if (r === 0) { openedId = id; console.log(`  ✓ Success with ID=${id}!`); break }
  // Close in case it partially opened
  fnClose(id)
}

if (openedId === -1) {
  console.log('\n✗ Could not open camera with any ID.')
  console.log('\nTrying alternative: open THEN enumerate (reverse order)...')
  // Some SDKs require open first
  const r2 = fnOpen(n - 1)
  console.log(`  SVBOpenCamera(${n-1}) = ${r2}`)
  process.exit(1)
}

// Camera is open — get property
console.log(`\n✓ Camera opened with ID=${openedId}`)
const propBuf = Buffer.alloc(SVB_CAMERA_PROPERTY_SIZE, 0)
const propRet = fnGetProperty(openedId, propBuf)
console.log(`SVBGetCameraProperty ret=${propRet}`)
if (propRet === 0) {
  const maxH = propBuf.readInt32LE(0)
  const maxW = propBuf.readInt32LE(4)
  const isColor = propBuf.readInt32LE(8)
  console.log(`  Size: ${maxW}×${maxH}`)
  console.log(`  Color: ${isColor ? 'yes' : 'no'}`)

  // Set image type
  const imgType = isColor ? 10 : 5  // RGB24=10, Y8=5
  const setTypeRet = fnSetOutputType(openedId, imgType)
  console.log(`  SVBSetOutputImageType(${imgType}) = ${setTypeRet}`)

  // Set ROI
  const roiRet = fnSetROI(openedId, 0, 0, maxW, maxH, 1)
  console.log(`  SVBSetROIFormat(0,0,${maxW},${maxH},1) = ${roiRet}`)

  // Set mode
  const modeRet = fnSetMode(openedId, 0)
  console.log(`  SVBSetCameraMode(0) = ${modeRet}`)

  // Get controls
  const nCtrlBuf = Buffer.alloc(4, 0)
  const nCtrlRet = fnGetNumControls(openedId, nCtrlBuf)
  const nCtrl = nCtrlBuf.readInt32LE(0)
  console.log(`\n  Controls (${nCtrl}): ret=${nCtrlRet}`)
  for (let i = 0; i < Math.min(nCtrl, 10); i++) {
    const capsBuf = Buffer.alloc(SVB_CONTROL_CAPS_SIZE, 0)
    fnGetControlCaps(openedId, i, capsBuf)
    const ctrlName = readCStr(capsBuf, 0, 64)
    const ctrlMax  = capsBuf.readInt32LE(192)
    const ctrlMin  = capsBuf.readInt32LE(196)
    const ctrlDef  = capsBuf.readInt32LE(200)
    const ctrlType = capsBuf.readInt32LE(208)
    console.log(`    [${i}] type=${ctrlType} ${ctrlName}: min=${ctrlMin} max=${ctrlMax} default=${ctrlDef}`)
  }

  // Try capture
  console.log('\n  Starting video capture...')
  const startRet = fnStart(openedId)
  console.log(`  SVBStartVideoCapture = ${startRet}`)

  if (startRet === 0) {
    const bytesPerPixel = isColor ? 3 : 1
    const frameBuf = Buffer.alloc(maxW * maxH * bytesPerPixel)
    console.log(`  Waiting for frame (${maxW}×${maxH}, ${frameBuf.length} bytes)...`)
    const frameRet = fnGetFrame(openedId, frameBuf, frameBuf.length, 3000)
    console.log(`  SVBGetVideoData = ${frameRet}`)
    if (frameRet === 0) {
      // Compute basic stats
      let sum = 0
      for (let i = 0; i < Math.min(frameBuf.length, 10000); i++) sum += frameBuf[i]
      console.log(`  ✓ Frame received! Mean brightness (first 10k px): ${(sum/10000).toFixed(1)}`)
    }
    fnStop(openedId)
  }
}

fnClose(openedId)
console.log('\nTest complete.')
