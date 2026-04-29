import React, { useState } from 'react'

interface PageNavigationProps {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  onNextPage: () => void
  onPrevPage: () => void
}

export function PageNavigation({
  currentPage,
  totalPages,
  onPageChange,
  onNextPage,
  onPrevPage
}: PageNavigationProps): React.ReactElement {
  const [isEditing, setIsEditing] = useState(false)
  const [inputValue, setInputValue] = useState(String(currentPage))

  const handleFocus = () => {
    setInputValue(String(currentPage))
    setIsEditing(true)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value)
  }

  const submitInput = () => {
    const page = parseInt(inputValue, 10)
    if (!isNaN(page) && page >= 1 && page <= totalPages) {
      onPageChange(page)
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

  return (
    <div className="flex items-center space-x-2">
      <button
        onClick={onPrevPage}
        disabled={currentPage <= 1}
        className={`p-2 rounded transition-colors ${
          currentPage <= 1
            ? 'text-gray-300 cursor-not-allowed'
            : 'hover:bg-gray-100 text-gray-700'
        }`}
        title="Previous Page"
      >
        ◀
      </button>

      <div className="flex items-center space-x-1">
        {isEditing ? (
          <input
            type="number"
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            onKeyDown={handleKeyDown}
            min={1}
            max={totalPages}
            className="w-12 px-2 py-1 text-center border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            autoFocus
          />
        ) : (
          <span
            onClick={handleFocus}
            className="w-12 px-2 py-1 text-center cursor-pointer hover:bg-gray-100 rounded"
          >
            {currentPage}
          </span>
        )}
        <span className="text-gray-500">/</span>
        <span className="text-gray-700">{totalPages}</span>
      </div>

      <button
        onClick={onNextPage}
        disabled={currentPage >= totalPages}
        className={`p-2 rounded transition-colors ${
          currentPage >= totalPages
            ? 'text-gray-300 cursor-not-allowed'
            : 'hover:bg-gray-100 text-gray-700'
        }`}
        title="Next Page"
      >
        ▶
      </button>
    </div>
  )
}
