import { computed, reactive, ref } from 'vue'
import type { Aria2Task, SpeedSample } from '../types/aria2'

interface RpcConfig {
  endpoint: string
  secret: string
}

interface UiConfig {
  autoRefresh: boolean
  refreshInterval: number
}

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'disconnected'
interface RefreshOptions {
  silent?: boolean
  indicateConnecting?: boolean
}

const STORAGE_KEY = 'aria2-web-config'

const rpcConfig = reactive<RpcConfig>({
  endpoint: 'http://192.168.1.6:6800/jsonrpc',
  secret: 'P3TERX',
})

const uiConfig = reactive<UiConfig>({
  autoRefresh: true,
  refreshInterval: 1000,
})

const errorMessage = ref('')
const isRefreshing = ref(false)
const isSubmitting = ref(false)
const lastUpdatedAt = ref('')
const speedSamples = ref<SpeedSample[]>([])
const connectionState = ref<ConnectionState>('idle')
const serverVersion = ref('未知')

const activeTasks = ref<Aria2Task[]>([])
const waitingTasks = ref<Aria2Task[]>([])
const stoppedTasks = ref<Aria2Task[]>([])

const totalCount = computed(
  () => activeTasks.value.length + waitingTasks.value.length + stoppedTasks.value.length,
)
const currentDownloadSpeed = computed(() =>
  activeTasks.value.reduce((total, task) => total + parseNumber(task.downloadSpeed), 0),
)
const currentUploadSpeed = computed(() =>
  activeTasks.value.reduce((total, task) => total + parseNumber(task.uploadSpeed), 0),
)
const connectionText = computed(() => {
  if (connectionState.value === 'connected') return '已连接'
  if (connectionState.value === 'connecting') return '连接中'
  if (connectionState.value === 'disconnected') return '连接失败'
  return '未连接'
})

let refreshTimer: ReturnType<typeof setInterval> | null = null
let initialized = false
const MAX_SPEED_SAMPLES = 120

function parseNumber(value?: string | number): number {
  const parsed = Number(value ?? '0')
  return Number.isFinite(parsed) ? parsed : 0
}

