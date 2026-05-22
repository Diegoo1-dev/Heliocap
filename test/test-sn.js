const { createRequire } = require('module')
const path = require('path')

const koffi = require('../node_modules/koffi/index.js')
const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')

const lib = koffi.load(DLL_PATH)
const fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen = lib.func('SVBOpenCamera', 'int', ['int'])
const fnGetSN = lib.func('SVBGetSerialNumber', 'int', ['int', 'void*'])

const n = fnGetNum()
if (n > 0) {
    const buf = Buffer.alloc(256, 0)
    fnGetInfo(buf, 0)
    const cid = buf.readInt32LE(100)

    const snBuf = Buffer.alloc(64, 0)
    const pret = fnGetSN(cid, snBuf)
    console.log(`SVBGetSerialNumber(${cid}) returned ${pret}`)

    const ret = fnOpen(cid)
    console.log(`SVBOpenCamera(${cid}) returned ${ret}`)
}
