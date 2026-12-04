import 'server-only'
import crypto from 'node:crypto'

/**
 * 供應商 API Key／Secret／Token 的加密儲存（AES-256-GCM）。
 * 金鑰：SUPPLIER_ENCRYPTION_KEY，64 位 hex（32 bytes）。
 * 產生：node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */

const PREFIX = 'enc:v1:'

export class SupplierSecretError extends Error {}

function key(): Buffer {
  const hex = (process.env.SUPPLIER_ENCRYPTION_KEY ?? '').trim()
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new SupplierSecretError('伺服器尚未設定 SUPPLIER_ENCRYPTION_KEY（64 位 hex），無法儲存或使用供應商金鑰')
  }
  return Buffer.from(hex, 'hex')
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

export function getSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) throw new SupplierSecretError('金鑰資料格式不正確')
  const buf = Buffer.from(stored.slice(PREFIX.length), 'base64')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12))
  decipher.setAuthTag(buf.subarray(12, 28))
  try {
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    throw new SupplierSecretError('無法解密供應商金鑰（加密金鑰可能已更換）')
  }
}

/** 給前端看的遮罩：只露最後 4 碼 */
export function maskSecret(plain: string): string {
  if (plain.length <= 4) return '••••'
  return `••••${plain.slice(-4)}`
}
