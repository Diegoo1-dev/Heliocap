import React, { useEffect, useState } from 'react'

export const SplashScreen: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [fading, setFading] = useState(false)

  useEffect(() => {
    // Avisa al proceso principal que el splash YA ha pintado su primer frame,
    // para que muestre la BrowserWindow exactamente en ese instante y no
    // antes (lo que produciría un flash blanco). Doble rAF garantiza que el
    // commit del primer frame se ha enviado al compositor.
    let raf1 = 0, raf2 = 0
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        try {
          ;(window as any).heliocap?.app?.ready?.()
        } catch {
          /* ignore */
        }
      })
    })

    // Inicia el desvanecimiento de salida a los 1700ms
    const t1 = setTimeout(() => setFading(true), 1700)
    // Llama al callback de finalización a los 2000ms (2 s en total)
    const t2 = setTimeout(() => onComplete(), 2000)
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [])

  return (
    <div className={`fixed inset-0 z-[200] flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 pointer-events-none transition-opacity duration-300 ease-out ${fading ? 'opacity-0' : 'opacity-100'}`}>
      <style>{`
        @keyframes splash-glow {
          0%   { transform: scale(0.6); opacity: 0; }
          55%  { transform: scale(1.05); opacity: 1; }
          100% { transform: scale(1.25); opacity: 0.9; }
        }
        @keyframes splash-glow-pulse {
          0%, 100% { transform: scale(1); opacity: 0.85; }
          50%      { transform: scale(1.08); opacity: 1; }
        }
        @keyframes splash-sun {
          0%   { transform: scale(0); opacity: 0; }
          60%  { transform: scale(1.15); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes splash-text-helio {
          0%   { transform: translateX(-24px) scale(0.96); opacity: 0; filter: blur(10px); }
          100% { transform: translateX(0) scale(1); opacity: 1; filter: blur(0); }
        }
        @keyframes splash-text-cap {
          0%   { transform: translateX(24px) scale(0.96); opacity: 0; filter: blur(10px); }
          100% { transform: translateX(0) scale(1); opacity: 1; filter: blur(0); }
        }
        @keyframes splash-container {
          0%   { transform: scale(0.92) translateY(12px); }
          60%  { transform: scale(1.02) translateY(-2px); }
          100% { transform: scale(1) translateY(0); }
        }
        @keyframes splash-reflect {
          0%   { transform: scaleX(0.4); opacity: 0; }
          100% { transform: scaleX(1); opacity: 1; }
        }
        .splash-helio-text {
          background: linear-gradient(180deg, #FFB347 0%, #EF9F27 50%, #BA7517 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          -webkit-text-fill-color: transparent;
        }
      `}</style>

      {/* Resplandor radial de fondo: aparece y luego pulsa suavemente */}
      <div
        className="absolute w-[400px] h-[400px] bg-amber-500/25 dark:bg-amber-600/15 rounded-full blur-3xl"
        style={{ animation: 'splash-glow 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) forwards, splash-glow-pulse 1.6s ease-in-out 0.8s infinite' }}
      />

      {/* Contenedor principal del logo */}
      <div
        className="relative flex items-center gap-4"
        style={{ animation: 'splash-container 1s cubic-bezier(0.2, 0.9, 0.25, 1.1) forwards', fontFamily: 'Inter, system-ui, sans-serif' }}
      >
        {/* Sol con "mordida" tipo eclipse (igual que en la web): degradado
            lineal diagonal y un círculo recortado en la esquina inferior
            derecha que produce la forma de luna creciente. */}
        <span
          className="relative w-14 h-14 inline-block"
          style={{
            animation: 'splash-sun 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s both',
            filter: 'drop-shadow(0 0 16px rgba(239,159,39,0.55)) drop-shadow(0 0 32px rgba(239,159,39,0.22))',
          }}
        >
          <svg viewBox="0 0 32 32" width="100%" height="100%" style={{ display: 'block' }}>
            <defs>
              <linearGradient id="splashSunGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFD27A" />
                <stop offset="50%" stopColor="#EF9F27" />
                <stop offset="100%" stopColor="#8A5410" />
              </linearGradient>
              <mask id="splashEclipseMask">
                <rect width="32" height="32" fill="white" />
                <circle cx="26" cy="16" r="11" fill="black" />
              </mask>
            </defs>
            <circle cx="16" cy="16" r="13" fill="url(#splashSunGrad)" mask="url(#splashEclipseMask)" />
          </svg>
        </span>


        <h1
          className="relative text-7xl flex items-center"
          style={{ fontWeight: 600, letterSpacing: '-0.035em' }}
        >
          <span
            className="splash-helio-text"
            style={{ animation: 'splash-text-helio 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) 0.2s both' }}
          >
            Helio
          </span>
          <span
            className="text-zinc-900 dark:text-zinc-100"
            style={{ animation: 'splash-text-cap 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) 0.32s both' }}
          >
            cap
          </span>
        </h1>

        {/* Reflejo inferior */}
        <div
          className="absolute -bottom-8 left-0 right-0 h-8 bg-gradient-to-t from-transparent to-amber-500/30 blur-xl origin-center"
          style={{ animation: 'splash-reflect 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) 0.4s both' }}
        />
      </div>
    </div>
  )
}
