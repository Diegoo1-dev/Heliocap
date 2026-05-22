import React from 'react'

interface BadgeProps {
  label: string
  variant?: 'amber' | 'blue' | 'teal' | 'purple' | 'red'
}

export const Badge: React.FC<BadgeProps> = ({ label, variant = 'amber' }) => {
  const styles = {
    amber: 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-400',
    blue: 'bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-400',
    teal: 'bg-teal-50 dark:bg-teal-950 border-teal-200 dark:border-teal-700 text-teal-700 dark:text-teal-400',
    purple: 'bg-purple-50 dark:bg-purple-950 border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-400',
    red: 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-700 text-red-700 dark:text-red-400',
  }
  return (
    <span className={`border rounded px-2 py-0.5 text-xs font-mono ${styles[variant]}`}>
      {label}
    </span>
  )
}