function percent(task: Aria2Task): number {
  const total = parseNumber(task.totalLength)
  const done = parseNumber(task.completedLength)
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, (done / total) * 100))
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[index]}`
}

function formatSpeed(bytesPerSec?: string | number): string {
  return `${formatBytes(parseNumber(bytesPerSec))}/s`
}

function taskName(task: Aria2Task): string {
  const firstFile = task.files?.[0]
  if (firstFile?.path) {
    const normalized = firstFile.path.replace(/\\/g, '/')
    const segments = normalized.split('/')
    return segments[segments.length - 1] || task.gid
  }
  const uri = firstFile?.uris?.[0]?.uri
  if (!uri) return task.gid
  try {
    const parsed = new URL(uri)
    const segments = parsed.pathname.split('/')
    return segments[segments.length - 1] || parsed.hostname
  } catch {
    return uri
  }
}

function saveSettings(): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      endpoint: rpcConfig.endpoint,
      secret: rpcConfig.secret,
      autoRefresh: uiConfig.autoRefresh,
      refreshInterval: uiConfig.refreshInterval,
    }),
  )
}

function loadSettings(): void {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) return
  try {
    const parsed = JSON.parse(saved) as Partial<RpcConfig & UiConfig>
    if (parsed.endpoint) rpcConfig.endpoint = parsed.endpoint
    if (parsed.secret !== undefined) rpcConfig.secret = parsed.secret
    if (typeof parsed.autoRefresh === 'boolean') uiConfig.autoRefresh = parsed.autoRefresh
    if (typeof parsed.refreshInterval === 'number' && parsed.refreshInterval >= 1000) {
      uiConfig.refreshInterval = parsed.refreshInterval
    }
  } catch {
    // Ignore broken local storage payload.
  }
}

function stopTimer(): void {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

function startTimer(): void {
  stopTimer()
  if (!uiConfig.autoRefresh) return
  refreshTimer = setInterval(() => {
    void refreshTasks({ silent: true })
  }, uiConfig.refreshInterval)
}

function setEndpoint(value: string): void {
  rpcConfig.endpoint = value.trim()
  saveSettings()
}

function setSecret(value: string): void {
  rpcConfig.secret = value.trim()
  saveSettings()
}

function setAutoRefresh(value: boolean): void {
  uiConfig.autoRefresh = value
  saveSettings()
  startTimer()
}

function setRefreshInterval(value: number): void {
  const nextValue = Number.isFinite(value) ? Math.max(1000, Math.floor(value)) : 1000
  uiConfig.refreshInterval = nextValue
  saveSettings()
  startTimer()
}

function clearError(): void {
  errorMessage.value = ''
}

function pushSpeedSample(download: number, upload: number): void {
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  speedSamples.value = [...speedSamples.value, { time, download, upload }].slice(
    -MAX_SPEED_SAMPLES,
  )
}

async function rpcCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const finalParams = rpcConfig.secret ? [`token:${rpcConfig.secret}`, ...params] : params
  const response = await fetch(rpcConfig.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      method,
      params: finalParams,
    }),
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  const data = (await response.json()) as {
    result?: T
    error?: { code?: number; message?: string }
  }

  if (data.error) {
    throw new Error(`${data.error.code ?? ''} ${data.error.message ?? 'RPC error'}`.trim())
  }
  if (data.result === undefined) {
    throw new Error('RPC result is empty')
  }
  return data.result
}

async function refreshTasks(options: RefreshOptions = {}): Promise<boolean> {
  const { silent = false, indicateConnecting = false } = options
  if (!silent) {
    isRefreshing.value = true
  }
  if (indicateConnecting) {
    connectionState.value = 'connecting'
  }
  clearError()
  const keys = [
    'gid',
    'status',
    'totalLength',
    'completedLength',
    'downloadSpeed',
    'uploadSpeed',
    'dir',
    'files',
    'errorCode',
    'errorMessage',
  ]

  try {
    const [active, waiting, stopped, versionInfo] = await Promise.all([
      rpcCall<Aria2Task[]>('aria2.tellActive', [keys]),
      rpcCall<Aria2Task[]>('aria2.tellWaiting', [0, 100, keys]),
      rpcCall<Aria2Task[]>('aria2.tellStopped', [0, 100, keys]),
      rpcCall<{ version?: string }>('aria2.getVersion'),
    ])
    activeTasks.value = active
    waitingTasks.value = waiting
    stoppedTasks.value = stopped
    pushSpeedSample(currentDownloadSpeed.value, currentUploadSpeed.value)
    serverVersion.value = versionInfo.version || '未知'
    lastUpdatedAt.value = new Date().toLocaleString('zh-CN')
    connectionState.value = 'connected'
    return true
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    connectionState.value = 'disconnected'
    return false
  } finally {
    if (!silent) {
      isRefreshing.value = false
    }
  }
}

async function addDownloads(rawInput: string): Promise<number | null> {
  const urls = rawInput
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)

  if (urls.length === 0) {
    errorMessage.value = '请至少输入一个下载链接。'
    return null
  }

  isSubmitting.value = true
  clearError()
  try {
    for (const url of urls) {
      await rpcCall<string>('aria2.addUri', [[url]])
    }
    await refreshTasks({ silent: true })
    return urls.length
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    return null
  } finally {
    isSubmitting.value = false
  }
}

async function pauseTask(gid: string): Promise<boolean> {
  clearError()
  try {
    await rpcCall<string>('aria2.pause', [gid])
    await refreshTasks({ silent: true })
    return true
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    return false
  }
}

async function resumeTask(gid: string): Promise<boolean> {
  clearError()
  try {
    await rpcCall<string>('aria2.unpause', [gid])
    await refreshTasks({ silent: true })
    return true
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    return false
  }
}

async function removeTask(task: Aria2Task): Promise<boolean> {
  clearError()
  try {
    if (task.status === 'complete' || task.status === 'error' || task.status === 'removed') {
      await rpcCall<string>('aria2.removeDownloadResult', [task.gid])
    } else {
      await rpcCall<string>('aria2.remove', [task.gid])
    }
    await refreshTasks({ silent: true })
    return true
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    return false
  }
}

async function clearStopped(): Promise<boolean> {
  clearError()
  try {
    await rpcCall<string>('aria2.purgeDownloadResult')
    await refreshTasks({ silent: true })
    return true
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error)
    return false
  }
}

function init(): void {
  if (initialized) return
  initialized = true
  loadSettings()
  void refreshTasks({ indicateConnecting: true })
  startTimer()
}

export function useAria2() {
  return {
    rpcConfig,
    uiConfig,
    errorMessage,
    isRefreshing,
    isSubmitting,
    lastUpdatedAt,
    speedSamples,
    connectionState,
    connectionText,
    serverVersion,
    activeTasks,
    waitingTasks,
    stoppedTasks,
    totalCount,
    currentDownloadSpeed,
    currentUploadSpeed,
    init,
    setEndpoint,
    setSecret,
    setAutoRefresh,
    setRefreshInterval,
    refreshTasks,
    addDownloads,
    pauseTask,
    resumeTask,
    removeTask,
    clearStopped,
    parseNumber,
    percent,
    formatBytes,
    formatSpeed,
    taskName,
  }
}
