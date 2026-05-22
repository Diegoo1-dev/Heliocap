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

function testMatrix() {
    for (const openArg of [0, 1, 4865]) {
        for (const propArg of [0, 1, 4865]) {
            const retOpen = fnOpen(openArg)
            const propBuf = Buffer.alloc(128, 0)
            const retProp = fnGetProp(propArg, propBuf)
            console.log(`Open(${openArg})=${retOpen}, Prop(${propArg})=${retProp}`)
            if (retProp === 0) {
                console.log(`   SUCCESS with openArg=${openArg}, propArg=${propArg}`)
            }
            fnClose(openArg)
            fnClose(propArg)
        }
    }
}
testMatrix()
