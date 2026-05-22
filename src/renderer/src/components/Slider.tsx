import React, { useState, useEffect, useRef } from 'react'

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  disabled?: boolean
  onChange: (v: number) => void
}

export const Slider: React.FC<SliderProps> = ({
  label, value, min, max, step = 1, unit = '', disabled = false, onChange
}) => {
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState(String(value))
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setEditValue(String(value))
  }, [value])

  const handleBlurOrEnter = () => {
    setIsEditing(false)
    let parsed = Number(editValue)
    if (!isNaN(parsed)) {
      if (parsed < min) parsed = min
      if (parsed > max) parsed = max
      onChange(parsed)
      setEditValue(String(parsed))
    } else {
      setEditValue(String(value))
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleBlurOrEnter()
    }
  }

  return (
    <div className={`flex flex-col gap-1.5 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex justify-between items-center h-4">
        <span className="text-xs text-zinc-500 font-mono">{label}</span>
        {isEditing ? (
          <div className="flex items-center">
            <input
              ref={inputRef}
              type="number"
              min={min}
              max={max}
              step={step}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={handleBlurOrEnter}
              onKeyDown={handleKeyDown}
              className="text-xs font-mono bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded px-1 w-16 text-right outline-none"
              autoFocus
            />
            {unit && <span className="text-xs text-zinc-600 dark:text-zinc-200 font-mono ml-0.5">{unit}</span>}
          </div>
        ) : (
          <span 
            className={`text-xs text-zinc-600 dark:text-zinc-200 font-mono ${!disabled ? 'cursor-text hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded px-1 -mx-1' : ''}`}
            onClick={() => { if (!disabled) setIsEditing(true) }}
          >
            {value}{unit}
          </span>
        )}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        disabled={disabled}
        className="w-full cursor-pointer"
      />
    </div>
  )
}
