import { useState, useCallback, useEffect } from 'react'
import { cryptoService, storageService } from '@services/index'
import type {
  Signature,
  VerificationResult,
  CryptoKeyPair
} from '@/types/index'

interface UseSignatureOptions {
  onSign?: ((signature: Signature) => void) | undefined
  onVerify?: ((result: VerificationResult) => void) | undefined
  onError?: ((error: Error) => void) | undefined
}

interface UseSignatureReturn {
  keyPair: CryptoKeyPair | null
  signatures: Signature[]
  isLoading: boolean
  isSupported: boolean
  error: Error | null

  generateKeyPair: () => Promise<CryptoKeyPair>
  exportPublicKey: () => Promise<JsonWebKey | null>
  exportPrivateKey: () => Promise<JsonWebKey | null>
  importKeys: (publicKeyJwk: JsonWebKey, privateKeyJwk: JsonWebKey) => Promise<void>
  signDocument: (documentData: ArrayBuffer, signerName: string, signerId: string) => Promise<Signature>
  verifySignature: (documentData: ArrayBuffer, signature: Signature, publicKeyJwk: JsonWebKey) => Promise<VerificationResult>
  loadSignatures: (documentId: string) => Promise<Signature[]>
  saveSignature: (signature: Signature) => Promise<void>
  clearKeyPair: () => void
  computeHash: (data: ArrayBuffer, algorithm?: 'SHA-256' | 'SHA-384' | 'SHA-512') => Promise<string>
  encryptData: (data: ArrayBuffer) => Promise<{ encryptedData: ArrayBuffer; key: CryptoKey; iv: Uint8Array }>
  decryptData: (encryptedData: ArrayBuffer, key: CryptoKey, iv: Uint8Array) => Promise<ArrayBuffer>
}

export function useSignature(
  documentId: string | null,
  options: UseSignatureOptions = {}
): UseSignatureReturn {
  const { onSign, onVerify, onError } = options

  const [keyPair, setKeyPair] = useState<CryptoKeyPair | null>(null)
  const [signatures, setSignatures] = useState<Signature[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const isSupported = cryptoService.isSupported()

  const generateKeyPair = useCallback(async (): Promise<CryptoKeyPair> => {
    if (!isSupported) {
      throw new Error('Web Crypto API is not supported in this browser')
    }

    setIsLoading(true)
    setError(null)

    try {
      const pair = await cryptoService.generateKeyPair(true)
      setKeyPair(pair)
      return pair
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [isSupported, onError])

  const exportPublicKey = useCallback(async (): Promise<JsonWebKey | null> => {
    if (!keyPair?.publicKey) return null
    return cryptoService.exportPublicKey(keyPair.publicKey)
  }, [keyPair])

  const exportPrivateKey = useCallback(async (): Promise<JsonWebKey | null> => {
    if (!keyPair?.privateKey) return null
    return cryptoService.exportPrivateKey(keyPair.privateKey)
  }, [keyPair])

  const importKeys = useCallback(async (
    publicKeyJwk: JsonWebKey,
    privateKeyJwk: JsonWebKey
  ): Promise<void> => {
    setIsLoading(true)
    setError(null)

    try {
      const publicKey = await cryptoService.importPublicKey(publicKeyJwk)
      const privateKey = await cryptoService.importPrivateKey(privateKeyJwk)
      setKeyPair({ publicKey, privateKey })
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  const signDocument = useCallback(async (
    documentData: ArrayBuffer,
    signerName: string,
    signerId: string
  ): Promise<Signature> => {
    if (!keyPair?.privateKey) {
      throw new Error('No key pair available. Generate or import a key pair first.')
    }

    setIsLoading(true)
    setError(null)

    try {
      const signature = await cryptoService.signDocument(
        documentData,
        keyPair.privateKey,
        signerName,
        signerId
      )

      if (documentId) {
        signature.documentId = documentId
      }

      setSignatures(prev => [...prev, signature])
      onSign?.(signature)

      return signature
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [keyPair, documentId, onSign, onError])

  const verifySignature = useCallback(async (
    documentData: ArrayBuffer,
    signature: Signature,
    publicKeyJwk: JsonWebKey
  ): Promise<VerificationResult> => {
    setIsLoading(true)
    setError(null)

    try {
      const publicKey = await cryptoService.importPublicKey(publicKeyJwk)
      const result = await cryptoService.verifyDocumentSignature(
        documentData,
        signature,
        publicKey
      )

      onVerify?.(result)
      return result
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onVerify, onError])

  const loadSignatures = useCallback(async (docId: string): Promise<Signature[]> => {
    setIsLoading(true)
    setError(null)

    try {
      const storageSignatures = await storageService.getSignatures(docId)
      
      const loadedSignatures: Signature[] = storageSignatures.map(storage => ({
        id: storage.id,
        documentId: storage.documentId,
        signerId: storage.signerId,
        signerName: storage.signerId,
        signature: storage.signatureData,
        timestamp: storage.timestamp,
        algorithm: storage.algorithm,
        hash: storage.hash,
        valid: storage.verified,
        verifiedAt: storage.verifiedAt ?? 0
      }))

      setSignatures(loadedSignatures)
      return loadedSignatures
    } catch (err) {
      setError(err as Error)
      onError?.(err as Error)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [onError])

  const saveSignature = useCallback(async (signature: Signature): Promise<void> => {
    if (!documentId) return

    await storageService.saveSignature({
      documentId: signature.documentId || documentId,
      signerId: signature.signerId,
      signatureData: signature.signature,
      timestamp: signature.timestamp,
      algorithm: signature.algorithm,
      hash: signature.hash,
      verified: signature.valid,
      verifiedAt: signature.verifiedAt ?? Date.now()
    })
  }, [documentId])

  const clearKeyPair = useCallback((): void => {
    setKeyPair(null)
  }, [])

  const computeHash = useCallback(async (
    data: ArrayBuffer,
    algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'
  ): Promise<string> => {
    return cryptoService.computeHash(data, algorithm)
  }, [])

  const encryptData = useCallback(async (
    data: ArrayBuffer
  ): Promise<{ encryptedData: ArrayBuffer; key: CryptoKey; iv: Uint8Array }> => {
    const key = await cryptoService.generateAESKey(true)
    const encrypted = await cryptoService.encrypt(data, key)
    
    return {
      encryptedData: encrypted.data,
      key,
      iv: encrypted.iv
    }
  }, [])

  const decryptData = useCallback(async (
    encryptedData: ArrayBuffer,
    key: CryptoKey,
    iv: Uint8Array
  ): Promise<ArrayBuffer> => {
    return cryptoService.decrypt({
      id: '',
      data: encryptedData,
      iv,
      algorithm: 'AES-GCM',
      keyId: '',
      createdAt: Date.now()
    }, key)
  }, [])

  useEffect(() => {
    if (documentId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadSignatures(documentId)
    }
  }, [documentId, loadSignatures])

  return {
    keyPair,
    signatures,
    isLoading,
    isSupported,
    error,

    generateKeyPair,
    exportPublicKey,
    exportPrivateKey,
    importKeys,
    signDocument,
    verifySignature,
    loadSignatures,
    saveSignature,
    clearKeyPair,
    computeHash,
    encryptData,
    decryptData
  }
}
