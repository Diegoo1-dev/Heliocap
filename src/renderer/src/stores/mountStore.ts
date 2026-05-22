import { create } from 'zustand'

interface SunCoords {
  ra: number
  dec: number
  altitude: number
  azimuth: number
  slewing?: boolean
  tracking?: boolean
  mountRa?: number
  mountDec?: number
}

interface MountState {
  devices: { id: string; name: string; driver: string }[]
  connected: boolean
  connectedId: string | null
  connecting: boolean
  slewing: boolean
  coords: SunCoords | null
  setDevices: (d: any[]) => void
  setConnected: (id: string | null) => void
  setConnecting: (v: boolean) => void
  setSlewing: (v: boolean) => void
  setCoords: (c: SunCoords) => void
}

export const useMountStore = create<MountState>((set) => ({
  devices: [],
  connected: false,
  connectedId: null,
  connecting: false,
  slewing: false,
  coords: null,
  setDevices: (devices) => set({ devices }),
  setConnected: (id) => set({ connected: id !== null, connectedId: id }),
  setConnecting: (connecting) => set({ connecting }),
  setSlewing: (slewing) => set({ slewing }),
  setCoords: (coords) => set({ coords }),
}))
