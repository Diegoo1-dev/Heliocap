/**
 * Run with: electron test/test-electron-svb.js
 * Tests SVBOpenCamera inside the actual Electron process (which has Win32 message loop)
 */
const { app } = require('electron')
const path = require('path')

app.whenReady().then(() => {
  const koffi = require('../node_modules/koffi/index.js')
  const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')
  const k32 = koffi.load('kernel32.dll')
  const user32 = koffi.load('user32.dll')

  const fnGetLastErr = k32.func('GetLastError', 'uint32', [])
  const fnGetForeground = user32.func('GetForegroundWindow', 'void *', [])

  console.log('\n=== SVBony Electron Test ===')

  // Check if we have a foreground window (confirms we're in a GUI process)
  const fw = fnGetForeground()
  console.log(`GetForegroundWindow = ${fw ? 'valid handle' : 'null (no GUI)'}`)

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

  if (n === 0) { console.log('No cameras!'); app.quit(); return }

  const buf = Buffer.alloc(104, 0)
  fnGetInfo(buf, 0)
  const cameraId = buf.readInt32LE(100)
  const name = readCStr(buf, 0, 32)
  console.log(`Camera[0]: name="${name}" cameraId=${cameraId}`)

  console.log('\nAttempting SVBOpenCamera...')
  for (let i = 0; i <= 3; i++) fnClose(i)

  for (const id of [cameraId, 0, 1, 2]) {
    const ret = fnOpen(id)
    const winErr = fnGetLastErr()
    console.log(`SVBOpenCamera(${id}) = ${ret} (${ret === 0 ? 'SUCCESS!' : 'fail'}), GetLastError=${winErr}`)
    if (ret === 0) {
      console.log('✓ CAMERA OPENED!')
      const propBuf = Buffer.alloc(128, 0)
      fnGetProp(id, propBuf)
      const h = propBuf.readInt32LE(0), w = propBuf.readInt32LE(4), c = propBuf.readInt32LE(8)
      console.log(`  ${w}x${h}, color=${c}`)
      fnClose(id)
      break
    }
  }

  app.quit()
})
