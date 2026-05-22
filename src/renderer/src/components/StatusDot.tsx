import React from 'react'

type StatusVariant = 'ok' | 'warn' | 'error' | 'idle'

export const StatusDot: React.FC<{ label: string; status: StatusVariant }> = ({ label, status }) => {
  const dot: Record<StatusVariant, string> = {
    ok: 'bg-green-500',
    warn: 'bg-yellow-400',
    error: 'bg-red-500',
    idle: 'bg-zinc-600',
  }
  return (
    <div className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
      <span className={`w-2 h-2 rounded-full ${dot[status]}`} />
      {label}
    </div>
  )
}
