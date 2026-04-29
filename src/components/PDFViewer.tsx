import React, { useState, useCallback, useEffect, useRef } from 'react'
import { usePDF, useAnnotation, useSignature } from '@hooks/index'
import type { Annotation, AnnotationType, DocumentLoadProgress } from '@/types/index'
import { AnnotationOverlay } from './AnnotationOverlay'
import { Toolbar } from './Toolbar'
import { PageNavigation } from './PageNavigation'
import { ZoomControls } from './ZoomControls'

interface PDFViewerProps {
  documentData?: ArrayBuffer
  documentId?: string
  initialScale?: number
  onLoadProgress?: (progress: DocumentLoadProgress) => void
  onDocumentLoad?: (documentId: string, pageCount: number) => void
  onError?: (error: Error) => void
  readOnly?: boolean
}

export function PDFViewer({
  documentData,
  documentId: externalDocumentId,
  initialScale = 1,
  onLoadProgress,
  onDocumentLoad,
  onError,
  readOnly = false
}: PDFViewerProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null)
  const [documentId, setDocumentId] = useState<string | null>(externalDocumentId || null)
  const [activeTool, setActiveTool] = useState<AnnotationType | 'select' | 'pan'>('select')
  const [selectedColor, setSelectedColor] = useState('#ff0000')
  const [signerName, setSignerName] = useState('')

  const {
    document,
    currentPage,
    totalPages,
    scale,
    rotation,
    isLoading,
    error: pdfError,
    canvasRef,
    
    loadDocument,
    closeDocument,
    goToPage,
    nextPage,
    prevPage,
    setScale: updateScale,
    zoomIn,
    zoomOut,
    rotateClockwise,
    rotateCounterClockwise
  } = usePDF({
    onLoadProgress,
    onError,
    initialScale
  })

  const {
    selectedAnnotation,
    
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    selectAnnotation,
    getAnnotationsByPage,
    undo,
    redo,
    canUndo,
    canRedo
  } = useAnnotation(documentId, {
    onError
  })

  const {
    keyPair,
    isSupported: cryptoSupported,
    
    generateKeyPair,
    signDocument
  } = useSignature(documentId, {
    onError
  })

  const pageAnnotations = getAnnotationsByPage(currentPage)

  const handleDocumentLoad = useCallback(async (data: ArrayBuffer) => {
    try {
      const doc = await loadDocument(data)
      setDocumentId(doc.id)
      onDocumentLoad?.(doc.id, doc.pages)
    } catch (err) {
      onError?.(err as Error)
    }
  }, [loadDocument, onDocumentLoad, onError])

  useEffect(() => {
    if (documentData) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      handleDocumentLoad(documentData)
    }
    return () => {
      closeDocument()
    }
  }, [documentData, handleDocumentLoad, closeDocument])

  const handleAnnotationCreate = useCallback((annotation: Partial<Annotation>) => {
    if (readOnly) return
    
    const baseAnnotation: Omit<Annotation, 'id' | 'createdAt' | 'updatedAt' | 'deleted'> = {
      type: activeTool as AnnotationType,
      pageNumber: currentPage,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      color: selectedColor,
      opacity: 0.5,
      author: 'Current User'
    }
    
    addAnnotation({
      ...baseAnnotation,
      ...annotation
    } as Omit<Annotation, 'id' | 'createdAt' | 'updatedAt' | 'deleted'>)
  }, [activeTool, currentPage, selectedColor, readOnly, addAnnotation])

  const handleSignDocument = useCallback(async () => {
    if (!documentData || !keyPair?.privateKey) return
    
    const signature = await signDocument(
      documentData,
      signerName || 'Anonymous',
      'user-1'
    )
    
    return signature
  }, [documentData, keyPair, signerName, signDocument])

  const handleGenerateKeyPair = useCallback(async () => {
    await generateKeyPair()
  }, [generateKeyPair])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading document...</p>
        </div>
      </div>
    )
  }

  if (pdfError) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center text-red-500">
          <p className="font-semibold">Error loading document</p>
          <p className="text-sm mt-2">{pdfError.message}</p>
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="flex flex-col h-full bg-gray-100">
      <Toolbar
        activeTool={activeTool}
        onToolChange={setActiveTool}
        selectedColor={selectedColor}
        onColorChange={setSelectedColor}
        readOnly={readOnly}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onGenerateKey={handleGenerateKeyPair}
        hasKeyPair={!!keyPair}
        cryptoSupported={cryptoSupported}
        onSignDocument={handleSignDocument}
        signerName={signerName}
        onSignerNameChange={setSignerName}
      />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto p-4">
          <div 
            className="relative inline-block"
            style={{ transform: `scale(${scale})` }}
          >
            <canvas
              ref={canvasRef}
              className="shadow-lg bg-white"
              style={{ display: 'block' }}
            />
            
            {!readOnly && document && (
              <AnnotationOverlay
                annotations={pageAnnotations}
                selectedAnnotation={selectedAnnotation}
                activeTool={activeTool}
                scale={scale}
                onAnnotationCreate={handleAnnotationCreate}
                onAnnotationSelect={selectAnnotation}
                onAnnotationUpdate={updateAnnotation}
                onAnnotationDelete={deleteAnnotation}
              />
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border-t border-gray-200 px-4 py-2">
        <div className="flex items-center justify-between">
          <PageNavigation
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={goToPage}
            onNextPage={nextPage}
            onPrevPage={prevPage}
          />
          
          <ZoomControls
            scale={scale}
            onScaleChange={updateScale}
            onZoomIn={zoomIn}
            onZoomOut={zoomOut}
            onRotateClockwise={rotateClockwise}
            onRotateCounterClockwise={rotateCounterClockwise}
            rotation={rotation}
          />
        </div>
      </div>
    </div>
  )
}
