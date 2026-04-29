import React, { useState, useRef, useCallback } from 'react'
import type { Annotation, AnnotationType } from '@/types/index'

interface AnnotationOverlayProps {
  annotations: Annotation[]
  selectedAnnotation: Annotation | null
  activeTool: AnnotationType | 'select' | 'pan'
  scale: number
  onAnnotationCreate?: (annotation: Partial<Annotation>) => void
  onAnnotationSelect?: (annotation: Annotation | null) => void
  onAnnotationUpdate?: (id: string, updates: Partial<Annotation>) => void
  onAnnotationDelete?: (id: string, permanent?: boolean) => void
}

export function AnnotationOverlay({
  annotations,
  selectedAnnotation,
  activeTool,
  scale,
  onAnnotationCreate,
  onAnnotationSelect,
  onAnnotationUpdate
}: AnnotationOverlayProps): React.ReactElement {
  const overlayRef = useRef<HTMLDivElement>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [startPos, setStartPos] = useState({ x: 0, y: 0 })
  const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 })
  const [isResizing, setIsResizing] = useState(false)
  const [resizeCorner, setResizeCorner] = useState<string | null>(null)

  const getEventPosition = useCallback((e: React.MouseEvent | React.TouchEvent): { x: number; y: number } => {
    if (!overlayRef.current) return { x: 0, y: 0 }
    
    const rect = overlayRef.current.getBoundingClientRect()
    
    if ('touches' in e) {
      const touch = e.touches[0]
      if (touch) {
        return {
          x: (touch.clientX - rect.left) / scale,
          y: (touch.clientY - rect.top) / scale
        }
      }
      return { x: 0, y: 0 }
    }
    
    const mouseEvent = e as React.MouseEvent
    return {
      x: (mouseEvent.clientX - rect.left) / scale,
      y: (mouseEvent.clientY - rect.top) / scale
    }
  }, [scale])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (activeTool === 'select' || activeTool === 'pan') {
      const pos = getEventPosition(e)
      
      const clickedAnnotation = annotations.find(ann =>
        pos.x >= ann.x &&
        pos.x <= ann.x + ann.width &&
        pos.y >= ann.y &&
        pos.y <= ann.y + ann.height
      )
      
      if (clickedAnnotation) {
        onAnnotationSelect?.(clickedAnnotation)
      } else {
        onAnnotationSelect?.(null)
      }
      return
    }

    const pos = getEventPosition(e)
    setStartPos(pos)
    setCurrentPos(pos)
    setIsDrawing(true)
  }, [activeTool, annotations, getEventPosition, onAnnotationSelect])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDrawing && !isResizing) return
    
    const pos = getEventPosition(e)
    
    if (isDrawing) {
      setCurrentPos(pos)
    }
    
    if (isResizing && selectedAnnotation && resizeCorner) {
      let updates: Partial<Annotation> = {}
      
      switch (resizeCorner) {
        case 'topLeft':
          updates = {
            x: pos.x,
            y: pos.y,
            width: selectedAnnotation.x + selectedAnnotation.width - pos.x,
            height: selectedAnnotation.y + selectedAnnotation.height - pos.y
          }
          break
        case 'topRight':
          updates = {
            y: pos.y,
            width: pos.x - selectedAnnotation.x,
            height: selectedAnnotation.y + selectedAnnotation.height - pos.y
          }
          break
        case 'bottomLeft':
          updates = {
            x: pos.x,
            width: selectedAnnotation.x + selectedAnnotation.width - pos.x,
            height: pos.y - selectedAnnotation.y
          }
          break
        case 'bottomRight':
          updates = {
            width: pos.x - selectedAnnotation.x,
            height: pos.y - selectedAnnotation.y
          }
          break
      }
      
      if (updates.width !== undefined && updates.width > 0 && 
          updates.height !== undefined && updates.height > 0) {
        onAnnotationUpdate?.(selectedAnnotation.id, updates)
      }
    }
  }, [isDrawing, isResizing, getEventPosition, selectedAnnotation, resizeCorner, onAnnotationUpdate])

  const handleMouseUp = useCallback(() => {
    if (isDrawing) {
      const x = Math.min(startPos.x, currentPos.x)
      const y = Math.min(startPos.y, currentPos.y)
      const width = Math.abs(currentPos.x - startPos.x)
      const height = Math.abs(currentPos.y - startPos.y)
      
      if (width > 5 && height > 5) {
        onAnnotationCreate?.({
          type: activeTool as AnnotationType,
          x,
          y,
          width,
          height
        })
      }
      
      setIsDrawing(false)
    }
    
    if (isResizing) {
      setIsResizing(false)
      setResizeCorner(null)
    }
  }, [isDrawing, isResizing, startPos, currentPos, activeTool, onAnnotationCreate])

  const handleResizeStart = useCallback((corner: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setIsResizing(true)
    setResizeCorner(corner)
  }, [])

  const getAnnotationStyle = (annotation: Annotation): React.CSSProperties => {
    const isSelected = selectedAnnotation?.id === annotation.id
    
    const opacity = annotation.opacity || 0.5
    
    const baseStyle: React.CSSProperties = {
      position: 'absolute',
      left: annotation.x,
      top: annotation.y,
      width: annotation.width,
      height: annotation.height,
      cursor: isSelected ? 'move' : 'pointer'
    }

    switch (annotation.type) {
      case 'highlight':
        return {
          ...baseStyle,
          backgroundColor: annotation.color,
          opacity,
          mixBlendMode: 'multiply'
        }
      
      case 'underline':
        return {
          ...baseStyle,
          height: 3,
          top: annotation.y + annotation.height - 3,
          backgroundColor: annotation.color,
          opacity: 0.8
        }
      
      case 'strikethrough':
        return {
          ...baseStyle,
          height: 3,
          top: annotation.y + annotation.height / 2,
          backgroundColor: annotation.color,
          opacity: 0.8
        }
      
      case 'rect':
        return {
          ...baseStyle,
          border: `2px solid ${annotation.color}`,
          backgroundColor: 'transparent',
          opacity: 1
        }
      
      case 'circle':
        return {
          ...baseStyle,
          border: `2px solid ${annotation.color}`,
          backgroundColor: 'transparent',
          borderRadius: '50%',
          opacity: 1
        }
      
      case 'text':
        return {
          ...baseStyle,
          backgroundColor: 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 1
        }
      
      case 'stamp':
      case 'signature':
        return {
          ...baseStyle,
          backgroundColor: 'transparent',
          opacity: 1
        }
      
      default:
        return baseStyle
    }
  }

  const renderResizeHandles = (annotation: Annotation): React.ReactNode => {
    if (selectedAnnotation?.id !== annotation.id) return null

    const handleSize = 8
    const handleStyle: React.CSSProperties = {
      position: 'absolute',
      width: handleSize,
      height: handleSize,
      backgroundColor: 'white',
      border: '1px solid #333',
      cursor: 'pointer',
      zIndex: 10
    }

    return (
      <>
        <div
          style={{ ...handleStyle, top: -handleSize / 2, left: -handleSize / 2, cursor: 'nw-resize' }}
          onMouseDown={(e) => handleResizeStart('topLeft', e)}
        />
        <div
          style={{ ...handleStyle, top: -handleSize / 2, right: -handleSize / 2, cursor: 'ne-resize' }}
          onMouseDown={(e) => handleResizeStart('topRight', e)}
        />
        <div
          style={{ ...handleStyle, bottom: -handleSize / 2, left: -handleSize / 2, cursor: 'sw-resize' }}
          onMouseDown={(e) => handleResizeStart('bottomLeft', e)}
        />
        <div
          style={{ ...handleStyle, bottom: -handleSize / 2, right: -handleSize / 2, cursor: 'se-resize' }}
          onMouseDown={(e) => handleResizeStart('bottomRight', e)}
        />
      </>
    )
  }

  const renderDrawingPreview = (): React.ReactNode => {
    if (!isDrawing) return null

    const x = Math.min(startPos.x, currentPos.x)
    const y = Math.min(startPos.y, currentPos.y)
    const width = Math.abs(currentPos.x - startPos.x)
    const height = Math.abs(currentPos.y - startPos.y)

    return (
      <div
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width,
          height,
          border: '2px dashed #333',
          backgroundColor: 'rgba(0, 0, 0, 0.1)',
          pointerEvents: 'none'
        }}
      />
    )
  }

  const getCursorForTool = (): string => {
    switch (activeTool) {
      case 'select':
        return 'default'
      case 'pan':
        return 'grab'
      default:
        return 'crosshair'
    }
  }

  return (
    <div
      ref={overlayRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        cursor: getCursorForTool()
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {annotations.filter(ann => !ann.deleted).map((annotation) => (
        <div
          key={annotation.id}
          style={getAnnotationStyle(annotation)}
          onClick={(e) => {
            if (activeTool === 'select') {
              e.stopPropagation()
              onAnnotationSelect?.(annotation)
            }
          }}
        >
          {annotation.type === 'text' && annotation.content && (
            <span
              style={{
                color: annotation.color,
                fontSize: 14,
                fontWeight: 'bold'
              }}
            >
              {annotation.content}
            </span>
          )}
          {renderResizeHandles(annotation)}
        </div>
      ))}
      
      {renderDrawingPreview()}
    </div>
  )
}
