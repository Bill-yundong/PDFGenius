export interface CryptoKeyPair {
  publicKey: CryptoKey
  privateKey: CryptoKey
}

export interface KeyInfo {
  id: string
  algorithm: string
  extractable: boolean
  usages: KeyUsage[]
  createdAt: number
  expiresAt?: number
}

export interface Signature {
  id: string
  documentId: string
  signerId: string
  signerName: string
  signature: ArrayBuffer
  timestamp: number
  algorithm: string
  hash: string
  certificate?: string
  valid: boolean
  verifiedAt?: number
}

export interface EncryptedData {
  id: string
  data: ArrayBuffer
  iv: Uint8Array
  algorithm: string
  keyId: string
  createdAt: number
  metadata?: Record<string, unknown>
}

export interface KeyExport {
  type: 'pkcs8' | 'spki' | 'jwk' | 'raw'
  data: JsonWebKey | ArrayBuffer
  algorithm: string
}

export interface CryptoConfig {
  signatureAlgorithm: 'RSASSA-PKCS1-v1_5' | 'RSA-PSS' | 'ECDSA'
  signatureHash: 'SHA-256' | 'SHA-384' | 'SHA-512'
  encryptionAlgorithm: 'AES-GCM' | 'AES-CBC' | 'RSA-OAEP'
  keyLength: number
  ivLength: number
}

export interface VerificationResult {
  valid: boolean
  signatureId: string
  documentHash: string
  signerName: string
  timestamp: number
  error?: string
}
