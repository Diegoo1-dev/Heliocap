import React, { useEffect, useState, useRef, useMemo } from 'react'
import { useAppStore } from '../stores/appStore'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { Input } from '../components/Input'

const api = () => (window as any).heliocap

// ── Icons ──
const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
)

const FolderIcon = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
)

const VideoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
  </svg>
)

const ImageIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
    <circle cx="8.5" cy="8.5" r="1.5"/>
    <polyline points="21 15 16 10 5 21"/>
  </svg>
)

const FileTextIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
  </svg>
)

const EditIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)

const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
    <line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
  </svg>
)

const RefreshIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
  </svg>
)

const PlayIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="5 3 19 12 5 21 5 3"/>
  </svg>
)

const PauseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
  </svg>
)

const ChevronLeftIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="15 18 9 12 15 6"/>
  </svg>
)

const ChevronRightIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
)

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
)

const ZoomInIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
  </svg>
)

const ZoomOutIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>
  </svg>
)

const MaximizeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
)

const MinimizeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7" />
  </svg>
)

// ── Formatter Helpers ──
const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

const formatDate = (timestamp: number) => {
  const d = new Date(timestamp)
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const getBasename = (path: string) => {
  if (!path) return ''
  return path.split(/[\\/]/).pop() || ''
}

// ── Components ──
export const FilesScreen: React.FC = () => {
  const { outputDir, setOutputDir } = useAppStore()

  // State variables
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [freeSpace, setFreeSpace] = useState<number>(0)

  // Session details sub-views
  const [activeTab, setActiveTab] = useState<'video' | 'images' | 'technical'>('video')
  const [isEditingName, setIsEditingName] = useState(false)
  const [editNameValue, setEditNameValue] = useState('')

  // Gallery (TIFF) images
  const [sessionImages, setSessionImages] = useState<any[]>([])
  const [imagesLoading, setImagesLoading] = useState(false)
  const [imagePage, setImagePage] = useState(1)
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({}) // Cache base64 previews
  const imagesPerPage = 12

  // Lightbox
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [lightboxScale, setLightboxScale] = useState(1)
  const [fullImageBase64, setFullImageBase64] = useState<string | null>(null)
  const [fullImageLoading, setFullImageLoading] = useState(false)
  const [fullImageError, setFullImageError] = useState<string | null>(null)

  // Custom Video Player states
  const videoRef = useRef<HTMLVideoElement>(null)
  const videoContainerRef = useRef<HTMLDivElement>(null)
  const [isVideoPlaying, setIsVideoPlaying] = useState(false)
  const [videoDuration, setVideoDuration] = useState(0)
  const [videoCurrentTime, setVideoCurrentTime] = useState(0)
  const [videoLoop, setVideoLoop] = useState(true)
  const [videoVolume, setVideoVolume] = useState(0.8)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Confirmation Modals
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deletingGroup, setDeletingGroup] = useState<'raw' | 'ser' | 'tiff' | 'mp4' | null>(null)

  const handleDeleteGroup = async (group: 'raw' | 'ser' | 'tiff' | 'mp4') => {
    if (!activeSession) return
    const a = api()
    let res = { ok: false, error: 'API no disponible' }

    if (group === 'raw' && a?.files?.deleteRaw) {
      res = await a.files.deleteRaw(activeSession.path)
    } else if (group === 'ser' && a?.files?.deleteSer && activeSession.serPath) {
      res = await a.files.deleteSer(activeSession.serPath)
    } else if (group === 'tiff' && a?.files?.deleteTiffs && activeSession.imagesDir) {
      res = await a.files.deleteTiffs(activeSession.imagesDir)
    } else if (group === 'mp4' && a?.files?.deleteMp4 && activeSession.mp4Path) {
      res = await a.files.deleteMp4(activeSession.mp4Path)
    }

    if (res.ok) {
      setDeletingGroup(null)
      await loadSessions()
      if (group === 'tiff') {
        setSessionImages([])
        setThumbnails({})
      }
    } else {
      alert(`Error al eliminar: ${res.error}`)
    }
  }

  // Memoized current active session
  const activeSession = useMemo(() => {
    return sessions.find(s => s.path === selectedSessionId) || null
  }, [sessions, selectedSessionId])

  // Fetch all sessions from disk
  const loadSessions = async (refreshSelect = false) => {
    setLoading(true)
    const a = api()
    if (a?.files?.listSessions) {
      const list = await a.files.listSessions(outputDir)
      setSessions(list)
      
      // Keep selection or auto-select first
      if (list.length > 0) {
        if (!selectedSessionId || refreshSelect || !list.some(s => s.path === selectedSessionId)) {
          setSelectedSessionId(list[0].path)
        }
      } else {
        setSelectedSessionId(null)
      }
    }
    
    // Also load disk free space
    if (a?.app?.getFreeSpace) {
      const space = await a.app.getFreeSpace(outputDir)
      setFreeSpace(space)
    }
    setLoading(false)
  }

  // Load files when outputDir changes
  useEffect(() => {
    loadSessions()
  }, [outputDir])

  // When session changes, reload session files, images, reset lightbox/video player
  useEffect(() => {
    if (!activeSession) {
      setSessionImages([])
      setThumbnails({})
      return
    }

    // Default to the tab that has content
    if (activeSession.mp4Path) {
      setActiveTab('video')
    } else if (activeSession.imagesCount > 0) {
      setActiveTab('images')
    } else {
      setActiveTab('technical')
    }

    setIsEditingName(false)
    setEditNameValue(activeSession.name)
    setImagePage(1)
    
    // Load Images
    loadSessionImages()
    
    // Reset video player states
    setIsVideoPlaying(false)
    setVideoCurrentTime(0)
    setVideoDuration(0)
  }, [selectedSessionId])

  // Load TIFF frames inside the selected session
  const loadSessionImages = async () => {
    if (!activeSession?.imagesDir) {
      setSessionImages([])
      return
    }
    setImagesLoading(true)
    const a = api()
    if (a?.files?.listImages) {
      const images = await a.files.listImages(activeSession.imagesDir)
      setSessionImages(images)
    }
    setImagesLoading(false)
  }

  // Paginated TIFF images
  const paginatedImages = useMemo(() => {
    const start = (imagePage - 1) * imagesPerPage
    return sessionImages.slice(start, start + imagesPerPage)
  }, [sessionImages, imagePage])

  const totalImagePages = Math.ceil(sessionImages.length / imagesPerPage)

  // Fetch TIFF base64 thumbnails on demand for currently visible page
  useEffect(() => {
    if (paginatedImages.length === 0) return

    const loadThumbnails = async () => {
      const a = api()
      if (!a?.files?.readTiffPreview) return

      for (const img of paginatedImages) {
        if (thumbnails[img.path]) continue // Skip cached

        // Read thumbnail preview
        const base64 = await a.files.readTiffPreview(img.path)
        if (base64) {
          setThumbnails(prev => ({ ...prev, [img.path]: base64 }))
        }
      }
    }
    loadThumbnails()
  }, [paginatedImages])

  // Directory Picker
  const handleSelectOutputDir = async () => {
    const a = api()
    if (a?.app?.selectFolder) {
      const dir = await a.app.selectFolder()
      if (dir) {
        setOutputDir(dir)
      }
    }
  }

  // Rename Session
  const handleRename = async () => {
    if (!activeSession || !editNameValue || editNameValue.trim() === '' || editNameValue === activeSession.name) {
      setIsEditingName(false)
      return
    }

    const a = api()
    if (a?.files?.renameSession) {
      const res = await a.files.renameSession(activeSession.path, editNameValue.trim())
      if (res.ok) {
        setSelectedSessionId(res.newPath)
        // Refresh sessions list
        loadSessions()
      } else {
        alert(`Error al renombrar: ${res.error}`)
      }
    }
    setIsEditingName(false)
  }

  // Delete Session
  const handleDeleteSession = async () => {
    if (!activeSession) return
    const a = api()
    if (a?.files?.deleteSession) {
      const res = await a.files.deleteSession(activeSession.path)
      if (res.ok) {
        setShowDeleteModal(false)
        loadSessions(true)
      } else {
        alert(`Error al eliminar: ${res.error}`)
      }
    }
  }

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    if (!search.trim()) return sessions
    const s = search.toLowerCase()
    return sessions.filter(sess => sess.name.toLowerCase().includes(s))
  }, [sessions, search])

  // Custom Video Player Control Methods
  const handlePlayPause = () => {
    const video = videoRef.current
    if (!video) return
    if (isVideoPlaying) {
      video.pause()
      setIsVideoPlaying(false)
    } else {
      video.play().catch(() => {})
      setIsVideoPlaying(true)
    }
  }

  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (!video) return
    setVideoCurrentTime(video.currentTime)
  }

  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    setVideoDuration(video.duration)
  }

  const handleTimelineChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current
    if (!video) return
    const time = Number(e.target.value)
    video.currentTime = time
    setVideoCurrentTime(time)
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current
    if (!video) return
    const vol = Number(e.target.value)
    video.volume = vol
    setVideoVolume(vol)
  }

  const handleFullscreen = () => {
    if (!videoContainerRef.current) return
    if (document.fullscreenElement) {
      document.exitFullscreen()
    } else {
      videoContainerRef.current.requestFullscreen().catch((err) => {
        console.error('Error entering fullscreen:', err)
      })
    }
  }

  // Lightbox Navigation
  const handlePrevImage = () => {
    if (lightboxIndex === null) return
    setLightboxScale(1)
    setLightboxIndex(prev => (prev !== null && prev > 0 ? prev - 1 : sessionImages.length - 1))
  }

  const handleNextImage = () => {
    if (lightboxIndex === null) return
    setLightboxScale(1)
    setLightboxIndex(prev => (prev !== null && prev < sessionImages.length - 1 ? prev + 1 : 0))
  }

  // Keyboard navigation for Lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return
      if (e.key === 'ArrowLeft') handlePrevImage()
      if (e.key === 'ArrowRight') handleNextImage()
      if (e.key === 'Escape') setLightboxIndex(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lightboxIndex, sessionImages])

  // Fullscreen change listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  // Load full resolution image on the fly for Lightbox
  useEffect(() => {
    if (lightboxIndex === null || !sessionImages[lightboxIndex]) {
      setFullImageBase64(null)
      setFullImageError(null)
      return
    }

    let isCurrent = true
    const loadFullImage = async () => {
      setFullImageLoading(true)
      setFullImageError(null)
      setFullImageBase64(null)
      try {
        const a = api()
        const imgPath = sessionImages[lightboxIndex].path
        if (a?.files?.readTiffFull) {
          const base64 = await a.files.readTiffFull(imgPath)
          if (isCurrent) {
            if (base64) {
              setFullImageBase64(base64)
            } else {
              setFullImageError('No se pudo decodificar la imagen en alta resolución')
            }
          }
        } else {
          if (isCurrent) {
            setFullImageError('La API del visor de archivos no está disponible')
          }
        }
      } catch (err: any) {
        console.error('Error loading full image:', err)
        if (isCurrent) {
          setFullImageError(err?.message || 'Error al cargar la imagen en alta resolución')
        }
      } finally {
        if (isCurrent) {
          setFullImageLoading(false)
        }
      }
    }

    loadFullImage()

    return () => {
      isCurrent = false
    }
  }, [lightboxIndex, sessionImages])

  return (
    <div className="flex h-full w-full bg-zinc-50 dark:bg-zinc-950 overflow-hidden font-sans text-zinc-900 dark:text-zinc-100">
      
      {/* ── LEFT SIDEBAR: SESSIONS LIST ── */}
      <div className="w-80 flex flex-col border-r border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950/70 flex-shrink-0">
        
        {/* Sidebar Header & Path Config */}
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 font-sans tracking-wide">Capturas en Disco</h2>
            <button 
              onClick={() => loadSessions()}
              className="p-1.5 text-zinc-400 hover:text-amber-500 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              title="Refrescar carpetas"
            >
              <RefreshIcon />
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-zinc-500 dark:text-zinc-500 font-mono uppercase tracking-wide">Directorio Raíz</span>
            <div className="flex items-center gap-1.5">
              <span 
                className="flex-1 text-[11px] text-zinc-700 dark:text-zinc-300 font-mono bg-white dark:bg-zinc-900 px-2 py-1.5 rounded border border-zinc-200 dark:border-zinc-800 truncate"
                title={outputDir}
              >
                {outputDir}
              </span>
              <button 
                onClick={handleSelectOutputDir}
                className="px-2 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-amber-500 hover:text-amber-500 rounded transition-all shrink-0"
              >
                Cambiar
              </button>
            </div>
          </div>

          {/* Search bar */}
          <div className="relative">
            <input
              type="text"
              placeholder="Buscar sesión..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500 transition-colors"
            />
            <span className="absolute left-2.5 top-2.5 text-zinc-400">
              <SearchIcon />
            </span>
          </div>
        </div>

        {/* Sessions list */}
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 font-mono">
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-amber-500 border-t-transparent mr-2"></div>
              Cargando sesiones...
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
              <FolderIcon className="w-8 h-8 text-zinc-400 dark:text-zinc-600 mb-2 opacity-50" />
              <span className="text-xs text-zinc-500 dark:text-zinc-500 font-mono">No se han encontrado sesiones de captura</span>
            </div>
          ) : (
            filteredSessions.map(session => {
              const isSelected = session.path === selectedSessionId
              return (
                <div
                  key={session.path}
                  onClick={() => setSelectedSessionId(session.path)}
                  className={`group p-3 rounded-lg border cursor-pointer transition-all flex flex-col gap-1.5 ${
                    isSelected
                      ? 'border-amber-500/60 bg-amber-500/5 dark:bg-amber-500/10 shadow-[0_0_12px_rgba(245,158,11,0.05)]'
                      : 'border-zinc-200 dark:border-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span 
                      className={`text-xs font-bold leading-tight truncate flex-1 transition-colors ${
                        isSelected 
                          ? 'text-amber-600 dark:text-amber-400' 
                          : 'text-zinc-900 dark:text-zinc-200 group-hover:text-amber-600 dark:group-hover:text-amber-500'
                      }`}
                      title={session.name}
                    >
                      {session.name}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono shrink-0">
                      {formatBytes(session.size)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-500 font-mono">
                      {formatDate(session.createdTime)}
                    </span>
                  </div>

                  {/* Format Pills */}
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {session.hasRaw && (
                      <span className="px-1 py-0.5 text-[8px] font-mono rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        RAW
                      </span>
                    )}
                    {session.imagesCount > 0 && (
                      <span className="px-1 py-0.5 text-[8px] font-mono rounded bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
                        TIFF ({session.imagesCount})
                      </span>
                    )}
                    {session.mp4Path && (
                      <span className="px-1 py-0.5 text-[8px] font-mono rounded bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400">
                        MP4
                      </span>
                    )}
                    {session.serPath && (
                      <span className="px-1 py-0.5 text-[8px] font-mono rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                        SER
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Free space stats */}
        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950/90 flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-zinc-500">Espacio Libre:</span>
            <span className="font-bold text-zinc-700 dark:text-zinc-300">{formatBytes(freeSpace)}</span>
          </div>
          <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div 
              className="bg-amber-500 h-full rounded-full transition-all duration-500" 
              style={{ width: `${Math.min(100, Math.max(5, (freeSpace / (500 * 1024 * 1024 * 1024)) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* ── RIGHT MAIN PANEL: SESSION DETAILS & PREVIEW ── */}
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-zinc-950 relative">
        
        {/* EMPTY STATE */}
        {!activeSession ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-300">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-amber-500/10 dark:bg-amber-500/5 rounded-full blur-3xl w-48 h-48 -translate-x-1/4 -translate-y-1/4" />
              <div className="w-20 h-20 rounded-full border border-zinc-200 dark:border-zinc-800 flex items-center justify-center bg-zinc-50 dark:bg-zinc-900 shadow-sm relative">
                <FolderIcon className="w-10 h-10 text-amber-500/70" />
              </div>
            </div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-200 mb-2">Administrador de Archivos</h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm leading-relaxed mb-6">
              Selecciona una sesión de captura en la lista lateral para explorar archivos y reproducir vídeos solares.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden animate-in fade-in duration-300">
            
            {/* Session Header */}
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex-shrink-0 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                
                {/* Editable Title */}
                <div className="flex-1 flex flex-col gap-1 min-w-0">
                  {isEditingName ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editNameValue}
                        onChange={e => setEditNameValue(e.target.value)}
                        onBlur={handleRename}
                        onKeyDown={e => e.key === 'Enter' && handleRename()}
                        className="text-xl font-bold bg-zinc-100 dark:bg-zinc-900 border border-amber-500 rounded px-2 py-0.5 focus:outline-none text-zinc-900 dark:text-zinc-100 min-w-[200px] max-w-md"
                        autoFocus
                      />
                      <Button label="Guardar" onClick={handleRename} size="xs" />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 group max-w-xl">
                      <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 truncate font-sans tracking-tight">
                        {activeSession.name}
                      </h1>
                      <button 
                        onClick={() => {
                          setEditNameValue(activeSession.name)
                          setIsEditingName(true)
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-amber-500 rounded transition-all"
                        title="Renombrar carpeta"
                      >
                        <EditIcon />
                      </button>
                    </div>
                  )}

                  <span className="text-xs font-mono text-zinc-400 break-all select-all">
                    {activeSession.path}
                  </span>
                </div>

                {/* Main Action Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      const a = api()
                      a?.files?.openInExplorer(activeSession.path)
                    }}
                    className="h-9 px-4 rounded-md text-xs font-bold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-500 shadow-sm transition-all"
                  >
                    Abrir Carpeta
                  </button>

                  <button
                    onClick={() => setShowDeleteModal(true)}
                    className="h-9 w-9 flex items-center justify-center rounded-md border border-red-500/30 text-red-500 hover:bg-red-500/10 transition-all shrink-0"
                    title="Eliminar sesión"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex gap-2 border-b border-zinc-100 dark:border-zinc-800/60">
                <button
                  onClick={() => setActiveTab('video')}
                  className={`pb-2.5 px-4 text-xs font-bold font-sans border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === 'video'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                  }`}
                >
                  <VideoIcon />
                  <span>Vídeos</span>
                  {activeSession.mp4Path && (
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('images')}
                  className={`pb-2.5 px-4 text-xs font-bold font-sans border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === 'images'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                  }`}
                >
                  <ImageIcon />
                  <span>Imágenes TIFF ({activeSession.imagesCount})</span>
                </button>

                <button
                  onClick={() => setActiveTab('technical')}
                  className={`pb-2.5 px-4 text-xs font-bold font-sans border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === 'technical'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                  }`}
                >
                  <FileTextIcon />
                  <span>Logs y Archivos</span>
                </button>
              </div>
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto p-6 min-h-0 bg-zinc-50/50 dark:bg-zinc-950/10">
              
              {/* TAB 1: VIDEOS */}
              {activeTab === 'video' && (
                <div className="h-full flex flex-col gap-6">
                  {activeSession.mp4Path ? (
                    <div className="flex flex-col lg:flex-row gap-6 max-w-5xl">
                      
                      {/* Premium Embedded Video Player */}
                      <div 
                        ref={videoContainerRef}
                        className={`flex-1 flex flex-col bg-black dark:bg-zinc-900 overflow-hidden relative group/player ${
                          isFullscreen ? 'w-screen h-screen rounded-none border-none' : 'rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-lg'
                        }`}
                      >
                        <video
                          ref={videoRef}
                          src={`media://local/video.mp4?path=${encodeURIComponent(activeSession.mp4Path)}`}
                          loop={videoLoop}
                          onTimeUpdate={handleTimeUpdate}
                          onLoadedMetadata={handleLoadedMetadata}
                          onClick={handlePlayPause}
                          className={`w-full object-contain ${isFullscreen ? 'flex-1 h-full' : 'aspect-video'}`}
                        />

                        {/* Custom Control Bar overlay */}
                        <div className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent opacity-0 group-hover/player:opacity-100 transition-opacity duration-300 flex flex-col gap-3">
                          
                          {/* Timeline Slider */}
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={0}
                              max={videoDuration || 100}
                              step={0.01}
                              value={videoCurrentTime}
                              onChange={handleTimelineChange}
                              className="w-full h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-amber-500 focus:outline-none"
                            />
                          </div>

                          {/* Controls Row */}
                          <div className="flex items-center justify-between text-white">
                            <div className="flex items-center gap-4">
                              {/* Play / Pause */}
                              <button 
                                onClick={handlePlayPause}
                                className="p-1 hover:text-amber-500 transition-colors"
                              >
                                {isVideoPlaying ? <PauseIcon /> : <PlayIcon />}
                              </button>

                              {/* Time Display */}
                              <span className="text-xs font-mono">
                                {videoCurrentTime.toFixed(1)}s / {videoDuration.toFixed(1)}s
                              </span>
                            </div>

                            <div className="flex items-center gap-4">
                              {/* Loop Toggle */}
                              <button
                                onClick={() => setVideoLoop(!videoLoop)}
                                className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border transition-all ${
                                  videoLoop
                                    ? 'border-amber-500 text-amber-500 bg-amber-500/10'
                                    : 'border-zinc-600 text-zinc-400 hover:border-zinc-400'
                                }`}
                              >
                                BUCLE
                              </button>

                              {/* Volume */}
                              <div className="flex items-center gap-1.5 group/volume">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>
                                </svg>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={videoVolume}
                                  onChange={handleVolumeChange}
                                  className="w-16 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                                />
                              </div>

                              {/* Fullscreen Button */}
                              <button
                                onClick={handleFullscreen}
                                className="p-1 hover:text-amber-500 transition-colors text-zinc-400"
                                title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                              >
                                {isFullscreen ? <MinimizeIcon /> : <MaximizeIcon />}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Video Specifications & Stacking Guide */}
                      <div className="w-full lg:w-80 flex flex-col gap-4">
                        <Card className="flex flex-col gap-4">
                          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Especificaciones de Vídeo</h3>
                          <div className="flex flex-col gap-3 text-xs font-mono">
                            <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
                              <span className="text-zinc-500">Formato:</span>
                              <span className="font-bold text-zinc-800 dark:text-zinc-200">MP4 (H.264)</span>
                            </div>
                            <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
                              <span className="text-zinc-500">Ruta:</span>
                              <span className="font-bold text-zinc-800 dark:text-zinc-200 truncate max-w-[160px]" title={activeSession.mp4Path}>
                                {getBasename(activeSession.mp4Path)}
                              </span>
                            </div>
                            {activeSession.serPath && (
                              <div className="flex flex-col gap-1 pt-1">
                                <div className="flex justify-between">
                                  <span className="text-zinc-500">Vídeo SER Raw:</span>
                                  <span className="font-bold text-indigo-500">Disponible</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </Card>
                      </div>

                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-950">
                      <VideoIcon />
                      <h4 className="text-sm font-bold mt-3 mb-1">Sin vídeo generado</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-500 max-w-xs leading-relaxed">
                        Esta sesión no generó un archivo .mp4. Puedes configurar la generación automática de vídeo en la pestaña Ajustes.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: IMAGES (TIFF) GALLERY */}
              {activeTab === 'images' && (
                <div className="flex flex-col gap-6">
                  {sessionImages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-950">
                      <ImageIcon />
                      <h4 className="text-sm font-bold mt-3 mb-1">Sin capturas individuales</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-500 max-w-xs leading-relaxed">
                        No se han encontrado fotogramas TIFF en el directorio de imágenes.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-6">
                      
                      {/* Grid */}
                      {imagesLoading ? (
                        <div className="text-center py-12 text-xs font-mono text-zinc-500">
                          Cargando miniaturas...
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                          {paginatedImages.map((img, idx) => {
                            const indexInFullList = (imagePage - 1) * imagesPerPage + idx
                            const base64 = thumbnails[img.path]

                            return (
                              <div
                                key={img.path}
                                onClick={() => setLightboxIndex(indexInFullList)}
                                className="group relative aspect-video rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 cursor-pointer shadow-sm hover:border-amber-500/60 hover:shadow-[0_0_12px_rgba(245,158,11,0.08)] transition-all flex items-center justify-center"
                              >
                                {base64 ? (
                                  <img
                                    src={base64}
                                    alt={img.name}
                                    className="w-full h-full object-cover select-none group-hover:scale-105 transition-all duration-300"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center gap-1.5 text-zinc-400 dark:text-zinc-600 font-mono text-[9px]">
                                    <div className="w-4 h-4 border border-zinc-400 dark:border-zinc-600 border-t-transparent rounded-full animate-spin" />
                                    <span>TIFF</span>
                                  </div>
                                )}

                                {/* Overlay Detail */}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-2.5 flex items-end justify-between text-white">
                                  <span className="text-[10px] font-mono truncate max-w-[120px]" title={img.name}>
                                    {img.name}
                                  </span>
                                  <span className="text-[9px] font-mono bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1 rounded">
                                    #{indexInFullList + 1}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* Pagination Controls */}
                      {totalImagePages > 1 && (
                        <div className="flex items-center justify-center gap-4 border-t border-zinc-200 dark:border-zinc-800 pt-4 mt-2">
                          <button
                            onClick={() => setImagePage(p => Math.max(1, p - 1))}
                            disabled={imagePage === 1}
                            className={`p-1 rounded transition-colors ${
                              imagePage === 1
                                ? 'text-zinc-300 dark:text-zinc-700 cursor-not-allowed'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <ChevronLeftIcon />
                          </button>
                          
                          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-500">
                            Página <span className="font-bold text-zinc-900 dark:text-zinc-300">{imagePage}</span> de {totalImagePages}
                          </span>

                          <button
                            onClick={() => setImagePage(p => Math.min(totalImagePages, p + 1))}
                            disabled={imagePage === totalImagePages}
                            className={`p-1 rounded transition-colors ${
                              imagePage === totalImagePages
                                ? 'text-zinc-300 dark:text-zinc-700 cursor-not-allowed'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <ChevronRightIcon />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: TECHNICAL DATA & LOGS */}
              {activeTab === 'technical' && (
                <div className="flex flex-col gap-6 max-w-4xl">
                  
                  {/* File sizes and counts table */}
                  <Card className="overflow-hidden p-0 border border-zinc-200 dark:border-zinc-800">
                    <div className="p-4 bg-zinc-100 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-200 uppercase tracking-wide">Desglose de Archivos</span>
                    </div>

                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs font-mono">
                      <div className="flex justify-between items-center p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors">
                        <span className="text-zinc-500">Carpeta de Sesión</span>
                        <span className="font-bold text-zinc-800 dark:text-zinc-200 break-all select-all">{activeSession.path}</span>
                      </div>
                      
                      {activeSession.hasRaw && (
                        <div className="flex justify-between items-center p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <div className="flex flex-col">
                            <span className="text-zinc-800 dark:text-zinc-200 font-bold">raw/frames.raw</span>
                            <span className="text-[10px] text-zinc-400 font-sans mt-0.5">Búfer crudo binario de fotogramas del sensor de la cámara</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-zinc-700 dark:text-zinc-300 font-mono">{formatBytes(activeSession.rawSize)}</span>
                            {deletingGroup === 'raw' ? (
                              <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                <span className="text-[10px] text-red-500 font-sans font-bold">¿Eliminar?</span>
                                <button
                                  onClick={() => handleDeleteGroup('raw')}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold transition-all shadow-sm"
                                >
                                  Sí
                                </button>
                                <button
                                  onClick={() => setDeletingGroup(null)}
                                  className="px-2 py-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded text-[10px] font-bold transition-all"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeletingGroup('raw')}
                                className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded transition-all"
                                title="Eliminar archivo RAW"
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {activeSession.mp4Path && (
                        <div className="flex justify-between items-center p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <div className="flex flex-col">
                            <span className="text-zinc-800 dark:text-zinc-200 font-bold">video/{getBasename(activeSession.mp4Path)}</span>
                            <span className="text-[10px] text-zinc-400 font-sans mt-0.5">Vídeo comprimido de revisión rápida</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-zinc-700 dark:text-zinc-300 font-mono">
                              {formatBytes(activeSession.mp4Size || 0)}
                            </span>
                            {deletingGroup === 'mp4' ? (
                              <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                <span className="text-[10px] text-red-500 font-sans font-bold">¿Eliminar?</span>
                                <button
                                  onClick={() => handleDeleteGroup('mp4')}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold transition-all shadow-sm"
                                >
                                  Sí
                                </button>
                                <button
                                  onClick={() => setDeletingGroup(null)}
                                  className="px-2 py-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded text-[10px] font-bold transition-all"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeletingGroup('mp4')}
                                className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded transition-all"
                                title="Eliminar archivo MP4"
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {activeSession.serPath && (
                        <div className="flex justify-between items-center p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <div className="flex flex-col">
                            <span className="text-zinc-800 dark:text-zinc-200 font-bold">video/{getBasename(activeSession.serPath)}</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-zinc-700 dark:text-zinc-300 font-mono">
                              {formatBytes(activeSession.serSize || 0)}
                            </span>
                            {deletingGroup === 'ser' ? (
                              <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                <span className="text-[10px] text-red-500 font-sans font-bold">¿Eliminar?</span>
                                <button
                                  onClick={() => handleDeleteGroup('ser')}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold transition-all shadow-sm"
                                >
                                  Sí
                                </button>
                                <button
                                  onClick={() => setDeletingGroup(null)}
                                  className="px-2 py-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded text-[10px] font-bold transition-all"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeletingGroup('ser')}
                                className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded transition-all"
                                title="Eliminar archivo SER"
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {activeSession.imagesCount > 0 && (
                        <div className="flex justify-between items-center p-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors">
                          <div className="flex flex-col">
                            <span className="text-amber-600 dark:text-amber-500 font-bold">image/ (*.tiff)</span>
                            <span className="text-[10px] text-zinc-400 font-sans mt-0.5">Directorio con fotogramas TIFF individuales</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-zinc-700 dark:text-zinc-300 font-mono">
                              {activeSession.imagesCount} archivos TIFF
                            </span>
                            {deletingGroup === 'tiff' ? (
                              <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                <span className="text-[10px] text-red-500 font-sans font-bold">¿Eliminar?</span>
                                <button
                                  onClick={() => handleDeleteGroup('tiff')}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold transition-all shadow-sm"
                                >
                                  Sí
                                </button>
                                <button
                                  onClick={() => setDeletingGroup(null)}
                                  className="px-2 py-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded text-[10px] font-bold transition-all"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeletingGroup('tiff')}
                                className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded transition-all"
                                title="Eliminar grupo de imágenes TIFF"
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              )}

            </div>
          </div>
        )}

      </div>

      {/* ── LIGHTBOX (FULL-SCREEN PREVIEW WITH INTERACTION) ── */}
      {lightboxIndex !== null && sessionImages[lightboxIndex] && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-md animate-in fade-in duration-200 justify-between select-none">
          
          {/* Header */}
          <div className="flex items-center justify-between p-4 bg-gradient-to-b from-black/80 to-transparent text-white w-full">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-mono text-zinc-400">Visor de Frames TIFF</span>
              <span className="text-sm font-bold truncate max-w-md">{sessionImages[lightboxIndex].name}</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-amber-500 bg-amber-500/10 px-2 py-1.5 rounded border border-amber-500/20">
                Frame {lightboxIndex + 1} de {sessionImages.length}
              </span>
              
              <button
                onClick={() => setLightboxScale(s => Math.min(6, s + 0.5))}
                className="p-2 hover:text-amber-500 transition-colors"
                title="Acercar zoom"
              >
                <ZoomInIcon />
              </button>

              <button
                onClick={() => setLightboxScale(s => Math.max(1, s - 0.5))}
                className="p-2 hover:text-amber-500 transition-colors"
                title="Alejar zoom"
              >
                <ZoomOutIcon />
              </button>

              <button
                onClick={() => setLightboxIndex(null)}
                className="p-2 hover:text-red-500 transition-colors"
                title="Cerrar visor"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {/* Core Image Area */}
          <div className="flex-1 w-full flex items-center justify-center relative p-8 overflow-hidden">
            
            {/* Left navigation btn */}
            <button
              onClick={handlePrevImage}
              className="absolute left-6 z-[110] w-12 h-12 rounded-full bg-zinc-900/60 text-white border border-zinc-800 hover:border-amber-500 hover:text-amber-500 transition-all flex items-center justify-center shadow-lg"
            >
              <ChevronLeftIcon />
            </button>

            {/* Display Base64 Image */}
            <div 
              className="w-full h-full max-w-4xl max-h-[75vh] flex items-center justify-center transition-transform duration-200 relative"
              style={{ transform: `scale(${lightboxScale})` }}
            >
              {fullImageBase64 ? (
                <img
                  src={fullImageBase64}
                  alt="Full Frame"
                  className="max-w-full max-h-full object-contain rounded shadow-2xl pointer-events-none select-none border border-zinc-850"
                />
              ) : fullImageError ? (
                thumbnails[sessionImages[lightboxIndex].path] ? (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <img
                      src={thumbnails[sessionImages[lightboxIndex].path]}
                      alt="Low-res Preview"
                      className="max-w-full max-h-full object-contain rounded shadow-2xl pointer-events-none select-none border border-zinc-800"
                    />
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-500/90 text-zinc-950 font-sans text-xs font-bold px-4 py-2 rounded-md shadow-lg border border-amber-400/30 backdrop-blur flex items-center gap-2 select-text">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-zinc-950">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                        <line x1="12" y1="9" x2="12" y2="13"/>
                        <line x1="12" y1="17" x2="12.01" y2="17"/>
                      </svg>
                      <span>Previsualización (Alta resolución no disponible)</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 text-zinc-400 bg-zinc-900/60 p-6 rounded-lg border border-zinc-800/80 max-w-sm">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-amber-500">
                      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                    </svg>
                    <span className="text-center font-mono text-[11px] select-text">{fullImageError}</span>
                  </div>
                )
              ) : thumbnails[sessionImages[lightboxIndex].path] ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <img
                    src={thumbnails[sessionImages[lightboxIndex].path]}
                    alt="Low-res Preview"
                    className="max-w-full max-h-full object-contain rounded shadow-2xl pointer-events-none select-none border border-zinc-800 blur-[2px] opacity-75"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white font-mono text-xs bg-black/40 rounded">
                    <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                    <span>Cargando alta resolución...</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-500 font-mono text-xs">
                  <div className="w-6 h-6 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />
                  <span>Decodificando fotograma...</span>
                </div>
              )}
            </div>

            {/* Right navigation btn */}
            <button
              onClick={handleNextImage}
              className="absolute right-6 z-[110] w-12 h-12 rounded-full bg-zinc-900/60 text-white border border-zinc-800 hover:border-amber-500 hover:text-amber-500 transition-all flex items-center justify-center shadow-lg"
            >
              <ChevronRightIcon />
            </button>
          </div>

          {/* Footer Info */}
          <div className="p-4 bg-gradient-to-t from-black/80 to-transparent text-center text-[10px] text-zinc-500 font-mono w-full">
            <span>Ruta: {sessionImages[lightboxIndex].path} • Tamaño: {formatBytes(sessionImages[lightboxIndex].size)}</span>
          </div>

        </div>
      )}

      {/* ── MODAL: CONFIRM DELETE SESSION ── */}
      {showDeleteModal && activeSession && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-zinc-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <Card className="max-w-md w-full shadow-2xl border-red-500/40 bg-white dark:bg-zinc-900">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 text-red-500">
                <TrashIcon />
                <h2 className="text-lg font-bold">¿Eliminar esta sesión de captura?</h2>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Esta acción eliminará de forma **permanente** la sesión de captura <strong className="text-zinc-900 dark:text-zinc-200 font-mono">"{activeSession.name}"</strong> y todos sus archivos asociados (TIFFs, MP4, SER, Raw) del disco.
              </p>
              
              <div className="text-xs font-mono bg-zinc-100 dark:bg-zinc-950 p-2.5 rounded border border-zinc-200 dark:border-zinc-800 truncate" title={activeSession.path}>
                Ruta: {activeSession.path}
              </div>

              <div className="flex gap-3 justify-end mt-2">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 text-xs font-bold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-md transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteSession}
                  className="px-4 py-2 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-md transition-all shadow-md"
                >
                  Eliminar permanentemente
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

    </div>
  )
}
