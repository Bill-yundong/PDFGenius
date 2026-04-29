import React, { useState, useRef, useEffect } from 'react'

interface ZoomControlsProps {
  scale: number
  rotation: number
  onScaleChange: (scale: number) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onRotateClockwise: () => void
  onRotateCounterClockwise: () => void
}

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3, 4, 5, 6, 8, 10]

export function ZoomControls({
  scale,
  rotation,
  onScaleChange,
  onZoomIn,
  onZoomOut,
  onRotateClockwise,
  onRotateCounterClockwise
}: ZoomControlsProps): React.ReactElement {
  const [showZoomMenu, setShowZoomMenu] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [inputValue, setInputValue] = useState(String(Math.round(scale * 100)))
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowZoomMenu(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleFocus = () => {
    setInputValue(String(Math.round(scale * 100)))
    setIsEditing(true)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value)
  }

  const submitInput = () => {
    const value = parseInt(inputValue, 10)
    if (!isNaN(value) && value >= 10 && value <= 1000) {
      onScaleChange(value / 100)
    }
    setIsEditing(false)
  }

  const handleInputBlur = () => {
    submitInput()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      submitInput()
    } else if (e.key === 'Escape') {
      setIsEditing(false)
    }
  }

  const getRotationLabel = (deg: number): string => {
    const labels: Record<number, string> = {
      0: '0°',
      90: '90°',
      180: '180°',
      270: '270°'
    }
    return labels[deg] || `${deg}°`
  }

  return (
    <div className="flex items-center space-x-2">
      <button
        onClick={onZoomOut}
        disabled={scale <= 0.1}
        className={`p-2 rounded transition-colors ${
          scale <= 0.1
            ? 'text-gray-300 cursor-not-allowed'
            : 'hover:bg-gray-100 text-gray-700'
        }`}
        title="Zoom Out"
      >
        −
      </button>

      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setShowZoomMenu(!showZoomMenu)}
          className="flex items-center space-x-1 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
        >
          {isEditing ? (
            <input
              type="number"
              value={inputValue}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              onKeyDown={handleKeyDown}
              onFocus={handleFocus}
              min={10}
              max={1000}
              className="w-12 px-1 py-0.5 text-center text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span
              onClick={handleFocus}
              className="text-sm text-gray-700 min-w-[3rem] text-center"
            >
              {Math.round(scale * 100)}%
            </span>
          )}
          <span className="text-gray-400 text-xs">▼</span>
        </button>

        {showZoomMenu && (
          <div className="absolute top-full right-0 mt-2 py-2 bg-white rounded-lg shadow-lg border border-gray-200 z-50 min-w-32">
            {ZOOM_LEVELS.map((zoom) => (
              <button
                key={zoom}
                onClick={() => {
                  onScaleChange(zoom)
                  setShowZoomMenu(false)
                }}
                className={`w-full px-4 py-2 text-left text-sm transition-colors ${
                  Math.abs(zoom - scale) < 0.01
                    ? 'bg-blue-50 text-blue-700'
                    : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                {Math.round(zoom * 100)}%
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        onClick={onZoomIn}
        disabled={scale >= 10}
        className={`p-2 rounded transition-colors ${
          scale >= 10
            ? 'text-gray-300 cursor-not-allowed'
            : 'hover:bg-gray-100 text-gray-700'
        }`}
        title="Zoom In"
      >
        +
      </button>

      <div className="h-6 w-px bg-gray-300 mx-1" />

      <div className="flex items-center space-x-1">
        <button
          onClick={onRotateCounterClockwise}
          className="p-2 rounded hover:bg-gray-100 text-gray-700 transition-colors"
          title="Rotate Counter-Clockwise"
        >
          ↺
        </button>

        <span className="text-sm text-gray-500 min-w-[2rem] text-center">
          {getRotationLabel(rotation)}
        </span>

        <button
          onClick={onRotateClockwise}
          className="p-2 rounded hover:bg-gray-100 text-gray-700 transition-colors"
          title="Rotate Clockwise"
        >
          ↻
        </button>
      </div>
    </div>
  )
}
