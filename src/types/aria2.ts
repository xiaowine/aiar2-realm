export interface Aria2FileUri {
  uri?: string
}

export interface Aria2File {
  path?: string
  uris?: Aria2FileUri[]
}

export interface Aria2Task {
  gid: string
  status: string
  totalLength?: string
  completedLength?: string
  downloadSpeed?: string
  uploadSpeed?: string
  dir?: string
  files?: Aria2File[]
  errorCode?: string
  errorMessage?: string
}

export interface SpeedSample {
  time: string
  download: number
  upload: number
}

export type TaskRouteStatus = 'all' | 'active' | 'waiting' | 'stopped'
