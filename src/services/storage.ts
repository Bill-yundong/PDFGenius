import { openDB, type IDBPDatabase } from 'idb'
import { v4 as uuidv4 } from 'uuid'
import type {
  DocumentStorage,
  AnnotationStorage,
  SignatureStorage,
  ChangeRecord,
  SyncStatus,
  CacheEntry,
  CacheStats
} from '@/types/index'

const DB_NAME = 'PDFGeniusDB'
const DB_VERSION = 1

const OBJECT_STORES = {
  documents: 'documents',
  annotations: 'annotations',
  signatures: 'signatures',
  changes: 'changes',
  syncStatus: 'syncStatus',
  cache: 'cache'
} as const

class StorageService {
  private db: IDBPDatabase | null = null
  private initialized = false

  async init(): Promise<void> {
    if (this.initialized && this.db) return

    this.db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(OBJECT_STORES.documents)) {
          const docStore = db.createObjectStore(OBJECT_STORES.documents, { keyPath: 'id' })
          docStore.createIndex('name', 'name', { unique: false })
          docStore.createIndex('createdAt', 'createdAt', { unique: false })
          docStore.createIndex('updatedAt', 'updatedAt', { unique: false })
          docStore.createIndex('checksum', 'checksum', { unique: false })
        }

        if (!db.objectStoreNames.contains(OBJECT_STORES.annotations)) {
          const annStore = db.createObjectStore(OBJECT_STORES.annotations, { keyPath: 'id' })
          annStore.createIndex('documentId', 'documentId', { unique: false })
          annStore.createIndex('createdAt', 'createdAt', { unique: false })
          annStore.createIndex('deleted', 'deleted', { unique: false })
        }

        if (!db.objectStoreNames.contains(OBJECT_STORES.signatures)) {
          const sigStore = db.createObjectStore(OBJECT_STORES.signatures, { keyPath: 'id' })
          sigStore.createIndex('documentId', 'documentId', { unique: false })
          sigStore.createIndex('timestamp', 'timestamp', { unique: false })
          sigStore.createIndex('verified', 'verified', { unique: false })
        }

        if (!db.objectStoreNames.contains(OBJECT_STORES.changes)) {
          const changeStore = db.createObjectStore(OBJECT_STORES.changes, { keyPath: 'id' })
          changeStore.createIndex('documentId', 'documentId', { unique: false })
          changeStore.createIndex('timestamp', 'timestamp', { unique: false })
          changeStore.createIndex('synced', 'synced', { unique: false })
        }

        if (!db.objectStoreNames.contains(OBJECT_STORES.syncStatus)) {
          db.createObjectStore(OBJECT_STORES.syncStatus, { keyPath: 'documentId' })
        }

