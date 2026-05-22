import React, { useState, useEffect } from 'react'
import { useCameraStore, CameraDevice } from '../stores/cameraStore'
import { useAppStore } from '../stores/appStore'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Badge } from '../components/Badge'
import { StatusDot } from '../components/StatusDot'

const api = () => (window as any).heliocap

export const CameraScreen: React.FC = () => {
  const { connected, connecting, connectedId, cameraType, setConnected, setConnecting, setDevices, devices } = useCameraStore()
  const { setError: setGlobalError } = useAppStore()
  
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [ascomDrivers, setAscomDrivers] = useState<CameraDevice[]>([])
  const [dsDevices, setDsDevices] = useState<CameraDevice[]>([])
  const [showAscom, setShowAscom] = useState(false)
  const [showDs, setShowDs] = useState(false)
  const [diag, setDiag] = useState<any>(null)
  const [cameraInfo, setCameraInfo] = useState<any>(null)
  const permStreamRef = React.useRef<MediaStream | null>(null)
  const [svbCameras, setSvbCameras] = useState<any[]>([])
  const [showSvb, setShowSvb] = useState(false)
  const [svbAvailable, setSvbAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    api()?.camera?.diagnostics().then(setDiag).catch(() => {})
    api()?.svb.available().then((r: any) => setSvbAvailable(r?.ok ?? false)).catch(() => setSvbAvailable(false))
  }, [])

  const handleScanDirectShow = async () => {
    setError(null)
    setConnecting(true)
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ video: true })
      permStreamRef.current = tmp
      const all = await navigator.mediaDevices.enumerateDevices()
      const cams = all
        .filter(d => d.kind === 'videoinput')
        .map(d => ({ id: d.deviceId, name: d.label || `Cámara ${d.deviceId.slice(0, 8)}`, type: 'directshow' as const }))
      setDsDevices(cams)
      if (cams.length === 0) {
        tmp.getTracks().forEach(t => t.stop())
        permStreamRef.current = null
        setError('No se encontraron cámaras USB/DirectShow.')
      } else {
        setShowDs(true)
      }
    } catch (e: any) {
      setError(`Error al escanear USB: ${e.message}`)
    }
    setConnecting(false)
  }

  const handleConnectDs = async (device: CameraDevice) => {
    setError(null)
    setShowDs(false)
    setConnecting(true)
    const perm = permStreamRef.current
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: device.id } } })
      perm?.getTracks().forEach(t => t.stop())
      permStreamRef.current = null
      const track = stream.getVideoTracks()[0]
      const settings = track.getSettings()
      setDevices([{ ...device, name: track.label || device.name }])
      setConnected(device.id, 'directshow', stream)
      setInfo(`Conectada: ${track.label || device.name}`)
      setCameraInfo({ name: track.label || device.name, width: settings.width, height: settings.height, type: 'DirectShow/USB' })
    } catch (e: any) {
      const msg = `No se puede abrir la cámara "${device.name}"`
      setError(msg)
      setGlobalError(msg, e.message)
    }
    setConnecting(false)
  }

  const handleScanAscom = async () => {
    setError(null)
    setConnecting(true)
    try {
      const list = await api().camera.list()
      setAscomDrivers(list.map((d: any) => ({ ...d, type: 'ascom' as const })))
      if (list.length === 0) setError('No se encontraron drivers ASCOM.')
      else setShowAscom(true)
    } catch (e: any) { setError(`Error ASCOM: ${e.message}`) }
    setConnecting(false)
  }

  const handleAscomChooser = async () => {
    setError(null)
    setConnecting(true)
    try {
      const res = await api().camera.choose()
      if (res?.ok && res.driverId) await handleConnectAscom(res.driverId, res.driverId)
      else if (res?.error && res.error !== 'User cancelled chooser') setError(res.error)
    } catch (e: any) { setError(`Chooser error: ${e.message}`) }
    setConnecting(false)
  }

  const handleConnectAscom = async (driverId: string, name: string) => {
    setError(null)
    setShowAscom(false)
    setConnecting(true)
    try {
      const res = await api().camera.connect(driverId)
      if (res?.ok) {
        setDevices([{ id: driverId, name: res.name ?? name, type: 'ascom' }])
        setConnected(driverId, 'ascom', null)
        setCameraInfo(res)
        setInfo(`Conectada: ${res.name ?? driverId}`)
      } else {
        const msg = 'Error al conectar driver ASCOM'
        setError(msg)
        setGlobalError(msg, res?.error ?? 'Fallo desconocido')
      }
    } catch (e: any) {
      setGlobalError('Excepción en conexión ASCOM', e.message)
    }
    setConnecting(false)
  }

  const handleScanSvb = async () => {
    setError(null)
    setConnecting(true)
    try {
      const res = await api().svb.list()
      if (!res.ok) setError(`Error SDK: ${res.error}`)
      else if (res.cameras.length === 0) setError('No se encontró ninguna cámara SVBony.')
      else { setSvbCameras(res.cameras); setShowSvb(true) }
    } catch (e: any) { setError(`Error: ${e.message}`) }
    setConnecting(false)
  }

  const handleConnectSvb = async (cam: any) => {
    setError(null)
    setShowSvb(false)
    setConnecting(true)
    try {
      const res = await api().svb.connect(cam.cameraId, cam.scanIndex ?? 0)
      if (!res.ok) {
        const msg = 'Error al conectar cámara SVBony'
        setError(msg)
        setGlobalError(msg, res.error)
      } else {
        setDevices([{ id: String(cam.cameraId), name: cam.friendlyName, type: 'svbony' }])
        setConnected(String(cam.cameraId), 'svbony', null, {
          cameraId: cam.cameraId, width: res.width, height: res.height, maxWidth: res.maxWidth, maxHeight: res.maxHeight, isColor: res.isColor
        })
        setCameraInfo({ name: cam.friendlyName, type: 'SVBony SDK', width: res.width, height: res.height })
        setInfo(`Conectada: ${cam.friendlyName}`)
      }
    } catch (e: any) { setGlobalError('Excepción en conexión SVBony', e.message) }
    setConnecting(false)
  }

  const handleDisconnect = async () => {
    if (cameraType === 'directshow') {
      const { stream } = useCameraStore.getState()
      stream?.getTracks().forEach(t => t.stop())
    } else if (cameraType === 'svbony') {
      await api()?.svb.stopPreview(); await api()?.svb.disconnect()
    } else {
      await api()?.camera.stopPreview(); await api()?.camera.disconnect()
    }
    setConnected(null, null, null)
    setCameraInfo(null); setInfo(null); setError(null); setDevices([])
  }

  const connectedDevice = devices.find(d => d.id === connectedId)

  return (
    <div className="flex h-full overflow-y-auto bg-zinc-50 dark:bg-zinc-950">
      <div className="flex-1 flex items-start justify-center p-8">
        <div className="flex flex-col gap-5 w-full max-w-lg">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-1">Cámara</h1>
          </div>

          {connected && (
            <Card accent>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <StatusDot label={connectedDevice?.name ?? connectedId ?? ''} status="ok" />
                  <Badge label={cameraType === 'ascom' ? 'ASCOM' : cameraType === 'svbony' ? 'SVBony SDK' : 'USB'} variant={cameraType === 'ascom' ? 'blue' : 'teal'} />
                </div>
                <Button label="Desconectar" onClick={handleDisconnect} variant="ghost" size="sm" />
              </div>
            </Card>
          )}

          {error && <div className="text-sm text-red-400 font-mono bg-red-950 border border-red-800 rounded px-3 py-2">{error}</div>}
          {info && <div className="text-sm text-teal-400 font-mono bg-teal-950 border border-teal-800 rounded px-3 py-2">{info}</div>}

          {!connected && (
            <>
              <Card>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-amber-500 font-mono uppercase">SVBony SDK</span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Cámaras SVBony via SDK nativo</p>
                    </div>
                    <Badge label="Recomendado" variant="teal" />
                  </div>
                  <Button label="Escanear cámaras SVBony" onClick={handleScanSvb} loading={connecting} variant="primary" size="sm" />
                  {showSvb && svbCameras.length > 0 && (
                    <div className="flex flex-col gap-1 bg-zinc-100 dark:bg-zinc-950 rounded border border-zinc-200 dark:border-zinc-800 p-2">
                      {svbCameras.map((c: any) => (
                        <button key={c.cameraId} onClick={() => handleConnectSvb(c)} className="text-left px-3 py-2 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors">
                          <span className="text-sm text-amber-600 dark:text-amber-400 font-mono block">{c.friendlyName}</span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-600 font-mono">ID {c.cameraId}</span>
                        </button>
                      ))}
                      <Button label="Cancelar" onClick={() => setShowSvb(false)} variant="ghost" size="sm" />
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-amber-500 font-mono uppercase">USB / DirectShow</span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Webcams y cámaras UVC estándar</p>
                    </div>
                  </div>
                  <Button label="Escanear cámaras USB" onClick={handleScanDirectShow} loading={connecting} variant="primary" size="sm" />
                  {showDs && dsDevices.length > 0 && (
                    <div className="flex flex-col gap-1 bg-zinc-100 dark:bg-zinc-950 rounded border border-zinc-200 dark:border-zinc-800 p-2">
                      {dsDevices.map(d => (
                        <button key={d.id} onClick={() => handleConnectDs(d)} className="text-left px-3 py-2 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors">
                          <span className="text-sm text-amber-600 dark:text-amber-400 font-mono">{d.name}</span>
                        </button>
                      ))}
                      <Button label="Cancelar" onClick={() => setShowDs(false)} variant="ghost" size="sm" />
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <div className="flex flex-col gap-3">
                  <div>
                    <span className="text-xs font-bold text-amber-500 font-mono uppercase">ASCOM</span>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">ZWO ASI, QHY y drivers ASCOM</p>
                  </div>
                  <div className="flex gap-2">
                    <Button label="Escanear drivers" onClick={handleScanAscom} loading={connecting} variant="secondary" size="sm" className="flex-1" />
                    <Button label="ASCOM Chooser…" onClick={handleAscomChooser} variant="ghost" size="sm" className="flex-1" />
                  </div>
                  {showAscom && ascomDrivers.length > 0 && (
                    <div className="flex flex-col gap-1 bg-zinc-100 dark:bg-zinc-950 rounded border border-zinc-200 dark:border-zinc-800 p-2">
                      {ascomDrivers.map(d => (
                        <button key={d.id} onClick={() => handleConnectAscom(d.id, d.name)} className="text-left px-3 py-2 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors">
                          <span className="text-sm text-amber-600 dark:text-amber-400 font-mono block">{d.name}</span>
                        </button>
                      ))}
                      <Button label="Cancelar" onClick={() => setShowAscom(false)} variant="ghost" size="sm" />
                    </div>
                  )}
                </div>
              </Card>
            </>
          )}

          {cameraInfo && (
            <Card>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Info</span>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries({
                    Nombre: cameraInfo.name,
                    Tipo: cameraInfo.type ?? (cameraType === 'ascom' ? 'ASCOM' : 'DirectShow'),
                    Resolución: cameraInfo.width ? `${cameraInfo.width}×${cameraInfo.height}` : 'N/A',
                  }).map(([k, v]) => (
                    <div key={k} className="bg-zinc-100 dark:bg-zinc-950 rounded p-2 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono">{k}</div>
                      <div className="text-sm font-mono text-zinc-900 dark:text-zinc-200 truncate">{String(v)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
