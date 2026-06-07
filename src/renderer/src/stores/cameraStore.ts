import { create } from 'zustand'

export interface CameraDevice {
  id: string
  name: string
  type: 'ascom' | 'directshow' | 'svbony' | 'zwo' | 'playerone'
}

export interface SvbConnectedInfo {
  cameraId: number
  width: number
  height: number
  maxWidth: number
  maxHeight: number
  isColor: boolean
  roiX?: number
  roiY?: number
}

interface CameraParams {
  exposure: number
  gain: number
  gamma: number
  wbR: number
  wbG: number
  wbB: number
  autoExposure: boolean
  autoWB: boolean
  minExposure: number
  maxExposure: number
}

interface CameraState {
  devices: CameraDevice[]
  connected: boolean
  connectedId: string | null
  cameraType: 'ascom' | 'directshow' | 'svbony' | 'zwo' | 'playerone' | null
  stream: MediaStream | null
  svbInfo: SvbConnectedInfo | null
  connecting: boolean
  params: CameraParams
  setDevices: (d: CameraDevice[]) => void
  setConnected: (id: string | null, type: 'ascom' | 'directshow' | 'svbony' | 'zwo' | 'playerone' | null, stream?: MediaStream | null, svbInfo?: SvbConnectedInfo | null) => void
  setConnecting: (v: boolean) => void
  setParam: <K extends keyof CameraParams>(k: K, v: CameraParams[K]) => void
  updateSvbInfo: (updates: Partial<SvbConnectedInfo>) => void
}

const savedWbR = localStorage.getItem('wbR')
const savedWbG = localStorage.getItem('wbG')
const savedWbB = localStorage.getItem('wbB')
const savedGamma = localStorage.getItem('gamma')

export const useCameraStore = create<CameraState>((set) => ({
  devices: [],
  connected: false,
  connectedId: null,
  cameraType: null,
  stream: null,
  svbInfo: null,
  connecting: false,
  params: { 
    exposure: 5000, 
    gain: 150, 
    gamma: savedGamma ? Number(savedGamma) : 50, 
    wbR: savedWbR ? Number(savedWbR) : 99, 
    wbG: savedWbG ? Number(savedWbG) : 99, 
    wbB: savedWbB ? Number(savedWbB) : 99, 
    autoExposure: false, 
    autoWB: false,
    minExposure: 10,
    maxExposure: 20000
  },
  setDevices: (devices) => set({ devices }),
  setConnected: (id, type, stream = null, svbInfo = null) => set({
    connected: id !== null,
    connectedId: id,
    cameraType: type,
    stream,
    svbInfo,
  }),
  setConnecting: (connecting) => set({ connecting }),
  setParam: (k, v) => {
    if (k === 'wbR' || k === 'wbG' || k === 'wbB' || k === 'gamma') {
      localStorage.setItem(k, String(v))
    }
    set((s) => ({ params: { ...s.params, [k]: v } }))
  },
  updateSvbInfo: (updates) => set((s) => ({ svbInfo: s.svbInfo ? { ...s.svbInfo, ...updates } : null })),
}))
