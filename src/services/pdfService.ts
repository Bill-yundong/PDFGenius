import * as pdfjsLib from 'pdfjs-dist'
import type {
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask
} from 'pdfjs-dist'
import { v4 as uuidv4 } from 'uuid'
import type {
  PDFDocument,
  PDFPage,
  RenderConfig
} from '@/types/index'
import { storageService } from './storage'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString()

class PDFService {
  private documents: Map<string, PDFDocumentProxy> = new Map()
  private renderTasks: Map<string, RenderTask> = new Map()
  private canvasRenderTasks: WeakMap<HTMLCanvasElement, RenderTask> = new WeakMap()
  private pageCache: Map<string, { page: PDFPageProxy; timestamp: number }> = new Map()
  private cacheTTL = 60000

  async loadDocument(
    data: ArrayBuffer | string,
    password?: string
  ): Promise<PDFDocument> {
    let pdfData: ArrayBuffer | string
    
    if (typeof data === 'string') {
      pdfData = data
    } else {
      pdfData = new Uint8Array(data).slice().buffer
    }

    const loadingTask = pdfjsLib.getDocument({
      data: pdfData as ArrayBuffer,
      password,
      useSystemFonts: true,
      disableFontFace: false,
      cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/',
      cMapPacked: true
    })

    const docProxy = await loadingTask.promise
    const docId = uuidv4()
    this.documents.set(docId, docProxy)

    const metadata = await docProxy.getMetadata()
    const info = metadata.info as Record<string, string> | undefined

    const document: PDFDocument = {
      id: docId,
      name: info?.Title || 'Untitled Document',
      size: typeof data === 'string' ? 0 : data.byteLength,
      pages: docProxy.numPages,
      currentPage: 1,
      scale: 1,
      rotation: 0,
      loaded: true,
      encrypted: false,
      signed: false
    }

    return document
  }

  async closeDocument(documentId: string): Promise<void> {
    const doc = this.documents.get(documentId)
    if (doc) {
      await doc.destroy()
      this.documents.delete(documentId)
      
      this.pageCache.forEach((_, key) => {
        if (key.startsWith(`${documentId}-`)) {
          this.pageCache.delete(key)
        }
      })
    }
  }

  private async getPage(documentId: string, pageNumber: number): Promise<PDFPageProxy> {
    const cacheKey = `${documentId}-${pageNumber}`
    const cached = this.pageCache.get(cacheKey)
    
    if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
      return cached.page
    }

    const doc = this.documents.get(documentId)
    if (!doc) {
      throw new Error(`Document not found: ${documentId}`)
    }

    const page = await doc.getPage(pageNumber)
    this.pageCache.set(cacheKey, { page, timestamp: Date.now() })

