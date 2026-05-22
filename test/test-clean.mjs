import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const koffi = require('../node_modules/koffi/index.js')
const DLL_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '../resources/SVBCameraSDK.dll')

const lib = koffi.load(DLL_PATH)
const fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
const fnOpen = lib.func('SVBOpenCamera', 'int', ['int'])
const fnClose = lib.func('SVBCloseCamera', 'int', ['int'])
const fnGetProp = lib.func('SVBGetCameraProperty', 'int', ['int', 'void *'])

const n = fnGetNum()
if (n > 0) {
    const buf = Buffer.alloc(256, 0)
    fnGetInfo(buf, 0)
    const cid = buf.readInt32LE(100)

    const ret = fnOpen(cid)
    console.log(`SVBOpenCamera(${cid}) returned ${ret}`)

    // Try to get properties ANYWAY
    const propBuf = Buffer.alloc(256, 0)
    const pret = fnGetProp(cid, propBuf)
    const maxW = propBuf.readInt32LE(4)
    const maxH = propBuf.readInt32LE(0)
    const isColor = propBuf.readInt32LE(8)
    console.log(`SVBGetCameraProperty(${cid}) returned ${pret}`)
    console.log(`Properties: maxW=${maxW}, maxH=${maxH}, isColor=${isColor}`)

    fnClose(cid)
}
