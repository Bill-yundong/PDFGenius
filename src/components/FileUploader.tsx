import React, { useState, useRef, useCallback } from 'react'

interface FileUploaderProps {
  onFileSelect?: (file: File, data: ArrayBuffer) => void
  onError?: (error: Error) => void
  accept?: string
  maxSize?: number
  multiple?: boolean
}

export function FileUploader({
  onFileSelect,
  onError,
  accept = '.pdf',
  maxSize = 100 * 1024 * 1024,
  multiple = false
}: FileUploaderProps): React.ReactElement {
  const [isDragging, setIsDragging] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const validateFile = useCallback((file: File): boolean => {
    if (file.size > maxSize) {
      onError?.(new Error(`File size exceeds maximum allowed size of ${maxSize / (1024 * 1024)}MB`))
      return false
    }

    if (accept && !file.name.toLowerCase().match(/\.(pdf)$/i)) {
      onError?.(new Error(`Invalid file type. Expected: ${accept}`))
      return false
    }

    return true
  }, [maxSize, accept, onError])

  const handleFile = useCallback(async (file: File) => {
    if (!validateFile(file)) return

    setUploadProgress(0)

    try {
      const arrayBuffer = await file.arrayBuffer()
      setUploadProgress(100)
      onFileSelect?.(file, arrayBuffer)
    } catch (err) {
      onError?.(err as Error)
    } finally {
      setTimeout(() => setUploadProgress(0), 1000)
    }
  }, [validateFile, onFileSelect, onError])

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return

    if (multiple) {
      Array.from(files).forEach(file => handleFile(file))
    } else {
      handleFile(files[0] as File)
    }
  }, [multiple, handleFile])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const files = e.dataTransfer.files
    handleFiles(files)
  }, [handleFiles])

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [handleFiles])

  const handleClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
  }

  return (
    <div className="w-full">
      <div
        onClick={handleClick}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`
          relative
          flex flex-col items-center justify-center
          p-8
          border-2 border-dashed rounded-lg
          cursor-pointer
          transition-all duration-200
          min-h-48
          ${isDragging 
            ? 'border-blue-500 bg-blue-50' 
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100'
          }
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleInputChange}
          className="hidden"
        />

        <div className="text-5xl mb-4 text-gray-400">
          📄
        </div>

        <div className="text-center">
          <p className="text-lg font-medium text-gray-700 mb-1">
            {isDragging ? 'Drop your PDF here' : 'Drag & drop your PDF here'}
          </p>
          <p className="text-sm text-gray-500 mb-2">
            or click to browse files
          </p>
          <p className="text-xs text-gray-400">
            Max file size: {formatFileSize(maxSize)}
          </p>
        </div>

        {uploadProgress > 0 && (
          <div className="absolute bottom-4 left-4 right-4">
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-xs text-center text-gray-500 mt-1">
              {uploadProgress < 100 ? `Uploading... ${uploadProgress}%` : 'Upload complete!'}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 text-center text-sm text-gray-500">
        <p>
          Supports: PDF documents • {multiple ? 'Multiple files allowed' : 'Single file mode'}
        </p>
      </div>
    </div>
  )
}
