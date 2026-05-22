import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useCameraStore } from '../stores/cameraStore'
import { useMountStore } from '../stores/mountStore'
import { useAppStore } from '../stores/appStore'
import { Slider } from '../components/Slider'
import { Button } from '../components/Button'
import { Badge } from '../components/Badge'
import { Card } from '../components/Card'
import { Input } from '../components/Input'

const api = () => (window as any).heliocap

const formatBytes = (b: number) => {
  if (b === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(b) / Math.log(k))
  return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

export const LiveScreen: React.FC = () => {
  const { params, setParam, connected: cameraConnected, connecting, cameraType, svbInfo, stream, setConnected, setConnecting, setDevices, devices, updateSvbInfo } = useCameraStore()
  const { coords, connected: mountConnected } = useMountStore()
  const { filterConfirmed, confirmFilter, setError: setGlobalError, sessionBytes, experimentalFeatures, outputDir, setOutputDir } = useAppStore()

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const animRef = useRef<number>(0)
  const lastFrameRef = useRef<ImageData | null>(null)
  const lastGammaRef = useRef<number>(-1)
  const gammaLutRef = useRef<Uint8Array>(new Uint8Array(256))
  const [mode, setMode] = useState<'live' | 'capture'>('live')
  const [fps, setFps] = useState(0)
  const fpsFrames = useRef(0)
  const fpsTimer = useRef<NodeJS.Timeout>()
  const pendingFrameRef = useRef<{ width: number; height: number; data: any } | null>(null)
  const renderRafRef = useRef<number>(0)
  const drawOverlaysRef = useRef<(ctx: CanvasRenderingContext2D, w: number, h: number) => void>(() => {})
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef({ x: 0, y: 0 })
  const [showGrid, setShowGrid] = useState(true)
  const [showCrosshair, setShowCrosshair] = useState(true)
  const [capturing, setCapturing] = useState(false)
  const [captureProgress, setCaptureProgress] = useState(0)
  const [capturePhase, setCapturePhase] = useState<'idle' | 'capturing' | 'converting' | 'encoding'>('idle')
  const [frames, setFrames] = useState(1000)
  const [histData, setHistData] = useState<number[]>([])
  const [histR, setHistR] = useState<number[]>([])
  const [histG, setHistG] = useState<number[]>([])
  const [histB, setHistB] = useState<number[]>([])
  const [sunTracking, setSunTracking] = useState(false)
  const sunTrackingRef = useRef(false)
  const [invertRA, setInvertRA] = useState(() => localStorage.getItem('invertRA') === 'true')
  const [invertDec, setInvertDec] = useState(() => localStorage.getItem('invertDec') === 'true')
  const [swapAxes, setSwapAxes] = useState(() => localStorage.getItem('swapAxes') === 'true')
  const [pulseStrength, setPulseStrength] = useState(() => Number(localStorage.getItem('pulseStrength')) || 1200)

  const [isEditingExp, setIsEditingExp] = useState(false)
  const [expEditValue, setExpEditValue] = useState(String(params.exposure))

  const [focusAssist, setFocusAssist] = useState(false)
  const [seeingAvg, setSeeingAvg] = useState(0)
  const seeingRef = useRef(0)

  useEffect(() => {
    setExpEditValue(String(params.exposure))
  }, [params.exposure])

  const handleExpBlurOrEnter = () => {
    setIsEditingExp(false)
    let parsed = Number(expEditValue)
    if (!isNaN(parsed)) {
      if (parsed < params.minExposure) parsed = params.minExposure
      if (parsed > params.maxExposure) parsed = params.maxExposure
      handleParamChange('exposure', parsed)
      setExpEditValue(String(parsed))
    } else {
      setExpEditValue(String(params.exposure))
    }
  }

  const handleExpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleExpBlurOrEnter()
  }

  const invertRARef = useRef(invertRA)
  const invertDecRef = useRef(invertDec)
  const swapAxesRef = useRef(swapAxes)
  const pulseStrengthRef = useRef(pulseStrength)

  useEffect(() => {
    localStorage.setItem('invertRA', String(invertRA))
    invertRARef.current = invertRA
  }, [invertRA])
  useEffect(() => {
    localStorage.setItem('invertDec', String(invertDec))
    invertDecRef.current = invertDec
  }, [invertDec])
  useEffect(() => {
    localStorage.setItem('swapAxes', String(swapAxes))
    swapAxesRef.current = swapAxes
  }, [swapAxes])
  useEffect(() => {
    localStorage.setItem('pulseStrength', String(pulseStrength))
    pulseStrengthRef.current = pulseStrength
  }, [pulseStrength])
  const histRef = useRef<number[]>([])
  const histRRef = useRef<number[]>([])
  const histGRef = useRef<number[]>([])
  const histBRef = useRef<number[]>([])
  const paramsRef = useRef(params)
  const internalExpRef = useRef(params.exposure)
  const internalWbRRef = useRef(params.wbR)
  const internalWbGRef = useRef(params.wbG)
  const internalWbBRef = useRef(params.wbB)
  const lastUiUpdateRef = useRef(0)

  useEffect(() => {
    paramsRef.current = params
  }, [params])

  const [isDrawingROI, setIsDrawingROI] = useState(false)
  const [drawingStart, setDrawingStart] = useState<{ x: number, y: number } | null>(null)
  const [drawingRect, setDrawingRect] = useState<{ x: number, y: number, w: number, h: number } | null>(null)

  useEffect(() => {
    if (svbInfo) {
      setIsDrawingROI(false)
      setDrawingRect(null)
    }
  }, [svbInfo])

  // Draw overlays (crosshair, grid, coords) on top of the canvas
  const drawOverlays = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (showGrid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = 1
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo((w / 4) * i, 0); ctx.lineTo((w / 4) * i, h); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(0, (h / 4) * i); ctx.lineTo(w, (h / 4) * i); ctx.stroke()
      }
    }
    if (showCrosshair) {
      ctx.strokeStyle = 'rgba(239,159,39,0.5)'
      ctx.lineWidth = 1
      ctx.setLineDash([5, 5])
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeStyle = 'rgba(239,159,39,0.7)'
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 20, 0, Math.PI * 2); ctx.stroke()
    }
    if (coords && mountConnected) {
      ctx.font = '12px JetBrains Mono, monospace'
      const lines = [
        `RA  ${coords.ra.toFixed(4)}h`,
        `DEC ${coords.dec.toFixed(4)}°`,
        `ALT ${coords.altitude.toFixed(2)}°`,
        `AZ  ${coords.azimuth.toFixed(2)}°`,
      ]
      lines.forEach((line, i) => {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'
        ctx.fillRect(8, 6 + i * 18, 160, 16)
        ctx.fillStyle = 'rgba(29,158,117,0.95)'
        ctx.fillText(line, 10, 18 + i * 18)
      })
    }
  }, [showGrid, showCrosshair, coords, mountConnected])

  // Keep ref in sync so the renderLoop always uses the latest overlays
  useEffect(() => {
    drawOverlaysRef.current = drawOverlays
  }, [drawOverlays])

  // ── DirectShow: render MediaStream via video element ────────────────────
  useEffect(() => {
    if (!cameraConnected || cameraType !== 'directshow' || !stream) return
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    video.srcObject = stream
    video.play().catch(() => {})

    let rafId: number
    const drawFrame = () => {
      if (video.readyState >= 2) {
        const w = video.videoWidth || 800
        const h = video.videoHeight || 600
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(video, 0, 0, w, h)
        const imageData = ctx.getImageData(0, 0, w, h)
        lastFrameRef.current = imageData
        drawOverlays(ctx, w, h)
        fpsFrames.current++

        // Histogram calculation (Max-channel for clipping detection)
        const bytes = imageData.data
        const hM = new Array(32).fill(0)
        for (let i = 0; i < bytes.length; i += 64) {
          const r = bytes[i], g = bytes[i+1], b = bytes[i+2]
          const maxVal = Math.max(r, g, b)
          // 256 / 32 = 8. So each bin is 8 units.
          hM[Math.min(31, maxVal >> 3)]++
        }
        setHistData(hM)
      }
      rafId = requestAnimationFrame(drawFrame)
    }
    rafId = requestAnimationFrame(drawFrame)

    fpsTimer.current = setInterval(() => {
      setFps(fpsFrames.current)
      fpsFrames.current = 0
    }, 1000)

    return () => {
      cancelAnimationFrame(rafId)
      if (fpsTimer.current) clearInterval(fpsTimer.current)
      video.srcObject = null
    }
  }, [cameraConnected, cameraType, stream, drawOverlays])

  // ── SVBony SDK: start preview via IPC (same frame channel as ASCOM) ──────
  useEffect(() => {
    if (!cameraConnected || cameraType !== 'svbony') return
    const a = api()
    if (!a) return
    a.svb.startPreview({ exposure: params.exposure, gain: params.gain })
    return () => { a.svb.stopPreview() }
  }, [cameraConnected, cameraType])

  // ── ASCOM + SVBony: receive IPC frames ───────────────────────────────────
  useEffect(() => {
    if (!cameraConnected || (cameraType !== 'ascom' && cameraType !== 'svbony')) return
    const a = api()
    if (!a) return

    a.camera.onFrame((frameData: { width: number; height: number; data: any; fps?: number }) => {
      // Store the absolute latest frame from IPC. Old ones are naturally discarded!
      pendingFrameRef.current = frameData
      // Count FPS from actual camera arrivals if hardware FPS isn't provided
      if (frameData.fps !== undefined) {
        // We temporarily store it in fpsFrames as a flag to the interval
        fpsFrames.current = frameData.fps
      } else {
        fpsFrames.current++
      }
    })

    const renderLoop = () => {
      const frameData = pendingFrameRef.current
      if (frameData) {
        pendingFrameRef.current = null // Consume it

        const canvas = canvasRef.current
        if (canvas) {
          const ctx = canvas.getContext('2d')!

          let src: Uint8Array
          if (typeof frameData.data === 'string') {
            const binaryStr = atob(frameData.data)
            src = new Uint8Array(binaryStr.length)
            for (let i = 0; i < binaryStr.length; i++) src[i] = binaryStr.charCodeAt(i)
          } else {
            src = new Uint8Array(frameData.data.buffer, frameData.data.byteOffset, frameData.data.length)
          }

          const numPixels = frameData.width * frameData.height
          const expectedSize = numPixels * 4
          let bytes: Uint8ClampedArray

          // --- SOFTWARE GAMMA LUT (Optimized) ---
          const currentGamma = paramsRef.current.gamma
          if (currentGamma !== lastGammaRef.current) {
            const gammaVal = currentGamma / 50.0 // 50 is 1.0
            for (let i = 0; i < 256; i++) {
              gammaLutRef.current[i] = Math.min(255, Math.pow(i / 255, 1 / gammaVal) * 255)
            }
            lastGammaRef.current = currentGamma
          }
          const lut = gammaLutRef.current

          if (src.length === expectedSize) {
            bytes = new Uint8ClampedArray(src.length)
            for (let i = 0; i < src.length; i++) {
              bytes[i] = (i % 4 === 3) ? src[i] : lut[src[i]]
            }
          } else {
            bytes = new Uint8ClampedArray(expectedSize)
            const dest32 = new Uint32Array(bytes.buffer)
            if (src.length === numPixels * 3) {
              for (let i = 0, j = 0; i < numPixels; i++, j += 3) {
                const b = lut[src[j]]
                const g = lut[src[j+1]]
                const r = lut[src[j+2]]
                dest32[i] = 0xFF000000 | (b << 16) | (g << 8) | r
              }
            } else if (src.length === numPixels) {
              for (let i = 0; i < numPixels; i++) {
                const v = lut[src[i]]
                dest32[i] = 0xFF000000 | (v << 16) | (v << 8) | v
              }
            }
          }

          if (canvas.width !== frameData.width || canvas.height !== frameData.height) {
            canvas.width = frameData.width
            canvas.height = frameData.height
          }

          const imgData = new ImageData(bytes as any, frameData.width, frameData.height)
          ctx.putImageData(imgData, 0, 0)
          lastFrameRef.current = imgData
          // Use ref to always get the latest overlay function (grid, crosshair toggles)
          drawOverlaysRef.current(ctx, frameData.width, frameData.height)

          const hR = new Array(32).fill(0)
          const hG = new Array(32).fill(0)
          const hB = new Array(32).fill(0)
          const hL = new Array(32).fill(0)
          const hM = new Array(32).fill(0)

          let sumR = 0, sumG = 0, sumB = 0, sampleCount = 0
          let diffSum = 0

          // Calculate histogram from the bytes we just put into ImageData (RGBA)
          for (let i = 0; i < bytes.length; i += 16) {
            const r = bytes[i], g = bytes[i+1], b = bytes[i+2]
            sumR += r; sumG += g; sumB += b
            sampleCount++

            hR[Math.min(31, r >> 3)]++
            hG[Math.min(31, g >> 3)]++
            hB[Math.min(31, b >> 3)]++
            
            const lum = (r * 0.299 + g * 0.587 + b * 0.114)
            hL[Math.min(31, Math.floor(lum / 8))]++

            const maxVal = Math.max(r, g, b)
            hM[Math.min(31, maxVal >> 3)]++

            // Fast spatial seeing proxy (horizontal local gradient)
            if (i + 16 < bytes.length) {
              const rN = bytes[i+16], gN = bytes[i+17], bN = bytes[i+18]
              const lumN = (rN * 0.299 + gN * 0.587 + bN * 0.114)
              diffSum += Math.abs(lum - lumN)
            }
          }
          
          if (sampleCount > 0) {
            const currentSeeing = diffSum / sampleCount
            seeingRef.current = seeingRef.current === 0 
              ? currentSeeing 
              : seeingRef.current * 0.95 + currentSeeing * 0.05
          }
          
          const avgR = sumR / sampleCount
          const avgG = sumG / sampleCount
          const avgB = sumB / sampleCount

          setHistR(hR); histRRef.current = hR
          setHistG(hG); histGRef.current = hG
          setHistB(hB); histBRef.current = hB
          setHistData(hM); histRef.current = hM // Use Max-channel for UI

          // --- REAL-TIME SOFTWARE AUTO EXPOSURE ---
          if (paramsRef.current.autoExposure) {
            const overexposedLimit = sampleCount * 0.002
            const isOverexposed = (hM[31] + hM[30]) > overexposedLimit

            let peakBucket = 1
            let peakValue = 0
            for (let i = 1; i < 32; i++) {
              if (hL[i] > peakValue) {
                peakValue = hL[i]
                peakBucket = i
              }
            }

            let targetExp = internalExpRef.current
            
            if (isOverexposed) {
              targetExp *= 0.80;
            } else if (hL[29] > overexposedLimit) {
              targetExp *= 0.95;
            } else if (peakBucket < 12 && peakValue > 10) {
              targetExp *= 1.05;
            } else if (peakBucket > 22) {
              targetExp *= 0.98;
            }
            
            targetExp = Math.min(paramsRef.current.maxExposure, Math.max(paramsRef.current.minExposure, targetExp));

            // Lerp for smooth transition without stutter (tirones)
            const newExp = Math.round(internalExpRef.current * 0.8 + targetExp * 0.2);

            if (newExp !== internalExpRef.current) {
              internalExpRef.current = newExp;
              const apiObj = api()
              if (apiObj && cameraType === 'svbony') {
                apiObj.svb.setParam(1 /* SVB_EXPOSURE */, newExp);
              }

              // Throttle React UI updates to avoid interface stutter
              const now = Date.now()
              if (now - lastUiUpdateRef.current > 200) {
                useCameraStore.getState().setParam('exposure', newExp)
                lastUiUpdateRef.current = now
              }
            }
          }

          // --- REAL-TIME SOFTWARE AUTO WHITE BALANCE ---
          if (paramsRef.current.autoWB && svbInfo?.isColor && sampleCount > 0) {
            let changed = false
            let newR = internalWbRRef.current
            let newB = internalWbBRef.current

            // Dead-zone to prevent constant small oscillations (oscilaciones)
            const tolerance = 2.0 

            // Adjust R and B to match G average (Gray Worldish for Sun)
            if (avgR < avgG - tolerance) { newR += 1; changed = true }
            else if (avgR > avgG + tolerance) { newR -= 1; changed = true }
            
            if (avgB < avgG - tolerance) { newB += 1; changed = true }
            else if (avgB > avgG + tolerance) { newB -= 1; changed = true }

            newR = Math.max(1, Math.min(99, newR))
            newB = Math.max(1, Math.min(99, newB))

            if (changed) {
              internalWbRRef.current = newR
              internalWbBRef.current = newB
              const apiObj = api()
              if (apiObj && cameraType === 'svbony') {
                apiObj.svb.setParam(4 /* WB_R */, newR)
                apiObj.svb.setParam(6 /* WB_B */, newB)
              }
              const now = Date.now()
              if (now - lastUiUpdateRef.current > 400) {
                useCameraStore.getState().setParam('wbR', newR)
                useCameraStore.getState().setParam('wbB', newB)
                lastUiUpdateRef.current = now
              }
            }
          }
        }
      }
      renderRafRef.current = requestAnimationFrame(renderLoop)
    }
    renderRafRef.current = requestAnimationFrame(renderLoop)

    fpsTimer.current = setInterval(() => {
      // If we got hardware FPS, it will be injected and we just show it.
      // For legacy cameras (ASCOM) that just stream frames, we count them.
      setFps(fpsFrames.current)
      setSeeingAvg(seeingRef.current)
      
      const frameData = pendingFrameRef.current as any
      // Only zero out if we are not actively receiving hardware updates
      if (!frameData || frameData.fps === undefined) {
        fpsFrames.current = 0
      }
    }, 1000)

    if (cameraType === 'ascom') {
      a.camera.startPreview({ exposure: params.exposure, gain: params.gain })
    }

    return () => {
      cancelAnimationFrame(renderRafRef.current)
      if (cameraType === 'ascom') a.camera.stopPreview()
      a.camera.removeFrameListener()
      if (fpsTimer.current) clearInterval(fpsTimer.current)
    }
  }, [cameraConnected, cameraType])

  // Re-draw overlays on overlay toggle changes when we have a cached frame
  useEffect(() => {
    if (!cameraConnected) return
    const canvas = canvasRef.current
    if (!canvas || !lastFrameRef.current) return
    const ctx = canvas.getContext('2d')!
    ctx.putImageData(lastFrameRef.current, 0, 0)
    drawOverlays(ctx, canvas.width, canvas.height)
  }, [showGrid, showCrosshair, coords, cameraConnected, drawOverlays])

  // Simulated preview when no real camera
  useEffect(() => {
    if (cameraConnected) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let t = 0
    const draw = () => {
      const w = canvas.width, h = canvas.height
      const isDark = document.documentElement.classList.contains('dark') || document.querySelector('.dark') !== null
      
      ctx.fillStyle = isDark ? '#0D0D0F' : '#F4F4F5' // zinc-950 vs zinc-100
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = isDark ? '#141418' : '#FFFFFF' // zinc-900 vs white
      ctx.fillRect(0, 0, w, h)
      ctx.font = '14px JetBrains Mono, monospace'
      ctx.fillStyle = isDark ? '#2A2A32' : '#D4D4D8' // zinc-800 vs zinc-300
      ctx.textAlign = 'center'
      ctx.fillText('Sin cámara conectada', w / 2, h / 2 - 10)
      ctx.fillStyle = isDark ? '#555560' : '#A1A1AA' // zinc-600 vs zinc-400
      ctx.font = '12px JetBrains Mono, monospace'
      ctx.fillText('Conecta una cámara en la pestaña Cámara', w / 2, h / 2 + 10)
      ctx.textAlign = 'left'
      t++
      animRef.current = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(animRef.current)
  }, [cameraConnected])

  const handleConnect = async () => {
    const a = api()
    if (!a) return
    if (cameraConnected) {
      if (cameraType === 'directshow') {
        stream?.getTracks().forEach(t => t.stop())
      } else if (cameraType === 'svbony') {
        await a.svb.stopPreview()
        await a.svb.disconnect()
      } else {
        await a.camera.stopPreview()
        await a.camera.disconnect()
      }
      setConnected(null, null, null)
      setDevices([])
      return
    }
    setConnecting(true)
    const list = await a.camera.list()
    setDevices(list)
    if (list.length > 0) {
      const res = await a.camera.connect(list[0].id)
      if (res?.ok) {
        setConnected(list[0].id, 'ascom', null)
      } else {
        const msg = 'Fallo en la conexión de la cámara'
        const details = res?.error ?? 'error desconocido'
        setGlobalError(msg, details)
      }
    } else {
      setGlobalError('No se han encontrado cámaras ASCOM', 'Asegúrate de que el driver de tu cámara está instalado y ASCOM Platform 7 está funcionando.')
    }
    setConnecting(false)
  }

  const handleParamChange = async (k: keyof typeof params, v: number) => {
    setParam(k, v)
    if (k === 'exposure') internalExpRef.current = v;
    if (k === 'wbR') internalWbRRef.current = v;
    if (k === 'wbG') internalWbGRef.current = v;
    if (k === 'wbB') internalWbBRef.current = v;

    const a = api()
    if (!a || !cameraConnected) return
    if (cameraType === 'directshow') return
    if (cameraType === 'svbony') {
      const SVB_CTRL: Record<string, number> = { exposure: 1, gain: 0, gamma: 2, wbR: 4, wbG: 5, wbB: 6 }
      if (SVB_CTRL[k] !== undefined) {
        await a.svb.setParam(SVB_CTRL[k], v)
      }
      return
    }
    await a.camera.setParam(k, v)
    if (k === 'exposure' || k === 'gain') {
      await a.camera.stopPreview()
      await a.camera.startPreview({ exposure: k === 'exposure' ? v : params.exposure, gain: k === 'gain' ? v : params.gain })
    }
  }

  const handleAutoExposureToggle = async () => {
    const newAuto = !params.autoExposure
    setParam('autoExposure', newAuto)
  }

  const handleAutoWBToggle = async () => {
    const newAuto = !params.autoWB
    setParam('autoWB', newAuto)
  }

  const handleStartCapture = async () => {
    const a = api()
    if (!a) return
    setCapturing(true)
    setCaptureProgress(0)
    setCapturePhase('capturing')
    a.capture.onProgress((data: any) => {
      setCaptureProgress(data.progress)
      if (data.phase) setCapturePhase(data.phase)
    })
    a.capture.onDone((data: any) => {
      setCapturing(false)
      setCaptureProgress(0)
      setCapturePhase('idle')
      a.capture.removeListeners()
      if (data?.bytesWritten) {
        useAppStore.getState().addSessionBytes(data.bytesWritten)
      }
    })
    
    const { autoGenerateMp4, autoGenerateSer } = useAppStore.getState()
    
    await a.capture.start({
      frames,
      outputDir,
      width: svbInfo?.width,
      height: svbInfo?.height,
      isColor: svbInfo?.isColor,
      generateMp4: autoGenerateMp4,
      generateSer: autoGenerateSer
    })
  }

  const handleStopCapture = async () => {
    const a = api()
    if (!a) return
    await a.capture.stop()
    a.capture.removeListeners()
    setCapturing(false)
    setCapturePhase('idle')
  }

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    setZoom(z => Math.min(Math.max(0.5, z - e.deltaY * 0.005), 20))
  }

  const handlePanDown = (e: React.MouseEvent) => {
    if (isDrawingROI) return
    setIsPanning(true)
    panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
  }
  
  const handlePanMove = (e: React.MouseEvent) => {
    if (!isPanning || isDrawingROI) return
    setPan({
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y
    })
  }

  const handlePanUp = () => setIsPanning(false)

  const handleRoiMouseDown = (e: React.MouseEvent) => {
    setDrawingStart({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
    setDrawingRect({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, w: 0, h: 0 })
  }

  const handleRoiMouseMove = (e: React.MouseEvent) => {
    if (!drawingStart) return
    const currentX = e.nativeEvent.offsetX
    const currentY = e.nativeEvent.offsetY
    setDrawingRect({
      x: Math.min(drawingStart.x, currentX),
      y: Math.min(drawingStart.y, currentY),
      w: Math.abs(currentX - drawingStart.x),
      h: Math.abs(currentY - drawingStart.y)
    })
  }

  const handleRoiMouseUp = async () => {
    setDrawingStart(null)
    if (!drawingRect || drawingRect.w < 10 || drawingRect.h < 10) {
      setDrawingRect(null)
      return
    }

    const a = api()
    if (!a || cameraType !== 'svbony' || !svbInfo) return

    const canvas = canvasRef.current
    if (!canvas) return

    // drawingRect is in unscaled layout coordinates relative to the flex container (because of inset-0 overlay).
    // canvas.clientWidth/Height and offsetLeft/Top are also unscaled layout coordinates!
    // This makes mapping extremely clean, completely ignoring CSS zoom/pan.
    const unscaledW = canvas.clientWidth
    const unscaledH = canvas.clientHeight
    const leftOffset = canvas.offsetLeft
    const topOffset = canvas.offsetTop

    const cx = Math.max(0, drawingRect.x - leftOffset)
    const cy = Math.max(0, drawingRect.y - topOffset)
    
    const scaleX = canvas.width / unscaledW
    const scaleY = canvas.height / unscaledH

    let roiX = Math.floor(cx * scaleX / 4) * 4
    let roiY = Math.floor(cy * scaleY / 4) * 4
    let roiW = Math.floor(drawingRect.w * scaleX / 4) * 4
    let roiH = Math.floor(drawingRect.h * scaleY / 4) * 4

    // Adjust relative to current crop if not full sensor
    roiX += (svbInfo.roiX || 0)
    roiY += (svbInfo.roiY || 0)

    if (roiW < 64) roiW = 64
    if (roiH < 64) roiH = 64

    setIsDrawingROI(false)
    const res = await a.svb.setROI(roiX, roiY, roiW, roiH, 1)
    if (res.ok) {
      updateSvbInfo({ width: res.width, height: res.height, roiX: res.startX, roiY: res.startY })
    } else {
      console.error('Failed to set ROI:', res.error)
    }
    setDrawingRect(null)
  }

  const handleResetROI = async () => {
    const a = api()
    if (!a || cameraType !== 'svbony' || !svbInfo) return
    const res = await a.svb.setROI(0, 0, svbInfo.maxWidth, svbInfo.maxHeight, 1) 
    if (res.ok) {
      updateSvbInfo({ width: res.width, height: res.height, roiX: 0, roiY: 0 })
    }
  }

  // ── Sun Centroid Detection ──────────────────────────────────────────────────
  // Reads the latest camera frame, thresholds bright pixels (potential solar disc)
  // and returns the normalized offset of the centroid from image center.
  // Returns null if no significant bright source is found.
  const detectSunCentroid = (): { dx: number; dy: number; radius: number } | null => {
    const frame = lastFrameRef.current
    if (!frame || frame.width < 10 || frame.height < 10) {
      if (!frame) console.warn('[Tracking] detectSunCentroid: No frame in lastFrameRef')
      return null
    }

    const { data, width, height } = frame
    const BRIGHT_THRESHOLD = 50 // Even lower threshold for debugging

    let sumX = 0, sumY = 0, count = 0
    let minX = width, maxX = 0, minY = height, maxY = 0

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4
        const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3
        if (lum >= BRIGHT_THRESHOLD) {
          sumX += x
          sumY += y
          count++
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }

    if (count < 50) {
      console.log(`[Tracking] Sun not detected: only ${count} pixels above threshold ${BRIGHT_THRESHOLD}`)
      return null
    }

    const cx = sumX / count
    const cy = sumY / count
    const estimatedRadius = Math.max(maxX - minX, maxY - minY) / 2

    // Normalize offset to -1..+1 relative to image center
    const dx = (cx - width / 2) / (width / 2)
    const dy = (cy - height / 2) / (height / 2)

    console.log(`[Tracking] Sun detected: dx=${dx.toFixed(3)} dy=${dy.toFixed(3)} radius=${estimatedRadius.toFixed(1)} pixels=${count}`)
    return { dx, dy, radius: estimatedRadius }
  }

  // ── Continuous Sun Tracking ───────────────────────────────────────────────
  const [trackingStatus, setTrackingStatus] = useState<'idle' | 'centering' | 'tracking'>('idle')
  const trackingStatusRef = useRef<'idle' | 'centering' | 'tracking'>('idle')

  const updateTrackingStatus = (status: 'idle' | 'centering' | 'tracking') => {
    setTrackingStatus(status)
    trackingStatusRef.current = status
  }
  
  const handleToggleTracking = async () => {
    console.log('[Tracking] handleToggleTracking called. Current state:', sunTracking)
    
    if (sunTracking) {
      console.log('[Tracking] Stopping tracking...')
      sunTrackingRef.current = false
      setSunTracking(false)
      updateTrackingStatus('idle')
      return
    }

    const a = api()
    console.log('[Tracking] API status:', !!a, 'Mount connected:', mountConnected, 'Camera connected:', cameraConnected)
    if (!a || !mountConnected || !cameraConnected) {
      console.error('[Tracking] Cannot start: Missing connection or API')
      return
    }

    setSunTracking(true)
    sunTrackingRef.current = true
    updateTrackingStatus('centering')

    // Ensure mount tracking is actually ON and at solar rate
    // DISABLED: Some drivers (GS Server) might trigger a Goto Sun when setting rate.
    // User should ensure tracking is ON manually or via the separate tracking button if needed.
    // await a.mount.setTracking('solar').catch(e => console.error('[Tracking] Failed to set solar rate:', e))

    // ASCOM GuideDirections: 0=North, 1=South, 2=East, 3=West
    const M_AXIS = { RA: 0, DEC: 1 }
    const RATE = 0.05 // deg/sec (very slow, smooth movement)
    const SETTLE = 500
    const TOLERANCE = 0.03

    try {
      while (sunTrackingRef.current) {
        console.log('[Tracking] Loop tick...')
        await new Promise(r => setTimeout(r, Math.max(300, 1000 / Math.max(1, fps))))

        const result = detectSunCentroid()
        if (!result) {
          console.log('[Tracking] No result from detection, waiting 500ms...')
          await new Promise(r => setTimeout(r, 500))
          continue
        }

        const { dx: rawDx, dy: rawDy } = result
        
        let errX = rawDx
        let errY = rawDy
        if (swapAxesRef.current) {
          errX = rawDy
          errY = rawDx
        }

        const moveX = errX * (invertRARef.current ? -1 : 1)
        const moveY = errY * (invertDecRef.current ? -1 : 1)

        if (trackingStatusRef.current === 'centering' && Math.abs(moveX) < TOLERANCE && Math.abs(moveY) < TOLERANCE) {
          updateTrackingStatus('tracking')
        }

        const currentTolerance = trackingStatusRef.current === 'tracking' ? 0.015 : TOLERANCE

        // We process X then Y sequentially using MoveAxis
        if (Math.abs(moveX) > currentTolerance && sunTrackingRef.current) {
          const dur = Math.min(1000, Math.abs(moveX) * pulseStrengthRef.current)
          console.log(`[Tracking] Moving RA: errX=${errX.toFixed(3)} dir=${moveX > 0 ? RATE : -RATE} dur=${dur.toFixed(0)}ms`)
          
          await a.mount.move(M_AXIS.RA, moveX > 0 ? RATE : -RATE).catch(e => console.error('[Tracking] Move RA failed:', e))
          
          const startWait = Date.now()
          while (Date.now() - startWait < dur && sunTrackingRef.current) {
            await new Promise(r => setTimeout(r, 50))
          }
          
          await a.mount.move(M_AXIS.RA, 0).catch(() => {})
          await new Promise(r => setTimeout(r, SETTLE))
        }

        if (Math.abs(moveY) > currentTolerance && sunTrackingRef.current) {
          const dur = Math.min(1000, Math.abs(moveY) * pulseStrengthRef.current)
          console.log(`[Tracking] Moving DEC: errY=${errY.toFixed(3)} dir=${moveY > 0 ? -RATE : RATE} dur=${dur.toFixed(0)}ms`)
          
          await a.mount.move(M_AXIS.DEC, moveY > 0 ? -RATE : RATE).catch(e => console.error('[Tracking] Move DEC failed:', e))
          
          const startWait = Date.now()
          while (Date.now() - startWait < dur && sunTrackingRef.current) {
            await new Promise(r => setTimeout(r, 50))
          }
          
          await a.mount.move(M_AXIS.DEC, 0).catch(() => {})
          await new Promise(r => setTimeout(r, SETTLE))
        }
      }
    } finally {
      console.log('[Tracking] Finally block: forcing all axes to stop.')
      if (a && mountConnected) {
        await a.mount.move(M_AXIS.RA, 0).catch(e => console.error('[Tracking] Final stop RA failed:', e))
        await a.mount.move(M_AXIS.DEC, 0).catch(e => console.error('[Tracking] Final stop DEC failed:', e))
      }
      sunTrackingRef.current = false
      setSunTracking(false)
      updateTrackingStatus('idle')
      console.log('[Tracking] Tracking fully terminated.')
    }
  }

  const [freeSpace, setFreeSpace] = useState<number>(50 * 1024 * 1024 * 1024)

  useEffect(() => {
    const updateFreeSpace = async () => {
      const api = (window as any).heliocap
      if (api?.app?.getFreeSpace) {
        const bytes = await api.app.getFreeSpace(outputDir)
        if (bytes > 0) setFreeSpace(bytes)
      }
    }
    updateFreeSpace()
    const interval = setInterval(updateFreeSpace, 30000) // Update every 30s
    return () => clearInterval(interval)
  }, [outputDir])

  // Robust scaling: ignore bucket 0, but ensure we don't divide by near-zero.
  // Use a sample-based floor to keep the graph stable.
  const totalSamples = histData.reduce((a, b) => a + b, 0)
  const maxOther = Math.max(...histData.slice(1), 0)
  const scaleMax = Math.max(maxOther, totalSamples * 0.005, 10)

  const isOverexposedUI = histData.length > 31 && (histData[31] + histData[30] > totalSamples * 0.002)

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 h-10 bg-zinc-100 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex-shrink-0">
        <div className="flex rounded overflow-hidden border border-zinc-300 dark:border-zinc-700">
          {(['live', 'capture'] as const).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`text-xs px-3 py-1 font-mono transition-colors ${mode === m ? 'bg-amber-600 text-black' : 'bg-zinc-200 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300 dark:hover:bg-zinc-800'}`}
            >
              {m === 'live' ? 'DIRECTO' : 'CAPTURA'}
            </button>
          ))}
        </div>
        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
        <span className="text-xs font-mono text-zinc-500 dark:text-zinc-600">FPS</span>
        <span className="text-xs font-mono text-teal-600 dark:text-teal-400">{cameraConnected ? fps : '--'}</span>
        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
        <span className="text-xs font-mono text-zinc-500 dark:text-zinc-600" title="Seeing Promedio (Nitidez local)">SEEING</span>
        <span className="text-xs font-mono text-teal-600 dark:text-teal-400">{cameraConnected && seeingAvg > 0 ? seeingAvg.toFixed(2) : '--'}</span>
        <div className="flex-1" />

        {/* Session Disk Usage */}
        <div className="flex items-center gap-2 mr-4" title={`Espacio libre en disco: ${formatBytes(freeSpace)}`}>
          <span className="text-xs text-zinc-500 dark:text-zinc-600 font-mono shrink-0">MEMORIA SESIÓN</span>
          <div className="w-24 h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden flex items-center">
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${Math.min(100, (sessionBytes / (sessionBytes + freeSpace)) * 100)}%` }}
            />
          </div>
          <span className="text-[10px] text-zinc-600 dark:text-zinc-400 font-mono w-12 text-right">
            {formatBytes(sessionBytes)}
          </span>
        </div>        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mr-4" />

        {/* Grid toggle */}
        <span className="text-xs text-zinc-500 dark:text-zinc-600 font-mono shrink-0">REJILLA</span>
        <button
          onClick={() => setShowGrid(v => !v)}
          className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition-colors ${showGrid ? 'bg-amber-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
        >
          <span className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${showGrid ? 'translate-x-4' : 'translate-x-0.5'}`} />
        </button>
        <span className="text-xs text-zinc-500 dark:text-zinc-600 font-mono ml-1 shrink-0">RETÍCULO</span>
        <button
          onClick={() => setShowCrosshair(v => !v)}
          className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition-colors ${showCrosshair ? 'bg-amber-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
        >
          <span className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${showCrosshair ? 'translate-x-4' : 'translate-x-0.5'}`} />
        </button>
        <div className="flex gap-1 ml-2">
          {[1, 2, 4].map(z => (
            <button key={z} onClick={() => {
              setZoom(z)
              if (z === 1) setPan({ x: 0, y: 0 })
            }} className={`text-xs px-2 py-0.5 rounded font-mono transition-colors ${zoom === z ? 'bg-amber-600 text-black' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300 dark:hover:bg-zinc-800'}`}>{z}x</button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 min-h-0">
        {/* Preview canvas */}
        <div 
          className="flex-1 relative bg-zinc-200 dark:bg-black flex items-center justify-center overflow-hidden"
          onWheel={handleWheel}
          onMouseDown={handlePanDown}
          onMouseMove={handlePanMove}
          onMouseUp={handlePanUp}
          onMouseLeave={handlePanUp}
          style={{ cursor: isPanning ? 'grabbing' : (isDrawingROI ? 'crosshair' : 'grab') }}
        >
          {/* Transform Wrapper */}
          <div style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
            
            {/* SVG Filter for Focus Assist */}
            <svg width="0" height="0" className="absolute pointer-events-none">
              <filter id="focus-assist-filter">
                <feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 9 -1 -1 -1 -1" preserveAlpha="true" />
              </filter>
            </svg>

            {/* Hidden video element for DirectShow stream */}
            <video ref={videoRef} style={{ display: 'none' }} muted playsInline />
            <canvas
              ref={canvasRef}
              width={800}
              height={600}
              className="max-w-full max-h-full object-contain"
              style={{ filter: focusAssist ? 'url(#focus-assist-filter) grayscale(100%) contrast(150%)' : 'none' }}
            />

            {/* ROI Drawing Overlay */}
            {isDrawingROI && (
              <div 
                className="absolute inset-0 z-40"
                style={{ cursor: 'crosshair' }}
                onMouseDown={handleRoiMouseDown}
                onMouseMove={handleRoiMouseMove}
                onMouseUp={handleRoiMouseUp}
                onMouseLeave={handleRoiMouseUp}
              >
                {drawingRect && (
                  <div 
                    className="absolute border-2 border-amber-500 bg-amber-500/20"
                    style={{
                      left: drawingRect.x,
                      top: drawingRect.y,
                      width: drawingRect.w,
                      height: drawingRect.h
                    }}
                  >
                    {drawingRect.w > 20 && drawingRect.h > 20 && canvasRef.current && (
                      <div className="absolute -top-6 left-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-amber-600 dark:text-amber-500 text-[10px] font-mono px-1 rounded whitespace-nowrap" style={{ transform: `scale(${1 / zoom})`, transformOrigin: 'top left' }}>
                        {Math.floor(drawingRect.w * (canvasRef.current.width / canvasRef.current.clientWidth) / 4) * 4} × {Math.floor(drawingRect.h * (canvasRef.current.height / canvasRef.current.clientHeight) / 4) * 4}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Filter warning overlay */}
          {!filterConfirmed && (
            <div className="absolute inset-0 bg-zinc-950/80 flex items-center justify-center p-8">
              <Card accent className="max-w-md shadow-2xl">
                <div className="flex flex-col gap-4">
                  <h2 className="text-amber-600 dark:text-amber-500 font-bold text-base">⚠ Filtro Solar Requerido</h2>
                  <p className="text-zinc-600 dark:text-zinc-400 text-sm">Antes de fotografiar el Sol, asegúrate de que el filtro solar está firmemente acoplado al objetivo del telescopio. Observar sin filtro dañará permanentemente tu sensor y puede causar lesiones oculares severas.</p>
                  <Button label="Confirmo que el filtro solar está colocado" onClick={confirmFilter} variant="danger" size="sm" />
                </div>
              </Card>
            </div>
          )}

          {/* Connect overlay */}
          {filterConfirmed && cameraConnected && (
            <div className="absolute top-2 right-2 flex gap-2">
              <Badge label="EN VIVO" variant="teal" />
            </div>
          )}

          {/* Encoding video overlay */}
          {(capturePhase === 'converting' || capturePhase === 'encoding') && (
            <div className="absolute inset-0 bg-zinc-950/80 flex items-center justify-center p-8 z-50">
              <Card className="max-w-sm w-full shadow-2xl">
                <div className="flex flex-col gap-4 p-2">
                  <div className="flex items-center gap-3">
                    <span className="text-lg animate-spin">{capturePhase === 'encoding' ? '🎬' : '🖼️'}</span>
                    <h2 className="text-amber-600 dark:text-amber-500 font-bold text-base">
                      {capturePhase === 'encoding' ? 'Codificando vídeo...' : 'Convirtiendo frames...'}
                    </h2>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 text-xs font-mono">
                    {capturePhase === 'encoding' ? 'Generando MP4 con H.264' : 'Convirtiendo raw → TIFF'} — {Math.round(captureProgress * 100)}%
                  </p>
                  <div className="h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 to-amber-400 rounded-full transition-all duration-300"
                      style={{ width: `${captureProgress * 100}%` }}
                    />
                  </div>
                  <p className="text-zinc-500 dark:text-zinc-600 text-xs font-mono text-center">No cierres la aplicación</p>
                </div>
              </Card>
            </div>
          )}
        </div>

        {/* Right control panel */}
        <div className="w-56 bg-zinc-50 dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-y-auto flex-shrink-0">
          <div className="p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between h-5">
              <span className="text-xs font-bold text-amber-500 font-mono uppercase">Controles</span>
              {cameraConnected && <Badge label="CONECTADO" variant="teal" />}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center h-4 mb-1 mt-1">
                <span className="text-xs text-zinc-500 font-mono">Exposición</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleAutoExposureToggle}
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono border ${
                      params.autoExposure 
                        ? 'bg-amber-600/20 text-amber-600 dark:text-amber-500 border-amber-600/50' 
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-300 dark:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-300'
                    }`}
                  >
                    AUTO
                  </button>
                  {params.autoExposure ? (
                    <span className="text-xs text-zinc-900 dark:text-zinc-200 font-mono w-16 text-right">AUTO</span>
                  ) : isEditingExp ? (
                    <div className="flex items-center">
                      <input
                        type="number"
                        min={params.minExposure}
                        max={params.maxExposure}
                        step={10}
                        value={expEditValue}
                        onChange={(e) => setExpEditValue(e.target.value)}
                        onBlur={handleExpBlurOrEnter}
                        onKeyDown={handleExpKeyDown}
                        className="text-xs font-mono bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded px-1 w-16 text-right outline-none"
                        autoFocus
                      />
                      <span className="text-xs text-zinc-600 dark:text-zinc-200 font-mono ml-0.5">µs</span>
                    </div>
                  ) : (
                    <span 
                      className="text-xs text-zinc-900 dark:text-zinc-200 font-mono cursor-text hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded px-1 -mx-1"
                      onClick={() => setIsEditingExp(true)}
                    >
                      {params.exposure}µs
                    </span>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={params.minExposure}
                max={params.maxExposure}
                step={10}
                value={params.exposure}
                onChange={e => handleParamChange('exposure', Number(e.target.value))}
                disabled={params.autoExposure}
                className={`w-full cursor-pointer ${params.autoExposure ? 'opacity-50' : ''}`}
              />
            </div>
            <Slider label="Ganancia" value={params.gain} min={0} max={510} step={1}
              onChange={v => handleParamChange('gain', v)} />
            <Slider label="Gama" value={params.gamma} min={1} max={100} step={1}
              onChange={v => handleParamChange('gamma', v)} />
            
            {/* White Balance Section */}
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-col gap-2">
              <div className="mb-1">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Balance de Blancos</span>
              </div>
              <Slider label="Rojo" value={params.wbR} min={1} max={99} step={1}
                disabled={params.autoWB} onChange={v => handleParamChange('wbR', v)} />
              <Slider label="Verde" value={params.wbG} min={1} max={99} step={1}
                disabled={params.autoWB} onChange={v => handleParamChange('wbG', v)} />
              <Slider label="Azul" value={params.wbB} min={1} max={99} step={1}
                disabled={params.autoWB} onChange={v => handleParamChange('wbB', v)} />
            </div>

            {/* ROI */}
            {cameraType === 'svbony' && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-col gap-2">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">ROI (Res {svbInfo?.width}x{svbInfo?.height})</span>
                <div className="flex flex-col gap-2">
                  <Button 
                    onClick={() => setIsDrawingROI(!isDrawingROI)} 
                    variant={isDrawingROI ? 'primary' : 'ghost'}
                    className="w-full text-xs"
                    label={isDrawingROI ? 'Cancelar Dibujo' : 'Dibujar ROI'}
                  />
                  <Button 
                    onClick={handleResetROI} 
                    variant="ghost"
                    className="w-full text-xs"
                    label="Resetear Full Res"
                  />
                </div>
              </div>
            )}

            {/* Histogram & Seeing */}
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Histograma</span>
                <div className="flex items-center gap-2">
                  {isOverexposedUI && <Badge label="SOBREEXP" variant="red" />}
                </div>
              </div>
              <div className="flex items-end gap-0 h-16 bg-zinc-100 dark:bg-zinc-950 rounded p-1 overflow-hidden border border-zinc-200 dark:border-zinc-900">
                {(histData.length > 0 ? histData : Array(32).fill(0)).map((v, i) => (
                  <div
                    key={i}
                    className="flex-1"
                    style={{
                      height: `${Math.min(100, Math.max(1, (v / scaleMax) * 100))}%`,
                      backgroundColor: i >= 30 ? '#FF5F57' : (i >= 20 ? '#1D9E75' : '#1D9E75cc'),
                    }}
                  />
                ))}
              </div>
              <div className="flex justify-between mt-1 px-0.5">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-600 font-mono">0</span>
                <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">128</span>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-600 font-mono">255</span>
              </div>
              
              {mode === 'live' && (
                <div className="mt-3 flex items-center justify-between px-1">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-500 font-mono">Asistente de enfoque</span>
                  <button
                    onClick={() => setFocusAssist(!focusAssist)}
                    className={`relative inline-flex h-3.5 w-7 shrink-0 items-center rounded-full transition-colors ${focusAssist ? 'bg-teal-600 dark:bg-teal-500' : 'bg-zinc-300 dark:bg-zinc-700'}`}
                  >
                    <span className={`pointer-events-none inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${focusAssist ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              )}
            </div>

            {/* Mount Tracking */}
            {mountConnected && cameraConnected && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-amber-500 font-mono uppercase">Montura</span>
                  <span className="text-[10px] text-zinc-500 font-mono">(experimental)</span>
                </div>
                {experimentalFeatures && (
                  <Button 
                    onClick={handleToggleTracking} 
                    variant={sunTracking ? 'danger' : 'secondary'}
                    className="w-full text-xs"
                    label={
                      !sunTracking 
                        ? 'Activar Tracking' 
                        : trackingStatus === 'centering' 
                          ? 'Centrando sol...' 
                          : 'Tracking'
                    }
                  />
                )}
              </div>
            )}

            {/* Capture section */}
            {mode === 'capture' && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex flex-col gap-3">
                <span className="text-xs font-bold text-amber-500 font-mono uppercase">Captura</span>
                
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-500 font-mono">Carpeta de Salida</span>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-xs text-zinc-700 dark:text-zinc-300 font-mono bg-zinc-100 dark:bg-zinc-950 p-1.5 rounded border border-zinc-200 dark:border-zinc-800 truncate" title={outputDir}>
                      {outputDir}
                    </span>
                    <Button 
                      label="..." 
                      onClick={async () => {
                        const api = (window as any).heliocap;
                        if (api?.app?.selectFolder) {
                          const dir = await api.app.selectFolder();
                          if (dir) setOutputDir(dir);
                        }
                      }} 
                      size="sm" 
                      variant="ghost" 
                    />
                  </div>
                </div>

                <Input label="Frames" value={frames} onChange={v => setFrames(Number(v))} type="number" unit="fr" />
                {capturing ? (
                  <>
                    <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded overflow-hidden">
                      <div className="h-full bg-amber-500 transition-all rounded" style={{ width: `${captureProgress * 100}%` }} />
                    </div>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono text-center">{Math.round(captureProgress * 100)}%</span>
                    <Button label="Detener" onClick={handleStopCapture} variant="danger" size="sm" />
                  </>
                ) : (
                  <Button label="Iniciar Captura" onClick={handleStartCapture} disabled={!cameraConnected} size="sm" />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
