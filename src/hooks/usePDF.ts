import { useState, useCallback, useEffect, useRef } from 'react'
import { pdfService } from '@services/index'
import type {
  PDFDocument,
  PDFPage,
  RenderConfig,
  DocumentLoadProgress
} from '@/types/index'

interface UsePDFOptions {
  onLoadProgress?: ((progress: DocumentLoadProgress) => void) | undefined
  onPageChange?: ((page: number, totalPages: number) => void) | undefined
  onError?: ((error: Error) => void) | undefined
  initialScale?: number | undefined
}

interface UsePDFReturn {
  document: PDFDocument | null
  currentPage: number
  totalPages: number
  scale: number
  rotation: number
  isLoading: boolean
  isRendering: boolean
  error: Error | null
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  
  loadDocument: (data: ArrayBuffer, password?: string) => Promise<PDFDocument>
  closeDocument: () => Promise<void>
  goToPage: (pageNumber: number) => Promise<void>
  nextPage: () => Promise<void>
  prevPage: () => Promise<void>
  setScale: (scale: number) => Promise<void>
  setRotation: (rotation: number) => Promise<void>
  zoomIn: () => Promise<void>
  zoomOut: () => Promise<void>
  rotateClockwise: () => Promise<void>
  rotateCounterClockwise: () => Promise<void>
  searchText: (term: string, caseSensitive?: boolean, wholeWord?: boolean) => Promise<Array<{ pageNumber: number; matches: number }>>
  getCurrentPageInfo: () => Promise<PDFPage | undefined>
  cancelRender: () => void
}

export function usePDF(options: UsePDFOptions = {}): UsePDFReturn {
  const { onLoadProgress, onPageChange, onError, initialScale = 1 } = options
  
  const [document, setDocument] = useState<PDFDocument | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [scale, setScaleState] = useState(initialScale)
  const [rotation, setRotationState] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isRendering, setIsRendering] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderConfigRef = useRef<RenderConfig>({
    scale: initialScale,
    rotation: 0,
    devicePixelRatio: window.devicePixelRatio || 1,
    background: 'white'
  })
  const documentIdRef = useRef<string | null>(null)

  const renderCurrentPage = useCallback(async () => {
    if (!documentIdRef.current || !canvasRef.current) return
    
    setIsRendering(true)
    try {
      await pdfService.renderPage(
        documentIdRef.current,
        currentPage,
        canvasRef.current,
        renderConfigRef.current,
        (progress) => {
          if (onLoadProgress) {
            onLoadProgress({
              totalPages: document?.pages || 0,
              loadedPages: progress >= 100 ? currentPage : currentPage - 1,
              progress: progress / 100,
              status: progress >= 100 ? 'loaded' : 'loading'
            })
          }
        }
      )
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
    } finally {
      setIsRendering(false)
    }
  }, [currentPage, document, onLoadProgress, onError])

  useEffect(() => {
    if (documentIdRef.current && canvasRef.current) {
      renderCurrentPage()
    }
  }, [renderCurrentPage, scale, rotation])

  const loadDocument = useCallback(async (data: ArrayBuffer, password?: string): Promise<PDFDocument> => {
    setIsLoading(true)
    setError(null)
    
    try {
      const doc = await pdfService.loadDocument(data, password)
      documentIdRef.current = doc.id
      setDocument(doc)
      setCurrentPage(1)
      
      if (onLoadProgress) {
        onLoadProgress({
          totalPages: doc.pages,
          loadedPages: 0,
          progress: 0,
          status: 'loading'
        })
      }
      
      return doc
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onLoadProgress, onError])

  const closeDocument = useCallback(async (): Promise<void> => {
    if (documentIdRef.current) {
      pdfService.cancelRender(documentIdRef.current)
      await pdfService.closeDocument(documentIdRef.current)
      documentIdRef.current = null
    }
    setDocument(null)
    setCurrentPage(1)
    setScaleState(initialScale)
    setRotationState(0)
    setIsLoading(false)
    setIsRendering(false)
    setError(null)
  }, [initialScale])

  const goToPage = useCallback(async (pageNumber: number): Promise<void> => {
    if (!document) return
    
    const validPage = Math.max(1, Math.min(pageNumber, document.pages))
    if (validPage === currentPage) return
    
    setCurrentPage(validPage)
    onPageChange?.(validPage, document.pages)
  }, [document, currentPage, onPageChange])

  const nextPage = useCallback(async (): Promise<void> => {
    if (!document || currentPage >= document.pages) return
    await goToPage(currentPage + 1)
  }, [document, currentPage, goToPage])

  const prevPage = useCallback(async (): Promise<void> => {
    if (!document || currentPage <= 1) return
    await goToPage(currentPage - 1)
  }, [document, currentPage, goToPage])

  const setScale = useCallback(async (newScale: number): Promise<void> => {
    const clampedScale = Math.max(0.1, Math.min(newScale, 10))
    setScaleState(clampedScale)
    renderConfigRef.current = {
      ...renderConfigRef.current,
      scale: clampedScale
    }
  }, [])

  const setRotation = useCallback(async (newRotation: number): Promise<void> => {
    const validRotations = [0, 90, 180, 270]
    const clampedRotation = validRotations.includes(newRotation) ? newRotation : 0
    setRotationState(clampedRotation)
    renderConfigRef.current = {
      ...renderConfigRef.current,
      rotation: clampedRotation
    }
  }, [])

  const zoomIn = useCallback(async (): Promise<void> => {
    await setScale(scale + 0.25)
  }, [scale, setScale])

  const zoomOut = useCallback(async (): Promise<void> => {
    await setScale(scale - 0.25)
  }, [scale, setScale])

  const rotateClockwise = useCallback(async (): Promise<void> => {
    const newRotation = (rotation + 90) % 360
    await setRotation(newRotation)
  }, [rotation, setRotation])

  const rotateCounterClockwise = useCallback(async (): Promise<void> => {
    const newRotation = (rotation - 90 + 360) % 360
    await setRotation(newRotation)
  }, [rotation, setRotation])

  const searchText = useCallback(async (
    term: string,
    caseSensitive = false,
    wholeWord = false
  ): Promise<Array<{ pageNumber: number; matches: number }>> => {
    if (!documentIdRef.current) return []
    return pdfService.searchText(documentIdRef.current, term, caseSensitive, wholeWord)
  }, [])

  const getCurrentPageInfo = useCallback(async (): Promise<PDFPage | undefined> => {
    if (!documentIdRef.current) return undefined
    return pdfService.getPageInfo(documentIdRef.current, currentPage)
  }, [currentPage])

  const cancelRender = useCallback((): void => {
    if (documentIdRef.current) {
      pdfService.cancelRender(documentIdRef.current, currentPage)
    }
  }, [currentPage])

  useEffect(() => {
    return () => {
      if (documentIdRef.current) {
        pdfService.cancelRender(documentIdRef.current)
      }
    }
  }, [])

  return {
    document,
    currentPage,
    totalPages: document?.pages || 0,
    scale,
    rotation,
    isLoading,
    isRendering,
    error,
    canvasRef,
    
    loadDocument,
    closeDocument,
    goToPage,
    nextPage,
    prevPage,
    setScale,
    setRotation,
    zoomIn,
    zoomOut,
    rotateClockwise,
    rotateCounterClockwise,
    searchText,
    getCurrentPageInfo,
    cancelRender
  }
}
