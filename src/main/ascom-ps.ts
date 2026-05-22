/**
 * Persistent PowerShell ASCOM bridge.
 * Spawns a single PS process that keeps COM objects alive across calls.
 * Commands are JSON lines on stdin; responses are JSON lines on stdout.
 */

import { spawn, ChildProcess } from 'child_process'
import { join } from 'path'
import { app } from 'electron'
import { existsSync } from 'fs'

interface PendingCall {
  resolve: (v: any) => void
  reject:  (e: Error) => void
  timer:   NodeJS.Timeout
}

let ps: ChildProcess | null = null
let buffer = ''
let started = false
// Simple FIFO queue — one in-flight call at a time
const queue: (PendingCall & { msg: string })[] = []
let inflight: PendingCall | null = null

function scriptPath(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'ascom-bridge.ps1')
  }
  // electron-vite builds main to out/main/, so __dirname = <project>/out/main
  // The source PS1 is in src/main/
  const candidates = [
    join(__dirname, '../../src/main/ascom-bridge.ps1'),
    join(process.cwd(), 'src/main/ascom-bridge.ps1'),
  ]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return candidates[0]
}

function dispatch() {
  if (inflight || queue.length === 0 || !ps || ps.killed) return
  const item = queue.shift()!
  inflight = item
  ps.stdin!.write(item.msg)
}

function handleLine(line: string) {
  const trimmed = line.trim()
  if (!trimmed) return

  // Log non-JSON output for debugging (visible in terminal)
  if (!trimmed.startsWith('{')) {
    console.log('[ASCOM-PS output]', trimmed)
    return
  }

  if (inflight) {
    const p = inflight
    inflight = null
    if (p.timer) clearTimeout(p.timer)
    try {
      const data = JSON.parse(trimmed)
      p.resolve(data)
    } catch (e) {
      p.reject(new Error(`ASCOM bridge bad JSON: ${trimmed}`))
    }
    dispatch()
  }
}

export function ensureStarted() {
  if (started && ps && !ps.killed) return
  started = true
  buffer = ''
  inflight = null

  const script = scriptPath()
  console.log('[ASCOM-PS] Starting bridge, script:', script)

  const ps32 = 'C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe'
  const ps64 = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
  const psExe = existsSync(ps64) ? ps64 : (existsSync(ps32) ? ps32 : 'powershell.exe')
  console.log('[ASCOM-PS] Using PowerShell:', psExe)

  ps = spawn(psExe, [
    '-NoProfile',
    '-Sta',
    '-ExecutionPolicy', 'Bypass',
    '-File', script,
  ], {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: false,
    shell: false,
  })

  ps.stdout!.setEncoding('utf8')
  ps.stdout!.on('data', (chunk: string) => {
    buffer += chunk
    let nl: number
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl)
      buffer = buffer.slice(nl + 1)
      handleLine(line)
    }
  })

  ps.stderr!.setEncoding('utf8')
  ps.stderr!.on('data', (d: string) => {
    const msg = d.trim()
    if (msg) console.error('[ASCOM-PS stderr]', msg)
  })

  ps.on('exit', (code, signal) => {
    console.warn('[ASCOM-PS] exited code=%s signal=%s', code, signal)
    started = false
    ps = null
    if (inflight) {
      if (inflight.timer) clearTimeout(inflight.timer)
      inflight.reject(new Error('ASCOM bridge process exited unexpectedly'))
      inflight = null
    }
    // Drain queue with errors
    while (queue.length) {
      const item = queue.shift()!
      if (item.timer) clearTimeout(item.timer)
      item.reject(new Error('ASCOM bridge not running'))
    }
  })

  ps.on('error', (err) => {
    console.error('[ASCOM-PS] spawn error:', err)
    started = false
  })
}

// Commands that open interactive Windows dialogs or long-running blocking operations — no timeout
const INTERACTIVE_ACTIONS = new Set(['mount:choose', 'camera:choose', 'mount:home'])

export function call(action: string, params: Record<string, unknown> = {}): Promise<any> {
  ensureStarted()
  const isInteractive = INTERACTIVE_ACTIONS.has(action)
  const timeoutMs = isInteractive ? 0 : 30_000  // 0 = no timeout
  return new Promise((resolve, reject) => {
    const msg = JSON.stringify({ action, ...params }) + '\n'
    const timer = timeoutMs > 0 ? setTimeout(() => {
      const idx = queue.findIndex(q => q.msg === msg)
      if (idx !== -1) queue.splice(idx, 1)
      if (inflight && (inflight as any).msg === msg) inflight = null
      reject(new Error(`ASCOM call '${action}' timed out after ${timeoutMs / 1000}s`))
    }, timeoutMs) : null

    queue.push({ resolve, reject, timer, msg })
    dispatch()
  })
}

export function stopBridge() {
  if (ps && !ps.killed) {
    try { ps.stdin!.end() } catch { /* ignore */ }
    ps.kill()
  }
  ps = null
  started = false
}
