const { app, BrowserWindow } = require('electron')
const path = require('path')

app.whenReady().then(() => {
    const win = new BrowserWindow({ width: 400, height: 400 })
    win.show() // ensure it's visible and gets focus

    // Wait a bit to ensure windows message loop has processed the window creation
    setTimeout(() => {
        const koffi = require('../node_modules/koffi/index.js')
        const DLL_PATH = path.join(__dirname, '../resources/SVBCameraSDK.dll')
        const k32 = koffi.load('kernel32.dll')
        const user32 = koffi.load('user32.dll')

        const fnGetLastErr = k32.func('GetLastError', 'uint32', [])
        const fnGetForeground = user32.func('GetForegroundWindow', 'void *', [])

        console.log('\n=== SVBony Electron Test ===')

        // Check if we have a foreground window
        const fw = fnGetForeground()
        console.log(`GetForegroundWindow = ${fw ? 'valid handle' : 'null (no GUI)'}`)

        const lib = koffi.load(DLL_PATH)
        const fnGetNum = lib.func('SVBGetNumOfConnectedCameras', 'int', [])
        const fnGetInfo = lib.func('SVBGetCameraInfo', 'int', ['void *', 'int'])
        const fnOpen = lib.func('SVBOpenCamera', 'int', ['int'])
        const fnClose = lib.func('SVBCloseCamera', 'int', ['int'])

        const n = fnGetNum()
        console.log(`SVBGetNumOfConnectedCameras = ${n}`)
        if (n === 0) { console.log('No cameras!'); app.quit(); return }

        const buf = Buffer.alloc(104, 0)
        fnGetInfo(buf, 0)
        const cameraId = buf.readInt32LE(100)
        console.log(`Camera info says CameraID = ${cameraId}`)

        console.log('\nAttempting SVBOpenCamera loops...')
        for (const testId of [0, 1, cameraId, 10, 4865]) {
            const ret = fnOpen(testId)
            const winErr = fnGetLastErr()
            console.log(`SVBOpenCamera(${testId}) = ${ret} (${ret === 0 ? 'SUCCESS!' : 'fail'}), GetLastError=${winErr}`)
            if (ret === 0) fnClose(testId)
        }

        app.quit()
    }, 1000)
})
