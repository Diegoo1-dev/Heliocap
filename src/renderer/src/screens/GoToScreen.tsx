import React, { useEffect, useState, useRef } from 'react'
import { useMountStore } from '../stores/mountStore'
import { useAppStore } from '../stores/appStore'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { Input } from '../components/Input'
import { StatusDot } from '../components/StatusDot'
import { Badge } from '../components/Badge'

const api = () => (window as any).heliocap

export const GoToScreen: React.FC = () => {
  const {
    connected, connecting, setConnected, setConnecting,
    setDevices, devices, coords, setCoords, slewing, setSlewing,
  } = useMountStore()
  const { setError: setGlobalError } = useAppStore()

  const [lat, setLat] = useState('40.4168')
  const [lon, setLon] = useState('-3.7038')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [showDrivers, setShowDrivers] = useState(false)
  const [diag, setDiag] = useState<any>(null)

  useEffect(() => {
    api()?.camera?.diagnostics().then(setDiag).catch(() => {})
  }, [])

  // Poll sun position + mount status every 2s
  useEffect(() => {
    const interval = setInterval(async () => {
      const c = await api()?.mount.coords().catch(() => null)
      if (c) {
        setCoords(c)
        if (typeof c.slewing === 'boolean') {
          setSlewing(c.slewing)
        }
      }
    }, 2000)
    return () => clearInterval(interval)
  }, [])

  const handleScan = async () => {
    setError(null)
    setConnecting(true)
    try {
      const list = await api().mount.list()
      setDevices(list)
      if (list.length === 0) {
        setError('No se han encontrado drivers de telescopio ASCOM.')
      } else {
        setShowDrivers(true)
      }
    } catch (e: any) {
      setError(`Error al escanear: ${e.message}`)
    }
    setConnecting(false)
  }

  const handleConnectDriver = async (driverId: string) => {
    setError(null)
    setInfo(null)
    setShowDrivers(false)
    setConnecting(true)
    try {
      const res = await api().mount.connect(driverId)
      if (res?.ok) {
        setConnected(driverId)
        setInfo(`Conectado: ${res.name ?? driverId}`)
      } else {
        const msg = 'Error al conectar driver ASCOM (Montura)'
        const details = res?.error ?? 'error desconocido'
        setError(`${msg}: ${details}`)
        setGlobalError(msg, details)
      }
    } catch (e: any) {
      setError(`Error de conexión: ${e.message}`)
      setGlobalError('Excepción en conexión ASCOM (Montura)', e.message)
    }
    setConnecting(false)
  }

  const handleChoose = async () => {
    setError(null)
    setConnecting(true)
    try {
      const res = await api().mount.choose()
      if (res?.ok && res.driverId) {
        await handleConnectDriver(res.driverId)
      } else if (res?.error && res.error !== 'User cancelled chooser') {
        setError(res.error)
      }
    } catch (e: any) {
      setError(`Error Chooser: ${e.message}`)
    }
    setConnecting(false)
  }

  const handleDisconnect = async () => {
    await api()?.mount.disconnect()
    setConnected(null)
    setInfo(null)
    setError(null)
    setDevices([])
  }

  const handleGoTo = async () => {
    setError(null)
    setInfo(null)
    setSlewing(true)
    await api().mount.setLocation(parseFloat(lat), parseFloat(lon))
    const res = await api().mount.gotoSun()
    if (res?.ok) {
      setInfo('Alineando al Sol — tasa de seguimiento solar activada.')
    } else {
      setSlewing(false)
      setError(res?.error ?? 'GoTo fallido')
    }
  }

  const handleHome = async () => {
    setError(null)
    setInfo(null)
    setSlewing(true)
    const res = await api().mount.home()
    if (res?.ok) {
      setInfo('Moviendo a posición Home/Park...')
    } else {
      setSlewing(false)
      setError(res?.error ?? 'Home fallido')
    }
  }

  const handleAbort = async () => {
    await api()?.mount.abort()
    setSlewing(false)
  }

  const handleGeolocate = () => {
    navigator.geolocation.getCurrentPosition(
      pos => { setLat(pos.coords.latitude.toFixed(4)); setLon(pos.coords.longitude.toFixed(4)) },
      () => setError('Geolocalización no disponible')
    )
  }

  const formatRA = (ra: number) => {
    const h = Math.floor(ra), m = Math.floor((ra - h) * 60)
    const s = ((ra - h) * 3600 - m * 60).toFixed(1)
    return `${String(h).padStart(2,'0')}h ${String(m).padStart(2,'0')}m ${s}s`
  }
  const formatDec = (dec: number) => {
    const sign = dec >= 0 ? '+' : '-', d = Math.abs(dec)
    const deg = Math.floor(d), m = Math.floor((d - deg) * 60)
    const s = ((d - deg) * 3600 - m * 60).toFixed(0)
    return `${sign}${String(deg).padStart(2,'0')}° ${String(m).padStart(2,'0')}' ${String(s).padStart(2,'0')}"`
  }

  return (
    <div className="flex h-full overflow-y-auto bg-zinc-50 dark:bg-zinc-950">
      <div className="flex-1 flex items-start justify-center p-8">
        <div className="flex flex-col gap-5 w-full max-w-lg">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-1">Montura</h1>
          </div>

          {diag && !diag.chooserOk && (
            <Card>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Estado ASCOM</span>
                <div className="grid grid-cols-2 gap-1 text-xs font-mono">
                  <span className="text-zinc-600">ASCOM Platform</span>
                  <span className={diag.ascomPlatform ? 'text-teal-400' : 'text-red-400'}>{diag.ascomPlatform ? '✓ Encontrado' : '✗ No instalado'}</span>
                  <span className="text-zinc-600">Chooser COM</span>
                  <span className={diag.chooserOk ? 'text-teal-400' : 'text-red-400'}>{diag.chooserOk ? '✓ OK' : '✗ No disponible'}</span>
                </div>
                {!diag.ascomPlatform && (
                  <p className="text-xs text-amber-400">Instala ASCOM Platform 7 desde <span className="text-zinc-600 dark:text-zinc-300">ascom-standards.org</span> y el driver de tu montura.</p>
                )}
              </div>
            </Card>
          )}

          <Card>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Montura ASCOM</span>
                <StatusDot
                  label={connected ? (devices[0]?.name ?? 'Conectada') : 'Sin conectar'}
                  status={connected ? 'ok' : 'idle'}
                />
              </div>

              {!connected && (
                <div className="flex gap-2">
                  <Button label="Escanear drivers" onClick={handleScan} loading={connecting} variant="primary" size="sm" className="flex-1" />
                  <Button label="ASCOM Chooser…" onClick={handleChoose} variant="secondary" size="sm" className="flex-1" />
                </div>
              )}

              {showDrivers && devices.length > 0 && (
                <div className="flex flex-col gap-1 bg-zinc-100 dark:bg-zinc-950 rounded border border-zinc-200 dark:border-zinc-800 p-2">
                  <span className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">Selecciona un driver ({devices.length}):</span>
                  <div className="flex flex-col gap-1 overflow-y-auto max-h-64">
                  {devices.map(d => (
                    <button
                      key={d.id}
                      onClick={() => handleConnectDriver(d.id)}
                      className="text-left text-sm text-zinc-900 dark:text-zinc-200 font-mono px-3 py-2 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none"
                    >
                      <span className="text-amber-600 dark:text-amber-400">{d.name || d.id}</span>
                      <span className="text-zinc-500 dark:text-zinc-600 text-xs block">{d.id}</span>
                    </button>
                  ))}
                  </div>
                  <Button label="Cancelar" onClick={() => setShowDrivers(false)} variant="ghost" size="sm" />
                </div>
              )}

              {connected && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge label={devices[0]?.id ?? 'ASCOM'} variant="teal" />
                    {coords?.slewing && <Badge label="MOVIENDO" variant="amber" />}
                    {coords?.tracking && <Badge label="SEGUIMIENTO" variant="teal" />}
                  </div>
                  <Button label="Desconectar" onClick={handleDisconnect} variant="ghost" size="sm" />
                </div>
              )}
            </div>
          </Card>

          {error && (
            <div className="text-sm text-red-400 font-mono bg-red-950 border border-red-800 rounded px-3 py-2 whitespace-pre-wrap">
              {error}
            </div>
          )}
          {info && (
            <div className="text-sm text-teal-400 font-mono bg-teal-950 border border-teal-800 rounded px-3 py-2">
              {info}
            </div>
          )}

          <Card>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Ubicación</span>
                <Button label="GPS" onClick={handleGeolocate} variant="ghost" size="sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Latitud" value={lat} onChange={setLat} unit="°" />
                <Input label="Longitud" value={lon} onChange={setLon} unit="°" />
              </div>
            </div>
          </Card>

          {coords && (
            <Card accent>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">RA (Sol)</div>
                  <div className="text-sm font-mono text-teal-600 dark:text-teal-400">{formatRA(coords.ra)}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">DEC (Sol)</div>
                  <div className="text-sm font-mono text-teal-600 dark:text-teal-400">{formatDec(coords.dec)}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">Altitud</div>
                  <div className={`text-sm font-mono ${coords.altitude < 15 ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-400'}`}>
                    {coords.altitude.toFixed(2)}°
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">Azimut</div>
                  <div className="text-sm font-mono text-teal-600 dark:text-teal-400">{coords.azimuth.toFixed(2)}°</div>
                </div>
                {typeof coords.mountRa === 'number' && (
                  <>
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">RA (montura)</div>
                      <div className="text-sm font-mono text-blue-600 dark:text-blue-400">{formatRA(coords.mountRa)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-600 font-mono mb-1">DEC (montura)</div>
                      <div className="text-sm font-mono text-blue-600 dark:text-blue-400">{formatDec(coords.mountDec || 0)}</div>
                    </div>
                  </>
                )}
              </div>
              {coords.altitude < 15 && (
                <div className="mt-3 text-xs text-red-600 dark:text-red-400 font-mono">⚠ Sol por debajo del mínimo (15°)</div>
              )}
            </Card>
          )}

          <div className="flex gap-3">
            <Button
              label={slewing ? 'Apuntando...' : 'GoTo Sol'}
              onClick={handleGoTo}
              loading={slewing}
              disabled={!connected || (coords?.altitude ?? 0) < 15 || slewing}
              size="lg"
              className="flex-1"
            />
            <Button
              label="Home"
              onClick={handleHome}
              disabled={!connected || slewing}
              variant="secondary"
              size="lg"
              className="px-6"
            />
            {slewing && (
              <Button label="Stop" onClick={handleAbort} variant="danger" size="lg" className="px-6" />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
