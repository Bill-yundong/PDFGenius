import { useState, useCallback, useEffect } from 'react'
import { storageService } from '@services/index'
import type {
  DocumentStorage,
  ChangeRecord,
  SyncStatus,
  CacheStats
} from '@/types/index'

interface UseStorageOptions {
  onSync?: (status: SyncStatus) => void
  onError?: (error: Error) => void
}

interface UseStorageReturn {
  documents: DocumentStorage[]
  syncStatus: SyncStatus | null
  isLoading: boolean
  error: Error | null

  loadAllDocuments: () => Promise<DocumentStorage[]>
  getDocument: (id: string) => Promise<DocumentStorage | undefined>
  saveDocument: (file: File) => Promise<DocumentStorage>
  deleteDocument: (id: string) => Promise<void>
  getPendingChanges: (documentId: string) => Promise<ChangeRecord[]>
  markChangesSynced: (changeIds: string[]) => Promise<void>
  getSyncStatus: (documentId: string) => Promise<SyncStatus | undefined>
  updateSyncStatus: (status: Partial<SyncStatus> & { documentId: string }) => Promise<void>
  getCacheStats: () => Promise<CacheStats>
  clearCache: () => Promise<void>
  getCache: <T>(key: string) => Promise<T | undefined>
  setCache: <T>(key: string, value: T, ttl?: number) => Promise<void>
}

const computeDocumentHash = async (data: ArrayBuffer): Promise<string> => {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

export function useStorage(options: UseStorageOptions = {}): UseStorageReturn {
  const { onSync, onError } = options

  const [documents, setDocuments] = useState<DocumentStorage[]>([])
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    storageService.init().catch(err => {
      setError(err as Error)
      onError?.(err as Error)
    })
  }, [onError])

  const loadAllDocuments = useCallback(async (): Promise<DocumentStorage[]> => {
    setIsLoading(true)
    setError(null)

    try {
      return []
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  const getDocument = useCallback(async (id: string): Promise<DocumentStorage | undefined> => {
    return storageService.getDocument(id)
  }, [])

  const saveDocument = useCallback(async (file: File): Promise<DocumentStorage> => {
    setIsLoading(true)
    setError(null)

    try {
      const arrayBuffer = await file.arrayBuffer()
      const checksum = await computeDocumentHash(arrayBuffer)

      const doc = await storageService.saveDocument({
        name: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/pdf',
        data: arrayBuffer,
        checksum,
        isEncrypted: false
      })

      setDocuments(prev => [...prev, doc])
      return doc
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  const deleteDocument = useCallback(async (id: string): Promise<void> => {
    setIsLoading(true)
    setError(null)

    try {
      await storageService.deleteDocument(id)
      setDocuments(prev => prev.filter(d => d.id !== id))
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  const getPendingChanges = useCallback(async (documentId: string): Promise<ChangeRecord[]> => {
    return storageService.getPendingChanges(documentId)
  }, [])

  const markChangesSynced = useCallback(async (changeIds: string[]): Promise<void> => {
    await storageService.markChangesSynced(changeIds)
  }, [])

  const getSyncStatus = useCallback(async (documentId: string): Promise<SyncStatus | undefined> => {
    return storageService.getSyncStatus(documentId)
  }, [])

  const updateSyncStatus = useCallback(async (status: Partial<SyncStatus> & { documentId: string }): Promise<void> => {
    await storageService.updateSyncStatus(status)
    
    const current = await storageService.getSyncStatus(status.documentId)
    if (current) {
      setSyncStatus(current)
      onSync?.(current)
    }
  }, [onSync])

  const getCacheStats = useCallback(async (): Promise<CacheStats> => {
    return storageService.getCacheStats()
  }, [])

  const clearCache = useCallback(async (): Promise<void> => {
    await storageService.clearCache()
  }, [])

  const getCache = useCallback(async <T>(key: string): Promise<T | undefined> => {
    return storageService.getCache<T>(key)
  }, [])

  const setCache = useCallback(async <T>(key: string, value: T, ttl = 3600000): Promise<void> => {
    await storageService.setCache(key, value, ttl)
  }, [])

  return {
    documents,
    syncStatus,
    isLoading,
    error,

    loadAllDocuments,
    getDocument,
    saveDocument,
    deleteDocument,
    getPendingChanges,
    markChangesSynced,
    getSyncStatus,
    updateSyncStatus,
    getCacheStats,
    clearCache,
    getCache,
    setCache
  }
}
