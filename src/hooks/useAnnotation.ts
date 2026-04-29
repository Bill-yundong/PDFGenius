import { useState, useCallback, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { storageService } from '@services/index'
import type {
  Annotation,
  AnnotationType
} from '@/types/index'

interface UseAnnotationOptions {
  onAnnotationChange?: ((annotations: Annotation[]) => void) | undefined
  onError?: ((error: Error) => void) | undefined
}

interface UseAnnotationReturn {
  annotations: Annotation[]
  selectedAnnotation: Annotation | null
  isLoading: boolean
  error: Error | null

  addAnnotation: (annotation: Omit<Annotation, 'id' | 'createdAt' | 'updatedAt' | 'deleted'>) => Promise<Annotation>
  updateAnnotation: (id: string, updates: Partial<Annotation>) => Promise<Annotation>
  deleteAnnotation: (id: string, permanent?: boolean) => Promise<void>
  restoreAnnotation: (id: string) => Promise<Annotation>
  selectAnnotation: (annotation: Annotation | null) => void
  getAnnotationsByPage: (pageNumber: number) => Annotation[]
  getAnnotationsByType: (type: AnnotationType) => Annotation[]
  clearAllAnnotations: (permanent?: boolean) => Promise<void>
  loadAnnotations: (documentId: string) => Promise<Annotation[]>
  saveAnnotations: () => Promise<void>
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

const MAX_HISTORY = 50

export function useAnnotation(
  documentId: string | null,
  options: UseAnnotationOptions = {}
): UseAnnotationReturn {
  const { onAnnotationChange, onError } = options

  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [selectedAnnotation, setSelectedAnnotation] = useState<Annotation | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const [history, setHistory] = useState<Annotation[][]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)

  const saveToHistory = useCallback((newAnnotations: Annotation[]) => {
    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1)
      if (newHistory.length >= MAX_HISTORY) {
        newHistory.shift()
      }
      newHistory.push([...newAnnotations])
      return newHistory
    })
    setHistoryIndex(prev => Math.min(prev + 1, MAX_HISTORY - 1))
  }, [historyIndex])

  const addAnnotation = useCallback(async (
    annotationData: Omit<Annotation, 'id' | 'createdAt' | 'updatedAt' | 'deleted'>
  ): Promise<Annotation> => {
    try {
      const now = Date.now()
      const annotation: Annotation = {
        ...annotationData,
        id: uuidv4(),
        createdAt: now,
        updatedAt: now,
        deleted: false
      }

      const newAnnotations = [...annotations, annotation]
      saveToHistory(newAnnotations)
      setAnnotations(newAnnotations)
      setSelectedAnnotation(annotation)
      onAnnotationChange?.(newAnnotations)

      if (documentId) {
        await storageService.saveAnnotation({
          documentId,
          data: JSON.stringify(annotation),
          deleted: false
        })
      }

      return annotation
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    }
  }, [annotations, documentId, onAnnotationChange, onError, saveToHistory])

  const updateAnnotation = useCallback(async (
    id: string,
    updates: Partial<Annotation>
  ): Promise<Annotation> => {
    try {
      const index = annotations.findIndex(a => a.id === id)
      if (index === -1) {
        throw new Error(`Annotation with id ${id} not found`)
      }

      const updated: Annotation = {
        ...annotations[index] as Annotation,
        ...updates,
        updatedAt: Date.now()
      }

      const newAnnotations = [...annotations]
      newAnnotations[index] = updated
      saveToHistory(newAnnotations)
      setAnnotations(newAnnotations)
      setSelectedAnnotation(updated)
      onAnnotationChange?.(newAnnotations)

      return updated
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    }
  }, [annotations, onAnnotationChange, onError, saveToHistory])

  const deleteAnnotation = useCallback(async (
    id: string,
    permanent = false
  ): Promise<void> => {
    try {
      if (permanent) {
        const newAnnotations = annotations.filter(a => a.id !== id)
        saveToHistory(newAnnotations)
        setAnnotations(newAnnotations)
        
        if (selectedAnnotation?.id === id) {
          setSelectedAnnotation(null)
        }
        
        onAnnotationChange?.(newAnnotations)
      } else {
        const index = annotations.findIndex(a => a.id === id)
        if (index !== -1) {
          const updated: Annotation = {
            ...annotations[index] as Annotation,
            deleted: true,
            updatedAt: Date.now()
          }

          const newAnnotations = [...annotations]
          newAnnotations[index] = updated
          saveToHistory(newAnnotations)
          setAnnotations(newAnnotations)
          
          if (selectedAnnotation?.id === id) {
            setSelectedAnnotation(null)
          }
          
          onAnnotationChange?.(newAnnotations)
        }
      }
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    }
  }, [annotations, selectedAnnotation, onAnnotationChange, onError, saveToHistory])

  const restoreAnnotation = useCallback(async (
    id: string
  ): Promise<Annotation> => {
    const index = annotations.findIndex(a => a.id === id)
    if (index === -1) {
      throw new Error(`Annotation with id ${id} not found`)
    }

    const updated: Annotation = {
      ...annotations[index] as Annotation,
      deleted: false,
      updatedAt: Date.now()
    }

    const newAnnotations = [...annotations]
    newAnnotations[index] = updated
    saveToHistory(newAnnotations)
    setAnnotations(newAnnotations)
    onAnnotationChange?.(newAnnotations)

    return updated
  }, [annotations, onAnnotationChange, saveToHistory])

  const selectAnnotation = useCallback((annotation: Annotation | null) => {
    setSelectedAnnotation(annotation)
  }, [])

  const getAnnotationsByPage = useCallback((pageNumber: number): Annotation[] => {
    return annotations.filter(a => a.pageNumber === pageNumber && !a.deleted)
  }, [annotations])

  const getAnnotationsByType = useCallback((type: AnnotationType): Annotation[] => {
    return annotations.filter(a => a.type === type && !a.deleted)
  }, [annotations])

  const clearAllAnnotations = useCallback(async (permanent = false): Promise<void> => {
    if (permanent) {
      saveToHistory(annotations)
      setAnnotations([])
      setSelectedAnnotation(null)
      onAnnotationChange?.([])
    } else {
      const newAnnotations = annotations.map(a => ({
        ...a,
        deleted: true,
        updatedAt: Date.now()
      }))
      saveToHistory(annotations)
      setAnnotations(newAnnotations)
      setSelectedAnnotation(null)
      onAnnotationChange?.(newAnnotations)
    }
  }, [annotations, onAnnotationChange, saveToHistory])

  const loadAnnotations = useCallback(async (docId: string): Promise<Annotation[]> => {
    setIsLoading(true)
    setError(null)

    try {
      const storageAnnotations = await storageService.getAnnotations(docId)
      
      const loadedAnnotations: Annotation[] = storageAnnotations
        .map(storage => {
          try {
            return JSON.parse(storage.data) as Annotation
          } catch {
            return null
          }
        })
        .filter((a): a is Annotation => a !== null)

      setAnnotations(loadedAnnotations)
      onAnnotationChange?.(loadedAnnotations)

      setHistory([[...loadedAnnotations]])
      setHistoryIndex(0)

      return loadedAnnotations
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onAnnotationChange, onError])

  const saveAnnotations = useCallback(async (): Promise<void> => {
    if (!documentId) return

    for (const annotation of annotations) {
      const existing = await storageService.getAnnotations(documentId)
      const match = existing.find(a => {
        try {
          const parsed = JSON.parse(a.data) as Annotation
          return parsed.id === annotation.id
        } catch {
          return false
        }
      })

      if (match) {
        await storageService.updateAnnotation(match.id, {
          data: JSON.stringify(annotation),
          updatedAt: Date.now(),
          deleted: annotation.deleted || false
        })
      } else {
        await storageService.saveAnnotation({
          documentId,
          data: JSON.stringify(annotation),
          deleted: annotation.deleted || false
        })
      }
    }
  }, [annotations, documentId])

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1
      setHistoryIndex(newIndex)
      const prevAnnotations = history[newIndex]
      if (prevAnnotations) {
        setAnnotations([...prevAnnotations])
        onAnnotationChange?.(prevAnnotations)
      }
    }
  }, [historyIndex, history, onAnnotationChange])

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1
      setHistoryIndex(newIndex)
      const nextAnnotations = history[newIndex]
      if (nextAnnotations) {
        setAnnotations([...nextAnnotations])
        onAnnotationChange?.(nextAnnotations)
      }
    }
  }, [historyIndex, history, onAnnotationChange])

  const canUndo = historyIndex > 0
  const canRedo = historyIndex < history.length - 1

  useEffect(() => {
    if (documentId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadAnnotations(documentId)
    }
  }, [documentId, loadAnnotations])

  return {
    annotations,
    selectedAnnotation,
    isLoading,
    error,

    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    restoreAnnotation,
    selectAnnotation,
    getAnnotationsByPage,
    getAnnotationsByType,
    clearAllAnnotations,
    loadAnnotations,
    saveAnnotations,
    undo,
    redo,
    canUndo,
    canRedo
  }
}
