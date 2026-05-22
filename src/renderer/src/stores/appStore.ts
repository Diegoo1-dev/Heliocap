import { create } from 'zustand'

export interface AppError {
  message: string
  details?: string
  timestamp: string
}

interface AppState {
  activeScreen: 'live' | 'equipment' | 'files' | 'settings'
  setScreen: (screen: 'live' | 'equipment' | 'files' | 'settings') => void
  
  filterConfirmed: boolean
  confirmFilter: () => void
  
  error: AppError | null
  setError: (message: string, details?: string) => void
  clearError: () => void
  
  sessionBytes: number
  addSessionBytes: (bytes: number) => void
  
  theme: 'dark' | 'light'
  setTheme: (theme: 'dark' | 'light') => void
  
  autoGenerateMp4: boolean
  setAutoGenerateMp4: (val: boolean) => void
  
  autoGenerateSer: boolean
  setAutoGenerateSer: (val: boolean) => void

  experimentalFeatures: boolean
  setExperimentalFeatures: (val: boolean) => void

  outputDir: string
  setOutputDir: (dir: string) => void
}

export const useAppStore = create<AppState>((set) => ({
  activeScreen: 'live',
  setScreen: (screen) => set({ activeScreen: screen }),
  
  filterConfirmed: false,
  confirmFilter: () => set({ filterConfirmed: true }),
  
  error: null,
  setError: (message, details) => set({ 
    error: { message, details, timestamp: new Date().toLocaleTimeString() } 
  }),
  clearError: () => set({ error: null }),
  
  sessionBytes: 0,
  addSessionBytes: (bytes) => set((state) => ({ sessionBytes: state.sessionBytes + bytes })),
  
  theme: 'dark',
  setTheme: (theme) => set({ theme }),
  
  autoGenerateMp4: true,
  setAutoGenerateMp4: (val) => set({ autoGenerateMp4: val }),
  
  autoGenerateSer: true,
  setAutoGenerateSer: (val) => set({ autoGenerateSer: val }),

  experimentalFeatures: false,
  setExperimentalFeatures: (val) => set({ experimentalFeatures: val }),

  outputDir: 'C:\\captures',
  setOutputDir: (dir) => set({ outputDir: dir }),
}))
