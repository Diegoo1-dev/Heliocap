import { ipcMain } from 'electron'
import { call } from '../ascom-ps'
import { getSunCoords } from '../goto/solar'

const MIN_ALTITUDE = 15
let latitude  = 40.4168
let longitude = -3.7038

export function registerMountHandlers() {
  ipcMain.handle('mount:choose', async () => {
    try { return await call('mount:choose') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:list', async () => {
    try {
      const res = await call('mount:list')
      return res.devices ?? []
    } catch (e: any) {
      console.error('mount:list error', e.message)
      return []
    }
  })

  ipcMain.handle('mount:connect', async (_e, driverId: string) => {
    try {
      return await call('mount:connect', { driverId })
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  ipcMain.handle('mount:disconnect', async () => {
    try { return await call('mount:disconnect') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:gotoSun', async () => {
    const coords = getSunCoords(latitude, longitude)
    if (coords.altitude < MIN_ALTITUDE) {
      return {
        ok: false,
        error: `Sun altitude ${coords.altitude.toFixed(1)}° is below minimum ${MIN_ALTITUDE}°`,
      }
    }
    try {
      return await call('mount:gotoSun', { ra: coords.ra, dec: coords.dec })
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  })

  ipcMain.handle('mount:abort', async () => {
    try { return await call('mount:abort') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:home', async () => {
    try { return await call('mount:home') }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:setTracking', async (_e, mode: string) => {
    try { return await call('mount:setTracking', { mode }) }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:status', async () => {
    try { return await call('mount:status') }
    catch { return { connected: false } }
  })

  ipcMain.handle('mount:coords', async () => {
    const solar = getSunCoords(latitude, longitude)
    try {
      const status = await call('mount:status')
      return { ...solar, ...status }
    } catch {
      return solar
    }
  })

  ipcMain.handle('mount:move', async (_e, axis: number, rate: number) => {
    try { return await call('mount:move', { axis, rate }) }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:pulseGuide', async (_e, direction: number, duration: number) => {
    try { return await call('mount:pulseGuide', { direction, duration }) }
    catch (e: any) { return { ok: false, error: e.message } }
  })

  ipcMain.handle('mount:setLocation', async (_e, lat: number, lon: number) => {
    latitude  = lat
    longitude = lon
    return { ok: true }
  })
}
