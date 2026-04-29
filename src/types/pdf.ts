export interface PDFDocument {
  id: string
  name: string
  size: number
  pages: number
  currentPage: number
  scale: number
  rotation: number
  loaded: boolean
  encrypted: boolean
  signed: boolean
}

export interface PDFPage {
  pageNumber: number
  width: number
  height: number
  viewport: {
    width: number
    height: number
    scale: number
    rotation: number
  }
  rendered: boolean
}

export interface RenderConfig {
  scale: number
  rotation: number
  devicePixelRatio: number
  background: string
  canvasId?: string
}

export interface PageLoadProgress {
  pageNumber: number
  loaded: boolean
  progress: number
}

export interface DocumentLoadProgress {
  totalPages: number
  loadedPages: number
  progress: number
  status: 'loading' | 'loaded' | 'error'
}
