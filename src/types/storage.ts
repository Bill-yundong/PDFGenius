export interface StorageInfo {
  name: string
  version: number
  objectStores: string[]
  size: number
  quota?: number
}

export interface SyncStatus {
  documentId: string
  lastSyncAt: number
  pendingChanges: number
  syncedVersion: number
  currentVersion: number
  status: 'idle' | 'syncing' | 'conflict' | 'error'
}

export interface ChangeRecord {
  id: string
  documentId: string
  type: 'add' | 'update' | 'delete'
  objectStore: string
  objectId: string
  data?: unknown
  timestamp: number
  synced: boolean
  syncedAt?: number
}

export interface DocumentStorage {
  id: string
  name: string
  fileSize: number
  fileType: string
  data: ArrayBuffer
  checksum: string
  createdAt: number
  updatedAt: number
  version: number
  isEncrypted: boolean
  encryptionKeyId?: string
}

export interface AnnotationStorage {
  id: string
  documentId: string
  data: string
  createdAt: number
  updatedAt: number
  deleted: boolean
  version: number
}

export interface SignatureStorage {
  id: string
  documentId: string
  signerId: string
  signatureData: ArrayBuffer
  timestamp: number
  algorithm: string
  hash: string
  verified: boolean
  verifiedAt?: number
}

export interface CacheEntry<T> {
  key: string
  value: T
  timestamp: number
  ttl: number
  size: number
}

export interface CacheStats {
  totalEntries: number
  totalSize: number
  hitCount: number
  missCount: number
  hitRate: number
}

export interface StorageQuota {
  usage: number
  quota: number
  usageBySystem: number
  usageByApp: number
  percentage: number
}
