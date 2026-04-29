export type WorkerMessageType = 
  | 'RENDER_PAGE'
  | 'RENDER_PAGE_PROGRESS'
  | 'RENDER_PAGE_COMPLETE'
  | 'RENDER_PAGE_ERROR'
  | 'CANCEL_RENDER'
  | 'LOAD_DOCUMENT'
  | 'LOAD_DOCUMENT_PROGRESS'
  | 'LOAD_DOCUMENT_COMPLETE'
  | 'LOAD_DOCUMENT_ERROR'
  | 'GET_PAGE_INFO'
  | 'GET_PAGE_INFO_COMPLETE'
  | 'DESTROY_WORKER'
  | 'ENCRYPT_DATA'
  | 'ENCRYPT_DATA_COMPLETE'
  | 'DECRYPT_DATA'
  | 'DECRYPT_DATA_COMPLETE'
  | 'SIGN_DATA'
  | 'SIGN_DATA_COMPLETE'
  | 'VERIFY_SIGNATURE'
  | 'VERIFY_SIGNATURE_COMPLETE'

export interface WorkerMessage {
  type: WorkerMessageType
  taskId: string
  payload?: unknown
}

export interface RenderPagePayload {
  pageNumber: number
  scale: number
  rotation: number
  canvasWidth: number
  canvasHeight: number
  devicePixelRatio: number
  background: string
}

export interface LoadDocumentPayload {
  data: ArrayBuffer
  password?: string
}

export interface DocumentInfo {
  numPages: number
  fingerprint: string
  title?: string
  author?: string
  subject?: string
  keywords?: string
  creationDate?: string
  modificationDate?: string
  encrypted: boolean
}

export interface WorkerTask {
  id: string
  type: WorkerMessageType
  status: 'pending' | 'running' | 'completed' | 'cancelled' | 'error'
  priority: number
  startTime?: number
  endTime?: number
  error?: Error
}

export interface WorkerPoolConfig {
  maxWorkers: number
  maxTasksPerWorker: number
  taskTimeout: number
}
