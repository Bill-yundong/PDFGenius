import React, { useState } from 'react'
import type { AnnotationType } from '@/types/index'

interface ToolbarProps {
  activeTool: AnnotationType | 'select' | 'pan'
  onToolChange: (tool: AnnotationType | 'select' | 'pan') => void
  selectedColor: string
  onColorChange: (color: string) => void
  readOnly: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onGenerateKey: () => Promise<void>
  hasKeyPair: boolean
  cryptoSupported: boolean
  onSignDocument: () => Promise<unknown>
  signerName: string
  onSignerNameChange: (name: string) => void
}

const COLORS = [
  '#ff0000',
  '#00ff00',
  '#0000ff',
  '#ffff00',
  '#ff00ff',
  '#00ffff',
  '#ff8800',
  '#8800ff',
  '#000000',
  '#ffffff'
]

const TOOLS: Array<{ id: AnnotationType | 'select' | 'pan'; label: string; icon: string }> = [
  { id: 'select', label: 'Select', icon: '↖' },
  { id: 'pan', label: 'Pan', icon: '✋' },
  { id: 'highlight', label: 'Highlight', icon: '🖍' },
  { id: 'underline', label: 'Underline', icon: 'U̲' },
  { id: 'strikethrough', label: 'Strikethrough', icon: 'S̶' },
  { id: 'rect', label: 'Rectangle', icon: '□' },
  { id: 'circle', label: 'Circle', icon: '○' },
  { id: 'text', label: 'Text', icon: 'T' },
  { id: 'stamp', label: 'Stamp', icon: '📌' }
]

export function Toolbar({
  activeTool,
  onToolChange,
  selectedColor,
  onColorChange,
  readOnly,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onGenerateKey,
  hasKeyPair,
  cryptoSupported,
  onSignDocument,
  signerName,
  onSignerNameChange
}: ToolbarProps): React.ReactElement {
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [showSignaturePanel, setShowSignaturePanel] = useState(false)

  return (
    <div className="bg-white border-b border-gray-200 px-4 py-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1">
            <button
              onClick={onUndo}
              disabled={!canUndo || readOnly}
              className={`p-2 rounded ${
                canUndo && !readOnly
                  ? 'hover:bg-gray-100 text-gray-700'
                  : 'text-gray-300 cursor-not-allowed'
              }`}
              title="Undo"
            >
              ↩
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo || readOnly}
              className={`p-2 rounded ${
                canRedo && !readOnly
                  ? 'hover:bg-gray-100 text-gray-700'
                  : 'text-gray-300 cursor-not-allowed'
              }`}
              title="Redo"
            >
              ↪
            </button>
          </div>

          <div className="h-6 w-px bg-gray-300 mx-2" />

          <div className="flex items-center space-x-1">
            {TOOLS.map((tool) => (
              <button
                key={tool.id}
                onClick={() => onToolChange(tool.id)}
                disabled={readOnly && tool.id !== 'select' && tool.id !== 'pan'}
                className={`p-2 rounded text-sm font-medium transition-colors ${
                  activeTool === tool.id
                    ? 'bg-blue-500 text-white'
                    : readOnly && tool.id !== 'select' && tool.id !== 'pan'
                      ? 'text-gray-300 cursor-not-allowed'
                      : 'hover:bg-gray-100 text-gray-700'
                }`}
                title={tool.label}
              >
                {tool.icon}
              </button>
            ))}
          </div>

          {!readOnly && (
            <>
              <div className="h-6 w-px bg-gray-300 mx-2" />

              <div className="relative">
                <button
                  onClick={() => setShowColorPicker(!showColorPicker)}
                  className="flex items-center space-x-2 p-2 rounded hover:bg-gray-100"
                  title="Color"
                >
                  <div
                    className="w-5 h-5 rounded border border-gray-300"
                    style={{ backgroundColor: selectedColor }}
                  />
                  <span className="text-xs text-gray-600">{selectedColor}</span>
                </button>

                {showColorPicker && (
                  <div className="absolute top-full left-0 mt-2 p-2 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                    <div className="grid grid-cols-5 gap-2">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          onClick={() => {
                            onColorChange(color)
                            setShowColorPicker(false)
                          }}
                          className={`w-8 h-8 rounded border-2 transition-transform hover:scale-110 ${
                            selectedColor === color ? 'border-gray-900' : 'border-gray-300'
                          }`}
                          style={{ backgroundColor: color }}
                          title={color}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {cryptoSupported && !readOnly && (
            <>
              <div className="h-6 w-px bg-gray-300 mx-2" />

              <div className="relative">
                <button
                  onClick={() => setShowSignaturePanel(!showSignaturePanel)}
                  className={`flex items-center space-x-2 p-2 rounded ${
                    hasKeyPair
                      ? 'hover:bg-green-50 text-green-700'
                      : 'hover:bg-blue-50 text-blue-700'
                  }`}
                  title="Digital Signature"
                >
                  <span>✍️</span>
                  <span className="text-sm font-medium">
                    {hasKeyPair ? 'Sign' : 'Generate Key'}
                  </span>
                </button>

                {showSignaturePanel && (
                  <div className="absolute top-full right-0 mt-2 p-4 bg-white rounded-lg shadow-lg border border-gray-200 z-50 w-72">
                    {!hasKeyPair ? (
                      <div className="space-y-4">
                        <p className="text-sm text-gray-600">
                          Generate a cryptographic key pair to sign documents.
                        </p>
                        <button
                          onClick={async () => {
                            await onGenerateKey()
                            setShowSignaturePanel(false)
                          }}
                          className="w-full py-2 px-4 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                        >
                          Generate Key Pair
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Signer Name
                          </label>
                          <input
                            type="text"
                            value={signerName}
                            onChange={(e) => onSignerNameChange(e.target.value)}
                            placeholder="Enter your name"
                            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <div className="flex-1 h-2 bg-green-100 rounded">
                            <div className="h-2 bg-green-500 rounded" style={{ width: '100%' }} />
                          </div>
                          <span className="text-xs text-green-600">Key Ready</span>
                        </div>
                        <button
                          onClick={async () => {
                            await onSignDocument()
                            setShowSignaturePanel(false)
                          }}
                          className="w-full py-2 px-4 bg-green-500 text-white rounded hover:bg-green-600 transition-colors"
                        >
                          Sign Document
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
