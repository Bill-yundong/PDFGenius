import { v4 as uuidv4 } from 'uuid'
import type {
  CryptoKeyPair,
  KeyInfo,
  Signature,
  EncryptedData,
  CryptoConfig,
  VerificationResult
} from '@/types/index'

const DEFAULT_CONFIG: CryptoConfig = {
  signatureAlgorithm: 'RSASSA-PKCS1-v1_5',
  signatureHash: 'SHA-256',
  encryptionAlgorithm: 'AES-GCM',
  keyLength: 256,
  ivLength: 12
}

class CryptoService {
  private config: CryptoConfig
  private keyStore: Map<string, CryptoKeyPair> = new Map()

  constructor(config: Partial<CryptoConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 
           typeof window.crypto !== 'undefined' && 
           typeof window.crypto.subtle !== 'undefined'
  }

  async generateKeyPair(extractable = true): Promise<CryptoKeyPair> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const algorithm: RsaHashedKeyGenParams = {
      name: this.config.signatureAlgorithm,
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: this.config.signatureHash
    }

    const keyUsages: KeyUsage[] = ['sign', 'verify']

    const keyPair = await crypto.subtle.generateKey(
      algorithm,
      extractable,
      keyUsages
    )

    const keyId = uuidv4()
    this.keyStore.set(keyId, keyPair as CryptoKeyPair)