    return page
  }

  async getPageInfo(documentId: string, pageNumber: number): Promise<PDFPage> {
    const page = await this.getPage(documentId, pageNumber)
    const viewport = page.getViewport({ scale: 1 })

    return {
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      viewport: {
        width: viewport.width,
        height: viewport.height,
        scale: 1,
        rotation: viewport.rotation
      },
      rendered: false
    }
  }

  async renderPage(
    documentId: string,
    pageNumber: number,
    canvas: HTMLCanvasElement,
    config: Partial<RenderConfig> = {},
    onProgress?: (progress: number) => void
  ): Promise<void> {
    const renderTaskKey = `${documentId}-${pageNumber}`

    const existingCanvasTask = this.canvasRenderTasks.get(canvas)
    if (existingCanvasTask) {
      existingCanvasTask.cancel()
      try {
        await existingCanvasTask.promise
      } catch (error) {
        if (error instanceof Error && error.name !== 'RenderingCancelledException') {
          console.warn('Previous render task error:', error)
        }
      }
    }

    const existingPageTask = this.renderTasks.get(renderTaskKey)
    if (existingPageTask) {
      existingPageTask.cancel()
    }

    const page = await this.getPage(documentId, pageNumber)
    
    const scale = config.scale || 1
    const rotation = config.rotation || 0
    const devicePixelRatio = config.devicePixelRatio || window.devicePixelRatio || 1
    
    const viewport = page.getViewport({ 
      scale: scale * devicePixelRatio, 
      rotation 
    })

    canvas.width = viewport.width
    canvas.height = viewport.height

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Could not get 2D context from canvas')
    }

    const renderContext = {
      canvas,
      canvasContext: ctx,
      viewport,
      background: config.background || 'white',
      enableWebGL: true
    }

    const renderTask = page.render(renderContext as unknown as Parameters<typeof page.render>[0])
    this.renderTasks.set(renderTaskKey, renderTask)
    this.canvasRenderTasks.set(canvas, renderTask)

    try {
      if (onProgress) {
        let progress = 0
        const interval = setInterval(() => {
          progress += 10
          if (progress > 90) {
            clearInterval(interval)
          }
          onProgress(progress)
        }, 50)

        try {
          await renderTask.promise
          clearInterval(interval)
          onProgress(100)
        } catch (error) {
          clearInterval(interval)
          if (error instanceof Error && error.name !== 'RenderingCancelledException') {
            throw error
          }
        }
      } else {
        await renderTask.promise
      }
    } finally {
      this.renderTasks.delete(renderTaskKey)
    }
  }

  async renderPagesBatch(
    documentId: string,
    startPage: number,
    endPage: number,
    canvases: Map<number, HTMLCanvasElement>,
    config: Partial<RenderConfig> = {},
    onProgress?: (currentPage: number, totalPages: number) => void
  ): Promise<void> {
    const totalPages = endPage - startPage + 1
    let renderedPages = 0

    const concurrency = 2
    const queue: number[] = []

    for (let i = startPage; i <= endPage; i++) {
      queue.push(i)
    }

    const processQueue = async (): Promise<void> => {
      while (queue.length > 0) {
        const pageNumber = queue.shift()
        if (pageNumber === undefined) break

        const canvas = canvases.get(pageNumber)
        if (canvas) {
          try {
            await this.renderPage(documentId, pageNumber, canvas, config)
            renderedPages++
            onProgress?.(renderedPages, totalPages)
          } catch (error) {
            console.error(`Failed to render page ${pageNumber}:`, error)
          }
        }
      }
    }

    const workers: Promise<void>[] = []
    for (let i = 0; i < concurrency; i++) {
      workers.push(processQueue())
    }

    await Promise.all(workers)
  }

  cancelRender(documentId: string, pageNumber?: number): void {
    if (pageNumber !== undefined) {
      const key = `${documentId}-${pageNumber}`
      const task = this.renderTasks.get(key)
      if (task) {
        task.cancel()
        this.renderTasks.delete(key)
      }
    } else {
      this.renderTasks.forEach((task, key) => {
        if (key.startsWith(`${documentId}-`)) {
          task.cancel()
          this.renderTasks.delete(key)
        }
      })
    }
  }

  async getDocumentInfo(documentId: string): Promise<{
    numPages: number
    fingerprint: string
    title: string | undefined
    author: string | undefined
    subject: string | undefined
    keywords: string | undefined
    creationDate: string | undefined
    modificationDate: string | undefined
    encrypted: boolean
  }> {
    const doc = this.documents.get(documentId)
    if (!doc) {
      throw new Error(`Document not found: ${documentId}`)
    }

    const metadata = await doc.getMetadata()
    const info = metadata.info as Record<string, string> | undefined

    return {
      numPages: doc.numPages,
      fingerprint: doc.fingerprints?.[0] || '',
      title: info?.Title ?? undefined,
      author: info?.Author ?? undefined,
      subject: info?.Subject ?? undefined,
      keywords: info?.Keywords ?? undefined,
      creationDate: info?.CreationDate ?? undefined,
      modificationDate: info?.ModDate ?? undefined,
      encrypted: false
    }
  }

  async getPageText(documentId: string, pageNumber: number): Promise<string> {
    const page = await this.getPage(documentId, pageNumber)
    const textContent = await page.getTextContent()
    
    return textContent.items
      .filter((item) => 'str' in item)
      .map(item => (item as { str: string }).str)
      .join(' ')
  }

  async searchText(
    documentId: string,
    searchTerm: string,
    caseSensitive = false,
    wholeWord = false
  ): Promise<Array<{ pageNumber: number; matches: number }>> {
    const doc = this.documents.get(documentId)
    if (!doc) {
      throw new Error(`Document not found: ${documentId}`)
    }

    const results: Array<{ pageNumber: number; matches: number }> = []
    const flags = caseSensitive ? 'g' : 'gi'
    const pattern = wholeWord ? `\\b${searchTerm}\\b` : searchTerm
    const regex = new RegExp(pattern, flags)

    for (let i = 1; i <= doc.numPages; i++) {
      const text = await this.getPageText(documentId, i)
      const matches = text.match(regex)
      
      if (matches && matches.length > 0) {
        results.push({
          pageNumber: i,
          matches: matches.length
        })
      }
    }

    return results
  }

  clearCache(): void {
    this.pageCache.clear()
  }

  async saveDocumentToStorage(
    _documentId: string,
    name: string,
    data: ArrayBuffer
  ): Promise<void> {
    const checksum = await this.computeChecksum(data)
    
    await storageService.saveDocument({
      name,
      fileSize: data.byteLength,
      fileType: 'application/pdf',
      data,
      checksum,
      isEncrypted: false
    })
  }

  private async computeChecksum(data: ArrayBuffer): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  }
}

export const pdfService = new PDFService()
