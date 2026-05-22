import React, { useEffect, useState } from 'react'
import { useAppStore } from './stores/appStore'
import { useCameraStore } from './stores/cameraStore'
import { useMountStore } from './stores/mountStore'
import { StatusDot } from './components/StatusDot'
import { LiveScreen } from './screens/LiveScreen'
import { GoToScreen } from './screens/GoToScreen'
import { CameraScreen } from './screens/CameraScreen'
import { FilesScreen } from './screens/FilesScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ErrorModal } from './components/ErrorModal'
import { SplashScreen } from './components/SplashScreen'
import { Card } from './components/Card'
import { Button } from './components/Button'

// SVG Icons
const SunIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="12" r="4"/>
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round"/>
  </svg>
)
const EclipseIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 32 32"
    fill="none"
    style={{ filter: 'drop-shadow(0 0 6px rgba(239,159,39,0.5))' }}
  >
    <defs>
      <linearGradient id="navSunGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFD27A" />
        <stop offset="50%" stopColor="#EF9F27" />
        <stop offset="100%" stopColor="#8A5410" />
      </linearGradient>
      <mask id="navEclipseMask">
        <rect width="32" height="32" fill="white" />
        <circle cx="26" cy="16" r="11" fill="black" />
      </mask>
    </defs>
    <circle cx="16" cy="16" r="13" fill="url(#navSunGrad)" mask="url(#navEclipseMask)" />
  </svg>
)
const TargetIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>
  </svg>
)
const CameraIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
    <circle cx="12" cy="13" r="4"/>
  </svg>
)
const GearIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>
)

const FolderIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
)

type Screen = 'live' | 'equipment' | 'files' | 'settings'

const navItems: { id: Screen; icon: React.FC; label: string }[] = [
  { id: 'live',      icon: SunIcon,    label: 'Directo' },
  { id: 'equipment', icon: TargetIcon, label: 'Equipo' },
  { id: 'files',     icon: FolderIcon, label: 'Archivos' },
  { id: 'settings',  icon: GearIcon,   label: 'Ajustes' },
]

