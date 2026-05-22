const { createRequire } = require('module')
const path = require('path')

const koffi = require('../node_modules/koffi/index.js')
const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')

const lib = koffi.load(DLL_PATH)
const k32 = koffi.load('kernel32.dll')
const fnGetLastErr = k32.func('GetLastError', 'uint32', [])

const fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose = lib.func('SVBCloseCamera', 'int', ['int'])
const fnGetProp = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])

const n = fnGetNum()
console.log(`Cameras: ${n}`)
if (n > 0) {
    const buf = Buffer.alloc(256, 0)
    fnGetInfo(buf, 0)
    const cid = buf.readInt32LE(100)
    const devId = buf.readInt32LE(96)
    console.log(`Reported CameraID=${cid}, DeviceID=${devId}`)

    for (const id of [0, 1, cid, devId]) {
        const ret = fnOpen(id)
        const err = fnGetLastErr()
        console.log(`SVBOpenCamera(${id}) = ${ret}, GetLastError=${err}`)

        // Also try properties
        const pbuf = Buffer.alloc(128, 0)
        const pret = fnGetProp(id, pbuf)
        console.log(`  SVBGetCameraProperty(${id}) = ${pret}`)

        fnClose(id)
    }
}
