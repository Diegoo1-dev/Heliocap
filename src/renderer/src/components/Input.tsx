import React from 'react'

interface InputProps {
  label: string
  value: string | number
  onChange: (v: string) => void
  placeholder?: string
  type?: 'text' | 'number'
  unit?: string
  error?: string
}

export const Input: React.FC<InputProps> = ({
  label, value, onChange, placeholder, type = 'text', unit, error
}) => (
  <div className="flex flex-col gap-1">
    <label className="text-xs text-zinc-500 font-mono">{label}</label>
    <div className="flex items-center">
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 rounded-l px-3 py-2 text-sm font-mono w-full outline-none focus:border-amber-500 transition-colors"
        style={{ borderRadius: unit ? '4px 0 0 4px' : '4px' }}
      />
      {unit && (
        <span className="bg-zinc-200 dark:bg-zinc-800 border border-l-0 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-500 px-2 py-2 text-xs font-mono rounded-r">
          {unit}
        </span>
      )}
    </div>
    {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
  </div>
)
