const { app, ipcMain } = require('electron')

app.whenReady().then(async () => {
    // Load the modified svb-camera module
    require('ts-node/register')
    const { registerSvbCameraHandlers } = require('./src/main/ipc/svb-camera.ts')
    registerSvbCameraHandlers()

    console.log("Handlers registered! Testing svb:connect...")
    // Simulate IPC call
    const res = await ipcMain.handlers['svb:connect'](null, 1, 0)
    console.log("Connect result:", res)
    app.quit()
})
