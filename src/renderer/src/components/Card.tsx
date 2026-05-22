import React from 'react'

interface CardProps {
  children: React.ReactNode
  accent?: boolean
  className?: string
}

export const Card: React.FC<CardProps> = ({ children, accent, className = '' }) => (
  <div className={`bg-white dark:bg-zinc-900 border rounded-lg p-4 relative overflow-hidden ${accent ? 'border-amber-600/50 dark:border-amber-800' : 'border-zinc-200 dark:border-zinc-800'} ${className}`}>
    {accent && <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-600" />}
    <div className={accent ? 'pl-3' : ''}>
      {children}
    </div>
  </div>
)