export default function App() {
  const { activeScreen, setScreen, filterConfirmed, theme } = useAppStore()
  const { connected: cameraConnected } = useCameraStore()
  const { connected: mountConnected } = useMountStore()
  const [time, setTime] = useState(new Date())
  const [showSplash, setShowSplash] = useState(true)
  const [showEclipseDevModal, setShowEclipseDevModal] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [theme])

  const formatTime = (d: Date) => {
    return d.toLocaleTimeString('en-GB', { hour12: false }) + ' UTC' + (d.getTimezoneOffset() <= 0 ? '+' : '-') + Math.abs(d.getTimezoneOffset() / 60)
  }

  const screenMap: Record<Screen, React.ReactNode> = {
    live:      <LiveScreen />,
    equipment: (
      <div className="flex h-full w-full">
        <div className="flex-1 border-r border-zinc-200 dark:border-zinc-800">
          <GoToScreen />
        </div>
        <div className="flex-1">
          <CameraScreen />
        </div>
      </div>
    ),
    files:     <FilesScreen />,
    settings:  <SettingsScreen />,
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      
      {/* Title bar */}
      <div
        className="flex items-center justify-between h-8 bg-zinc-100 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex-shrink-0 relative"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div
          className="flex items-center pl-3 gap-2 pointer-events-none"
          style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
        >
          {/* Sol con "mordida" tipo eclipse (igual que en la web). */}
          <span
            className="relative w-4 h-4 inline-block"
            style={{ filter: 'drop-shadow(0 0 6px rgba(239,159,39,0.5))' }}
          >
            <svg viewBox="0 0 32 32" width="100%" height="100%" style={{ display: 'block' }}>
              <defs>
                <linearGradient id="titleSunGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFD27A" />
                  <stop offset="50%" stopColor="#EF9F27" />
                  <stop offset="100%" stopColor="#8A5410" />
                </linearGradient>
                <mask id="titleEclipseMask">
                  <rect width="32" height="32" fill="white" />
                  <circle cx="26" cy="16" r="11" fill="black" />
                </mask>
              </defs>
              <circle cx="16" cy="16" r="13" fill="url(#titleSunGrad)" mask="url(#titleEclipseMask)" />
            </svg>
          </span>
          <span
            className="text-[13px]"
            style={{ fontWeight: 600, letterSpacing: '-0.035em' }}
          >
            <span
              style={{
                background: 'linear-gradient(180deg, #FFB347 0%, #EF9F27 50%, #BA7517 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Helio
            </span>
            <span className="text-zinc-900 dark:text-zinc-100">cap</span>
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-mono uppercase tracking-wider text-amber-700 border border-amber-500/40 bg-amber-500/10 ml-1">
            v0.1 alpha
          </span>
        </div>

        <div className="flex items-center h-full gap-1 pr-1" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          {/* Minimizar */}
          <button
            onClick={() => (window as any).heliocap?.window?.minimize()}
            className="w-10 h-7 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-900/50 transition-all group rounded-sm"
            title="Minimizar"
          >
            <div className="w-3 h-[2px] bg-zinc-400 dark:bg-zinc-600 group-hover:bg-amber-500 group-hover:shadow-[0_0_8px_rgba(245,158,11,0.5)] transition-all" />
          </button>

          {/* Maximizar */}
          <button
            onClick={() => (window as any).heliocap?.window?.maximize()}
            className="w-10 h-7 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-900/50 transition-all group rounded-sm"
            title="Maximizar"
          >
            <div className="relative w-3 h-3 border border-zinc-400 dark:border-zinc-600 group-hover:border-amber-500 transition-all flex items-center justify-center">
              <div className="w-[2px] h-[2px] bg-zinc-400 dark:bg-zinc-600 group-hover:bg-amber-500 transition-all" />
            </div>
          </button>

          {/* Cerrar */}
          <button
            onClick={() => (window as any).heliocap?.window?.close()}
            className="w-10 h-7 flex items-center justify-center hover:bg-red-500/10 transition-all group rounded-sm"
            title="Cerrar"
          >
            <div className="relative w-3 h-3 flex items-center justify-center">
              <div className="absolute w-4 h-[1px] bg-zinc-400 dark:bg-zinc-600 group-hover:bg-red-500 rotate-45 transition-all" />
              <div className="absolute w-4 h-[1px] bg-zinc-400 dark:bg-zinc-600 group-hover:bg-red-500 -rotate-45 transition-all" />
            </div>
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <div
          className="flex flex-col items-center w-14 border-r border-zinc-200 dark:border-zinc-800 py-4 gap-2 flex-shrink-0 bg-zinc-100 dark:bg-zinc-950"
        >
          {navItems.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => setScreen(id)}
              title={label}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                activeScreen === id
                  ? 'bg-amber-600 text-black'
                  : 'text-zinc-500 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon />
            </button>
          ))}

          <div className="flex-1" />

          <button
            onClick={() => setShowEclipseDevModal(true)}
            title="Captura de eclipses"
            className="w-10 h-10 rounded-lg flex items-center justify-center transition-colors border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-sm hover:border-amber-500/60"
          >
            <EclipseIcon />
          </button>
        </div>

        {/* Screen content */}
        <div className="flex-1 min-w-0 overflow-hidden">
          {screenMap[activeScreen]}
        </div>
      </div>

      <ErrorModal />

      {showEclipseDevModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <Card className="max-w-md w-full shadow-2xl border-amber-500/40 bg-white dark:bg-zinc-900">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 text-amber-600 dark:text-amber-500">
                <EclipseIcon />
                <h2 className="text-xl font-bold">Captura de eclipses</h2>
              </div>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Esta función todavía está en desarrollo. Estará disponible en una próxima versión de Heliocap.
              </p>
              <Button
                label="Entendido"
                onClick={() => setShowEclipseDevModal(false)}
                variant="primary"
              />
            </div>
          </Card>
        </div>
      )}

      {/* Status bar */}
      <div className="flex items-center justify-between px-4 h-8 border-t border-zinc-200 dark:border-zinc-800 flex-shrink-0 bg-zinc-100 dark:bg-zinc-950">
        <div className="flex items-center gap-3">
          {/* Camera indicator */}
          <div className="flex items-center gap-1.5" title={cameraConnected ? 'Cámara conectada' : 'Cámara desconectada'}>
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{
                background: cameraConnected ? '#10B981' : '#A1A1AA',
                boxShadow: cameraConnected ? '0 0 6px rgba(16,185,129,0.6)' : 'none',
              }}
            />
            <span className="text-xs text-zinc-700 dark:text-zinc-300 font-mono">Cámara</span>
          </div>
          {/* Mount indicator */}
          <div className="flex items-center gap-1.5" title={mountConnected ? 'Montura conectada' : 'Montura desconectada'}>
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{
                background: mountConnected ? '#10B981' : '#A1A1AA',
                boxShadow: mountConnected ? '0 0 6px rgba(16,185,129,0.6)' : 'none',
              }}
            />
            <span className="text-xs text-zinc-700 dark:text-zinc-300 font-mono">Montura</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!filterConfirmed && (
            <span className="text-xs text-red-500 dark:text-red-400 font-mono animate-pulse">⚠ FILTRO SOLAR NO CONFIRMADO</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-700 font-mono">© Diego Álvarez</span>
          <span className="text-xs text-zinc-600 dark:text-zinc-400 font-mono">{formatTime(time)}</span>
        </div>
      </div>
    </div>
  )
}
