import React, { useState } from 'react'
import { useAppStore } from '../stores/appStore'
import { Button } from './Button'
import { Card } from './Card'

export const ErrorModal: React.FC = () => {
  const { error, clearError } = useAppStore()
  const [userContext, setUserContext] = useState('')
  const [copied, setCopied] = useState(false)

  if (!error) return null

  const fullReport = `
--- HELIOCAP ERROR REPORT ---
Time: ${error.timestamp}
Message: ${error.message}
Details: ${error.details || 'No additional details'}
User Context: ${userContext || 'Not provided'}
-----------------------------
`.trim()

  const handleCopy = () => {
    navigator.clipboard.writeText(fullReport)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <Card className="max-w-lg w-full shadow-2xl border-red-500/50 dark:border-red-900/50 bg-white dark:bg-zinc-900">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 text-red-600 dark:text-red-500">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <h2 className="text-xl font-bold">¡Vaya! Algo ha fallado</h2>
          </div>

          <div className="bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900/30 rounded p-3">
            <p className="text-sm text-red-800 dark:text-red-400 font-medium">{error.message}</p>
            {error.details && (
              <p className="text-xs text-red-700/70 dark:text-red-500/50 font-mono mt-1 break-all">
                {error.details.length > 200 ? error.details.slice(0, 200) + '...' : error.details}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase font-mono">
              ¿Qué estaba pasando? (Opcional)
            </label>
            <textarea
              className="w-full h-20 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded p-2 text-sm text-zinc-900 dark:text-zinc-200 outline-none focus:border-amber-500 transition-colors resize-none font-mono"
              placeholder="Ej: Intentaba conectar mi cámara ZWO ASI 120... El error salió al dar a..."
              value={userContext}
              onChange={(e) => setUserContext(e.target.value)}
            />
          </div>

          <div className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed bg-zinc-50 dark:bg-zinc-950/50 p-3 rounded border border-zinc-100 dark:border-zinc-800">
            Por favor, copia este informe y envíalo a <span className="text-amber-600 dark:text-amber-500 font-bold">hola@alvarex.dev</span> para que pueda revisarlo. ¡Gracias por ayudar a mejorar Heliocap!
          </div>

          <div className="flex gap-3">
            <Button
              label={copied ? '¡Copiado!' : 'Copiar informe'}
              onClick={handleCopy}
              variant={copied ? 'success' : 'primary'}
              className="flex-1"
            />
            <Button
              label="Cerrar"
              onClick={clearError}
              variant="ghost"
              className="flex-1"
            />
          </div>
        </div>
      </Card>
    </div>
  )
}
