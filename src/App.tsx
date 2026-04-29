import React, { useState, useCallback } from 'react'
import { FileUploader, PDFViewer } from '@components/index'
import type { DocumentLoadProgress } from '@/types/index'
import './App.css'

function App(): React.ReactElement {
  const [documentData, setDocumentData] = useState<ArrayBuffer | null>(null)
  const [documentName, setDocumentName] = useState<string>('')
  const [loadProgress, setLoadProgress] = useState<DocumentLoadProgress | null>(null)
  const [error, setError] = useState<Error | null>(null)

  const handleFileSelect = useCallback((file: File, data: ArrayBuffer) => {
    setDocumentData(data)
    setDocumentName(file.name)
    setError(null)
  }, [])

  const handleLoadProgress = useCallback((progress: DocumentLoadProgress) => {
    setLoadProgress(progress)
  }, [])

  const handleDocumentLoad = useCallback((docId: string, pageCount: number) => {
    console.log(`Document loaded: ${docId}, pages: ${pageCount}`)
  }, [])

  const handleError = useCallback((err: Error) => {
    setError(err)
    console.error('Error:', err)
  }, [])

  const handleCloseDocument = useCallback(() => {
    setDocumentData(null)
    setDocumentName('')
    setLoadProgress(null)
    setError(null)
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center space-x-3">
            <span className="text-3xl">📄</span>
            <div>
              <h1 className="text-xl font-bold text-gray-900">PDFGenius</h1>
              <p className="text-sm text-gray-500">Advanced PDF Viewer & Annotator</p>
            </div>
          </div>
          
          {documentData && documentName && (
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <span className="text-gray-500 text-sm">Document:</span>
                <span className="font-medium text-gray-900">{documentName}</span>
              </div>
              <button
                onClick={handleCloseDocument}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="max-w-7xl mx-auto h-full">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-center space-x-2">
                <span className="text-red-500">⚠️</span>
                <p className="text-red-700">{error.message}</p>
              </div>
            </div>
          )}

          {!documentData ? (
            <div className="max-w-2xl mx-auto mt-12">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                  Welcome to PDFGenius
                </h2>
                <p className="text-gray-600">
                  Upload a PDF document to get started with viewing, annotating, and signing.
                </p>
              </div>

              <FileUploader
                onFileSelect={handleFileSelect}
                onError={handleError}
                maxSize={200 * 1024 * 1024}
              />

              <div className="mt-8 grid grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                  <div className="text-2xl mb-2">⚡</div>
                  <h3 className="font-medium text-gray-900 mb-1">High Performance</h3>
                  <p className="text-sm text-gray-500">
                    Optimized for large documents with Web Worker rendering
                  </p>
                </div>
                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                  <div className="text-2xl mb-2">🔒</div>
                  <h3 className="font-medium text-gray-900 mb-1">Secure & Private</h3>
                  <p className="text-sm text-gray-500">
                    Web Crypto digital signatures, data never leaves your browser
                  </p>
                </div>
                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                  <div className="text-2xl mb-2">💾</div>
                  <h3 className="font-medium text-gray-900 mb-1">Local Storage</h3>
                  <p className="text-sm text-gray-500">
                    IndexedDB powered storage with breakpoint resuming
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
              <div className="h-16 flex items-center px-4 border-b border-gray-200 bg-gray-50">
                {loadProgress && loadProgress.status === 'loading' && (
                  <div className="flex items-center space-x-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent"></div>
                    <span className="text-sm text-gray-600">
                      Loading: {Math.round(loadProgress.progress * 100)}%
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-hidden">
                <PDFViewer
                  documentData={documentData}
                  onLoadProgress={handleLoadProgress}
                  onDocumentLoad={handleDocumentLoad}
                  onError={handleError}
                  readOnly={false}
                />
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <p className="text-sm text-gray-500">
            PDFGenius - Built with React, TypeScript, and Web Technologies
          </p>
          <div className="flex items-center space-x-4">
            <span className="text-xs text-gray-400">
              Core Technologies: PDF.js • Web Workers • Web Crypto • IndexedDB
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