    return keyPair as CryptoKeyPair
  }

  async generateAESKey(extractable = true): Promise<CryptoKey> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const algorithm: AesKeyGenParams = {
      name: this.config.encryptionAlgorithm,
      length: this.config.keyLength
    }

    const keyUsages: KeyUsage[] = ['encrypt', 'decrypt']

    return crypto.subtle.generateKey(algorithm, extractable, keyUsages)
  }

  async exportPublicKey(publicKey: CryptoKey): Promise<JsonWebKey> {
    return crypto.subtle.exportKey('jwk', publicKey) as Promise<JsonWebKey>
  }

  async exportPrivateKey(privateKey: CryptoKey): Promise<JsonWebKey> {
    return crypto.subtle.exportKey('jwk', privateKey) as Promise<JsonWebKey>
  }

  async importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
    const algorithm: RsaHashedImportParams = {
      name: this.config.signatureAlgorithm,
      hash: this.config.signatureHash
    }

    return crypto.subtle.importKey(
      'jwk',
      jwk,
      algorithm,
      true,
      ['verify']
    )
  }

  async importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
    const algorithm: RsaHashedImportParams = {
      name: this.config.signatureAlgorithm,
      hash: this.config.signatureHash
    }

    return crypto.subtle.importKey(
      'jwk',
      jwk,
      algorithm,
      true,
      ['sign']
    )
  }

  async importAESKey(keyData: ArrayBuffer): Promise<CryptoKey> {
    const algorithm: AesKeyGenParams = {
      name: this.config.encryptionAlgorithm,
      length: this.config.keyLength
    }

    return crypto.subtle.importKey(
      'raw',
      keyData,
      algorithm,
      true,
      ['encrypt', 'decrypt']
    )
  }

  async signData(data: ArrayBuffer, privateKey: CryptoKey): Promise<ArrayBuffer> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const algorithm: RsaPssParams | string = this.config.signatureAlgorithm === 'RSA-PSS'
      ? { name: 'RSA-PSS', saltLength: 32 }
      : this.config.signatureAlgorithm

    return crypto.subtle.sign(algorithm, privateKey, data)
  }

  async verifySignature(
    data: ArrayBuffer,
    signature: ArrayBuffer,
    publicKey: CryptoKey
  ): Promise<boolean> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const algorithm: RsaPssParams | string = this.config.signatureAlgorithm === 'RSA-PSS'
      ? { name: 'RSA-PSS', saltLength: 32 }
      : this.config.signatureAlgorithm

    return crypto.subtle.verify(algorithm, publicKey, signature, data)
  }

  async encrypt(data: ArrayBuffer, key: CryptoKey): Promise<EncryptedData> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const iv = crypto.getRandomValues(new Uint8Array(this.config.ivLength))

    const algorithm: AesGcmParams = {
      name: this.config.encryptionAlgorithm,
      iv
    }

    const encryptedData = await crypto.subtle.encrypt(algorithm, key, data)

    return {
      id: uuidv4(),
      data: encryptedData,
      iv,
      algorithm: this.config.encryptionAlgorithm,
      keyId: '',
      createdAt: Date.now()
    }
  }

  async decrypt(
    encryptedData: EncryptedData,
    key: CryptoKey
  ): Promise<ArrayBuffer> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const algorithm: AesGcmParams = {
      name: encryptedData.algorithm as AesKeyAlgorithm['name'],
      iv: encryptedData.iv as BufferSource
    }

    return crypto.subtle.decrypt(algorithm, key, encryptedData.data)
  }

  async computeHash(data: ArrayBuffer, algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'): Promise<string> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const hashBuffer = await crypto.subtle.digest(algorithm, data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  }

  async signDocument(
    documentData: ArrayBuffer,
    privateKey: CryptoKey,
    signerName: string,
    signerId: string
  ): Promise<Signature> {
    const documentHash = await this.computeHash(documentData)
    const signature = await this.signData(documentData, privateKey)

    return {
      id: uuidv4(),
      documentId: '',
      signerId,
      signerName,
      signature,
      timestamp: Date.now(),
      algorithm: this.config.signatureAlgorithm,
      hash: documentHash,
      valid: true
    }
  }

  async verifyDocumentSignature(
    documentData: ArrayBuffer,
    signature: Signature,
    publicKey: CryptoKey
  ): Promise<VerificationResult> {
    try {
      const documentHash = await this.computeHash(documentData)
      
      if (documentHash !== signature.hash) {
        return {
          valid: false,
          signatureId: signature.id,
          documentHash,
          signerName: signature.signerName,
          timestamp: signature.timestamp,
          error: 'Document hash mismatch - document may have been modified'
        }
      }

      const isValid = await this.verifySignature(
        documentData,
        signature.signature,
        publicKey
      )

      if (!isValid) {
        return {
          valid: false,
          signatureId: signature.id,
          documentHash,
          signerName: signature.signerName,
          timestamp: signature.timestamp,
          error: 'Signature verification failed'
        }
      }

      return {
        valid: true,
        signatureId: signature.id,
        documentHash,
        signerName: signature.signerName,
        timestamp: signature.timestamp
      }
    } catch (error) {
      return {
        valid: false,
        signatureId: signature.id,
        documentHash: '',
        signerName: signature.signerName,
        timestamp: signature.timestamp,
        error: error instanceof Error ? error.message : 'Unknown error during verification'
      }
    }
  }

  async getKeyInfo(key: CryptoKey, keyId: string): Promise<KeyInfo> {
    return {
      id: keyId,
      algorithm: key.algorithm.name,
      extractable: key.extractable,
      usages: key.usages,
      createdAt: Date.now()
    }
  }

  async deriveKeyFromPassword(
    password: string,
    salt?: Uint8Array,
    iterations = 100000
  ): Promise<{ key: CryptoKey; salt: Uint8Array }> {
    if (!this.isSupported()) {
      throw new Error('Web Crypto API is not supported')
    }

    const encoder = new TextEncoder()
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits', 'deriveKey']
    )

    const keySalt = salt || crypto.getRandomValues(new Uint8Array(16))

    const algorithm: Pbkdf2Params = {
      name: 'PBKDF2',
      salt: keySalt as BufferSource,
      iterations,
      hash: 'SHA-256'
    }

    const derivedKey = await crypto.subtle.deriveKey(
      algorithm,
      passwordKey,
      { name: this.config.encryptionAlgorithm, length: this.config.keyLength },
      true,
      ['encrypt', 'decrypt']
    )

    return { key: derivedKey, salt: keySalt }
  }

  async wrapKey(
    keyToWrap: CryptoKey,
    wrappingKey: CryptoKey,
    algorithm: 'AES-KW' | 'RSA-OAEP' = 'AES-KW'
  ): Promise<ArrayBuffer> {
    return crypto.subtle.wrapKey(
      'raw',
      keyToWrap,
      wrappingKey,
      algorithm
    )
  }

  async unwrapKey(
    wrappedKey: ArrayBuffer,
    unwrappingKey: CryptoKey,
    algorithm: 'AES-KW' | 'RSA-OAEP' = 'AES-KW',
    keyAlgorithm: AesKeyGenParams | RsaHashedKeyGenParams,
    extractable = true,
    keyUsages: KeyUsage[] = ['encrypt', 'decrypt']
  ): Promise<CryptoKey> {
    return crypto.subtle.unwrapKey(
      'raw',
      wrappedKey,
      unwrappingKey,
      algorithm,
      keyAlgorithm,
      extractable,
      keyUsages
    )
  }

  generateRandomBytes(length: number): Uint8Array {
    return crypto.getRandomValues(new Uint8Array(length))
  }

  stringToArrayBuffer(str: string): ArrayBuffer {
    return new TextEncoder().encode(str).buffer
  }

  arrayBufferToString(buffer: ArrayBuffer): string {
    return new TextDecoder().decode(buffer)
  }

  arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i] as number)
    }
    return btoa(binary)
  }

  base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }
    return bytes.buffer
  }
}

export const cryptoService = new CryptoService()