        if (!db.objectStoreNames.contains(OBJECT_STORES.cache)) {
          const cacheStore = db.createObjectStore(OBJECT_STORES.cache, { keyPath: 'key' })
          cacheStore.createIndex('timestamp', 'timestamp', { unique: false })
        }
      }
    })

    this.initialized = true
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized || !this.db) {
      await this.init()
    }
  }

  async saveDocument(doc: Omit<DocumentStorage, 'id' | 'createdAt' | 'updatedAt' | 'version'>): Promise<DocumentStorage> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const now = Date.now()
    const document: DocumentStorage = {
      ...doc,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
      version: 1
    }

    await this.db.put(OBJECT_STORES.documents, document)
    await this.recordChange(document.id, 'documents', document.id, 'add', document)

    return document
  }

  async updateDocument(id: string, updates: Partial<DocumentStorage>): Promise<DocumentStorage> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.documents, 'readwrite')
    const existing = await tx.store.get(id)
    
    if (!existing) {
      throw new Error(`Document with id ${id} not found`)
    }

    const updated: DocumentStorage = {
      ...existing,
      ...updates,
      id,
      updatedAt: Date.now(),
      version: existing.version + 1
    }

    await tx.store.put(updated)
    await tx.done

    await this.recordChange(id, 'documents', id, 'update', updated)

    return updated
  }

  async getDocument(id: string): Promise<DocumentStorage | undefined> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    return this.db.get(OBJECT_STORES.documents, id)
  }

  async deleteDocument(id: string): Promise<void> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction([
      OBJECT_STORES.documents,
      OBJECT_STORES.annotations,
      OBJECT_STORES.signatures
    ], 'readwrite')

    await tx.objectStore(OBJECT_STORES.documents).delete(id)
    
    const annotations = tx.objectStore(OBJECT_STORES.annotations)
    const annIndex = annotations.index('documentId')
    let cursor = await annIndex.openCursor(id)
    while (cursor) {
      await cursor.delete()
      cursor = await cursor.continue()
    }

    const signatures = tx.objectStore(OBJECT_STORES.signatures)
    const sigIndex = signatures.index('documentId')
    let sigCursor = await sigIndex.openCursor(id)
    while (sigCursor) {
      await sigCursor.delete()
      sigCursor = await sigCursor.continue()
    }

    await tx.done

    await this.recordChange(id, 'documents', id, 'delete')
  }

  async saveAnnotation(annotation: Omit<AnnotationStorage, 'id' | 'createdAt' | 'updatedAt' | 'version'>): Promise<AnnotationStorage> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const now = Date.now()
    const ann: AnnotationStorage = {
      ...annotation,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
      deleted: false,
      version: 1
    }

    await this.db.put(OBJECT_STORES.annotations, ann)
    await this.recordChange(ann.documentId, 'annotations', ann.id, 'add', ann)

    return ann
  }

  async updateAnnotation(id: string, updates: Partial<AnnotationStorage>): Promise<AnnotationStorage> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const existing = await this.db.get(OBJECT_STORES.annotations, id)
    if (!existing) {
      throw new Error(`Annotation with id ${id} not found`)
    }

    const updated: AnnotationStorage = {
      ...existing,
      ...updates,
      id,
      updatedAt: Date.now(),
      version: existing.version + 1
    }

    await this.db.put(OBJECT_STORES.annotations, updated)
    await this.recordChange(updated.documentId, 'annotations', id, 'update', updated)

    return updated
  }

  async getAnnotations(documentId: string, includeDeleted = false): Promise<AnnotationStorage[]> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.annotations, 'readonly')
    const index = tx.store.index('documentId')
    const annotations: AnnotationStorage[] = []

    let cursor = await index.openCursor(documentId)
    while (cursor) {
      if (includeDeleted || !cursor.value.deleted) {
        annotations.push(cursor.value)
      }
      cursor = await cursor.continue()
    }

    await tx.done
    return annotations.sort((a, b) => a.createdAt - b.createdAt)
  }

  async saveSignature(signature: Omit<SignatureStorage, 'id'>): Promise<SignatureStorage> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const sig: SignatureStorage = {
      ...signature,
      id: uuidv4()
    }

    await this.db.put(OBJECT_STORES.signatures, sig)
    await this.recordChange(sig.documentId, 'signatures', sig.id, 'add', sig)

    return sig
  }

  async getSignatures(documentId: string): Promise<SignatureStorage[]> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.signatures, 'readonly')
    const index = tx.store.index('documentId')
    const signatures: SignatureStorage[] = []

    let cursor = await index.openCursor(documentId)
    while (cursor) {
      signatures.push(cursor.value)
      cursor = await cursor.continue()
    }

    await tx.done
    return signatures.sort((a, b) => a.timestamp - b.timestamp)
  }

  private async recordChange(
    documentId: string,
    objectStore: string,
    objectId: string,
    type: 'add' | 'update' | 'delete',
    data?: unknown
  ): Promise<void> {
    if (!this.db) return

    const change: ChangeRecord = {
      id: uuidv4(),
      documentId,
      objectStore,
      objectId,
      type,
      data,
      timestamp: Date.now(),
      synced: false
    }

    await this.db.put(OBJECT_STORES.changes, change)
  }

  async getPendingChanges(documentId: string): Promise<ChangeRecord[]> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.changes, 'readonly')
    const index = tx.store.index('documentId')
    const changes: ChangeRecord[] = []

    let cursor = await index.openCursor(documentId)
    while (cursor) {
      if (!cursor.value.synced) {
        changes.push(cursor.value)
      }
      cursor = await cursor.continue()
    }

    await tx.done
    return changes.sort((a, b) => a.timestamp - b.timestamp)
  }

  async markChangesSynced(changeIds: string[]): Promise<void> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.changes, 'readwrite')
    
    for (const id of changeIds) {
      const change = await tx.store.get(id)
      if (change) {
        change.synced = true
        change.syncedAt = Date.now()
        await tx.store.put(change)
      }
    }

    await tx.done
  }

  async getSyncStatus(documentId: string): Promise<SyncStatus | undefined> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    return this.db.get(OBJECT_STORES.syncStatus, documentId)
  }

  async updateSyncStatus(status: Partial<SyncStatus> & { documentId: string }): Promise<void> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const existing = await this.db.get(OBJECT_STORES.syncStatus, status.documentId)
    const updated: SyncStatus = {
      lastSyncAt: existing?.lastSyncAt || 0,
      pendingChanges: existing?.pendingChanges || 0,
      syncedVersion: existing?.syncedVersion || 0,
      currentVersion: existing?.currentVersion || 1,
      status: existing?.status || 'idle',
      ...status
    }

    await this.db.put(OBJECT_STORES.syncStatus, updated)
  }

  async getCache<T>(key: string): Promise<T | undefined> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const entry = await this.db.get(OBJECT_STORES.cache, key) as CacheEntry<T> | undefined
    if (!entry) return undefined

    const now = Date.now()
    if (entry.timestamp + entry.ttl < now) {
      await this.db.delete(OBJECT_STORES.cache, key)
      return undefined
    }

    return entry.value
  }

  async setCache<T>(key: string, value: T, ttl: number = 3600000): Promise<void> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const entry: CacheEntry<T> = {
      key,
      value,
      timestamp: Date.now(),
      ttl,
      size: new Blob([JSON.stringify(value)]).size
    }

    await this.db.put(OBJECT_STORES.cache, entry)
  }

  async clearCache(): Promise<void> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    await this.db.clear(OBJECT_STORES.cache)
  }

  async getCacheStats(): Promise<CacheStats> {
    await this.ensureInitialized()
    if (!this.db) throw new Error('Database not initialized')

    const tx = this.db.transaction(OBJECT_STORES.cache, 'readonly')
    const allEntries = await tx.store.getAll()
    
    const totalEntries = allEntries.length
    const totalSize = allEntries.reduce((sum, entry) => sum + (entry.size || 0), 0)

    await tx.done

    return {
      totalEntries,
      totalSize,
      hitCount: 0,
      missCount: 0,
      hitRate: 0
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close()
      this.db = null
      this.initialized = false
    }
  }
}

export const storageService = new StorageService()
