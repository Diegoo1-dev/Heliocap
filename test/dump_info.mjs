import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import path from 'path'

const require = createRequire(import.meta.url)
const koffi = require('../node_modules/koffi/index.js')
const DLL_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '../resources/SVBCameraSDK.dll')
const lib = koffi.load(DLL_PATH)

const fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])

const n = fnGetNum()
console.log(`Cameras: ${n}`)
if (n > 0) {
    const buf = Buffer.alloc(256, 0)
    fnGetInfo(buf, 0)
    console.log("Buffer dump:")
    for (let i = 0; i < 8; i++) {
        let hex = buf.subarray(i * 32, (i + 1) * 32).toString('hex')
        console.log(`[${(i * 32).toString().padStart(3, '0')}] ${hex}`)
    }
}
