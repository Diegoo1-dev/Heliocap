import React from 'react'
import { useAppStore } from '../stores/appStore'

export const SettingsScreen: React.FC = () => {
  const { 
    theme, setTheme, 
    autoGenerateMp4, setAutoGenerateMp4, 
    autoGenerateSer, setAutoGenerateSer,
    experimentalFeatures, setExperimentalFeatures
  } = useAppStore()

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950 p-8 overflow-y-auto">
      <div className="max-w-2xl w-full mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-8 font-sans">Ajustes</h1>

        <div className="flex flex-col gap-8">
          {/* Formatos de Captura */}
          <section className="flex flex-col gap-4">
            <h2 className="text-xs font-bold text-amber-600 dark:text-amber-500 font-mono uppercase tracking-wider">Formatos de Captura</h2>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 flex flex-col gap-5 shadow-sm">
              <label className="flex items-start gap-4 cursor-pointer group">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input 
                    type="checkbox" 
                    className="peer sr-only" 
                    checked={autoGenerateMp4}
                    onChange={(e) => setAutoGenerateMp4(e.target.checked)}
                  />
                  <div className="w-5 h-5 border-2 border-zinc-300 dark:border-zinc-700 rounded transition-colors peer-checked:bg-amber-500 peer-checked:border-amber-500 group-hover:border-amber-500"></div>
                  <svg className="absolute w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-500 transition-colors">Generar archivo .mp4</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">Crea un archivo de vídeo comprimido H.264 tras la captura, ideal para compartir rápidamente o visualizar resultados.</span>
                </div>
              </label>

              <div className="h-px w-full bg-zinc-100 dark:bg-zinc-800/50"></div>

              <label className="flex items-start gap-4 cursor-pointer group">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input 
                    type="checkbox" 
                    className="peer sr-only" 
                    checked={autoGenerateSer}
                    onChange={(e) => setAutoGenerateSer(e.target.checked)}
                  />
                  <div className="w-5 h-5 border-2 border-zinc-300 dark:border-zinc-700 rounded transition-colors peer-checked:bg-amber-500 peer-checked:border-amber-500 group-hover:border-amber-500"></div>
                  <svg className="absolute w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-500 transition-colors">Generar archivo .ser</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">Guarda un archivo de vídeo raw sin compresión (estándar astronómico) para procesado posterior con software de terceros como AutoStakkert.</span>
                </div>
              </label>
            </div>
          </section>

          {/* Opciones Avanzadas */}
          <section className="flex flex-col gap-4">
            <h2 className="text-xs font-bold text-amber-600 dark:text-amber-500 font-mono uppercase tracking-wider">Opciones Avanzadas</h2>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 flex flex-col gap-5 shadow-sm">
              <label className="flex items-start gap-4 cursor-pointer group">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input 
                    type="checkbox" 
                    className="peer sr-only" 
                    checked={experimentalFeatures}
                    onChange={(e) => setExperimentalFeatures(e.target.checked)}
                  />
                  <div className="w-5 h-5 border-2 border-zinc-300 dark:border-zinc-700 rounded transition-colors peer-checked:bg-amber-500 peer-checked:border-amber-500 group-hover:border-amber-500"></div>
                  <svg className="absolute w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-500 transition-colors">Activar funciones experimentales</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">Habilita opciones en fase de prueba como el tracking automatizado del Sol. Estas características pueden ser inestables.</span>
                </div>
              </label>
            </div>
          </section>

          {/* Apariencia */}
          <section className="flex flex-col gap-4">
            <h2 className="text-xs font-bold text-amber-600 dark:text-amber-500 font-mono uppercase tracking-wider">Apariencia</h2>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 flex gap-4 shadow-sm">
              <button 
                onClick={() => setTheme('light')}
                className={`flex-1 py-3 px-4 rounded-md border-2 transition-all flex items-center justify-center gap-2 ${theme === 'light' ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold' : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-600 dark:text-zinc-400'}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
                <span>Tema Claro</span>
              </button>
              <button 
                onClick={() => setTheme('dark')}
                className={`flex-1 py-3 px-4 rounded-md border-2 transition-all flex items-center justify-center gap-2 ${theme === 'dark' ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold' : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-600 dark:text-zinc-400'}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
                <span>Tema Oscuro</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
