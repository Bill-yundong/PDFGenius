export type AnnotationType = 
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'text'
  | 'rect'
  | 'circle'
  | 'line'
  | 'freehand'
  | 'stamp'
  | 'signature'

export interface Annotation {
  id: string
  type: AnnotationType
  pageNumber: number
  x: number
  y: number
  width: number
  height: number
  color: string
  opacity: number
  content?: string
  author?: string
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

export interface TextSelectionAnnotation extends Annotation {
  type: 'highlight' | 'underline' | 'strikethrough'
  rects: Array<{ x: number; y: number; width: number; height: number }>
}

export interface StampAnnotation extends Annotation {
  type: 'stamp'
  stampType: 'approved' | 'rejected' | 'draft' | 'confidential'
}

export interface SignatureAnnotation extends Annotation {
  type: 'signature'
  signatureId: string
  signedBy: string
  signedAt: number
  certificateHash?: string
}

export interface AnnotationFilter {
  pageNumber?: number
  type?: AnnotationType
  author?: string
  deleted?: boolean
  startDate?: number
  endDate?: number
}
