/**
 * IoT 鎖碼管理服務
 *
 * 功能：
 * - 自動生成 30 天滑動視窗密碼
 * - 密碼過期自動撤銷
 * - 訪客臨時門禁授予
 * - AES-256-GCM 加密儲存
 * - 密碼同步到 Hub
 * - 密碼使用日誌
 */

import { db } from '~/lib/db'
import { generateId } from 'cuid'
import crypto from 'crypto'
import { logger } from '~/lib/logger'
import { iotBroker, BrokerRequest, IoTApiEndpoint } from '~/server/iot-broker'

export enum LockCodeStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
  USED = 'USED',
}

export enum LockCodeSyncStatus {
  PENDING = 'PENDING',
  SYNCED = 'SYNCED',
  FAILED = 'FAILED',
}

export interface LockCodeRequest {
  venueId: string
  courtName: string
  guestName?: string
  guestPhone?: string
  guestEmail?: string
  startDate: Date
  endDate?: Date // 預設 30 天後
  purpose?: string
  createdBy: string
}

export interface LockCodeResponse {
  success: boolean
  lockCodeId: string
  password: string
  expiresAt: Date
  status: LockCodeStatus
  syncStatus: LockCodeSyncStatus
}

/**
 * 鎖碼管理
 */
export class IoTLockCodeManager {
  private static readonly PASSWORD_LENGTH = 6
  private static readonly DEFAULT_VALIDITY_DAYS = 30
  private static readonly ENCRYPTION_ALGORITHM = 'aes-256-gcm'

  /**
   * 生成新的臨時密碼
   */
  static async generateLockCode(
    request: LockCodeRequest
  ): Promise<LockCodeResponse> {
    try {
      // 1. 驗證場館存在
      const venue = await db.query.Venue.findFirst({
        where: { id: request.venueId },
      })

      if (!venue) {
        throw new Error(`Venue not found: ${request.venueId}`)
      }

      // 2. 生成 6 位數字密碼
      const password = this.generatePassword()
      const lockCodeId = generateId()

      // 3. 計算有效期
      const startDate = request.startDate || new Date()
      const endDate = request.endDate || new Date(
        startDate.getTime() + this.DEFAULT_VALIDITY_DAYS * 24 * 60 * 60 * 1000
      )

      // 4. 加密密碼（AES-256-GCM）
      const encryptedCode = this.encryptPassword(password)

      // 5. 建立 LockCodePassword 記錄
      const lockCode = await db.insert('LockCodePassword', {
        id: lockCodeId,
        venueId: request.venueId,
        courtName: request.courtName,
        guestName: request.guestName || null,
        guestPhone: request.guestPhone || null,
        guestEmail: request.guestEmail || null,
        encryptedCode,
        status: LockCodeStatus.ACTIVE,
        syncStatus: LockCodeSyncStatus.PENDING,
        startDate,
        expiresAt: endDate,
        purpose: request.purpose || 'Guest Access',
        createdBy: request.createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      logger.info('Lock code generated', {
        lockCodeId,
        venueId: request.venueId,
        courtName: request.courtName,
        expiresAt: endDate,
      })

      // 6. 同步到 Hub（非同步，不阻塞回應）
      this.syncToHub(request.venueId, request.courtName, lockCodeId, password)
        .catch(err => {
          logger.error('Lock code sync failed', {
            lockCodeId,
            error: err instanceof Error ? err.message : String(err),
          })
        })

      return {
        success: true,
        lockCodeId,
        password,
        expiresAt: endDate,
        status: LockCodeStatus.ACTIVE,
        syncStatus: LockCodeSyncStatus.PENDING,
      }
    } catch (error) {
      logger.error('Lock code generation failed', {
        error: error instanceof Error ? error.message : String(error),
      })

      throw error
    }
  }

  /**
   * 驗證密碼（訪客輸入）
   */
  static async verifyLockCode(
    venueId: string,
    courtName: string,
    password: string
  ): Promise<{ valid: boolean; lockCodeId?: string; message: string }> {
    try {
      // 1. 查詢活躍密碼
      const lockCode = await db.query.LockCodePassword.findFirst({
        where: {
          venueId,
          courtName,
          status: LockCodeStatus.ACTIVE,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      })

      if (!lockCode) {
        return {
          valid: false,
          message: 'No valid lock code found',
        }
      }

      // 2. 解密並比對密碼
      const decryptedPassword = this.decryptPassword(lockCode.encryptedCode)

      if (decryptedPassword !== password) {
        // 記錄失敗嘗試
        await this.recordFailedAttempt(lockCode.id, venueId, courtName)
        return {
          valid: false,
          message: 'Invalid password',
        }
      }

      // 3. 密碼有效
      logger.info('Lock code verified', {
        lockCodeId: lockCode.id,
        venueId,
        courtName,
      })

      // 4. 標記為已使用（可選：一次性或可複用）
      // await this.markAsUsed(lockCode.id)

      return {
        valid: true,
        lockCodeId: lockCode.id,
        message: 'Valid lock code',
      }
    } catch (error) {
      logger.error('Lock code verification failed', {
        error: error instanceof Error ? error.message : String(error),
      })

      return {
        valid: false,
        message: 'Verification error',
      }
    }
  }

  /**
   * 撤銷密碼
   */
  static async revokeLockCode(
    lockCodeId: string,
    reason?: string
  ): Promise<boolean> {
    try {
      const lockCode = await db.query.LockCodePassword.findFirst({
        where: { id: lockCodeId },
      })

      if (!lockCode) {
        logger.warn('Lock code not found for revocation', { lockCodeId })
        return false
      }

      // 更新狀態
      await db.update('LockCodePassword', {
        where: { id: lockCodeId },
        data: {
          status: LockCodeStatus.REVOKED,
          updatedAt: new Date(),
        },
      })

      logger.info('Lock code revoked', {
        lockCodeId,
        reason,
      })

      return true
    } catch (error) {
      logger.error('Lock code revocation failed', {
        lockCodeId,
        error: error instanceof Error ? error.message : String(error),
      })

      return false
    }
  }

  /**
   * 清理過期密碼（Cron Job）
   */
  static async cleanupExpiredLockCodes(): Promise<{ cleaned: number }> {
    try {
      const now = new Date()
      const expiredCodes = await db.query.LockCodePassword.findMany({
        where: {
          status: LockCodeStatus.ACTIVE,
          expiresAt: { lt: now },
        },
      })

      let cleaned = 0

      for (const code of expiredCodes) {
        await db.update('LockCodePassword', {
          where: { id: code.id },
          data: {
            status: LockCodeStatus.EXPIRED,
            updatedAt: now,
          },
        })
        cleaned++
      }

      if (cleaned > 0) {
        logger.info('Cleaned expired lock codes', { cleaned })
      }

      return { cleaned }
    } catch (error) {
      logger.error('Lock code cleanup failed', {
        error: error instanceof Error ? error.message : String(error),
      })

      return { cleaned: 0 }
    }
  }

  /**
   * 查詢密碼詳情
   */
  static async getLockCodeDetails(lockCodeId: string): Promise<
    {
      id: string
      venueId: string
      courtName: string
      guestName?: string
      status: LockCodeStatus
      expiresAt: Date
      createdAt: Date
    } | null
  > {
    const lockCode = await db.query.LockCodePassword.findFirst({
      where: { id: lockCodeId },
    })

    if (!lockCode) return null

    return {
      id: lockCode.id,
      venueId: lockCode.venueId,
      courtName: lockCode.courtName,
      guestName: lockCode.guestName || undefined,
      status: lockCode.status as LockCodeStatus,
      expiresAt: lockCode.expiresAt,
      createdAt: lockCode.createdAt,
    }
  }

  /**
   * 查詢場館所有活躍密碼
   */
  static async getActiveCodesForVenue(venueId: string): Promise<
    Array<{
      id: string
      courtName: string
      guestName?: string
      expiresAt: Date
      createdAt: Date
    }>
  > {
    const codes = await db.query.LockCodePassword.findMany({
      where: {
        venueId,
        status: LockCodeStatus.ACTIVE,
        expiresAt: { gt: new Date() },
      },
      orderBy: { expiresAt: 'asc' },
    })

    return codes.map(code => ({
      id: code.id,
      courtName: code.courtName,
      guestName: code.guestName || undefined,
      expiresAt: code.expiresAt,
      createdAt: code.createdAt,
    }))
  }

  /**
   * 生成隨機 6 位密碼
   */
  private static generatePassword(): string {
    const digits = '0123456789'
    let password = ''
    for (let i = 0; i < this.PASSWORD_LENGTH; i++) {
      password += digits.charAt(Math.floor(Math.random() * digits.length))
    }
    return password
  }

  /**
   * AES-256-GCM 加密
   */
  private static encryptPassword(plaintext: string): string {
    const key = this.getEncryptionKey()
    const iv = crypto.randomBytes(16)

    const cipher = crypto.createCipheriv(this.ENCRYPTION_ALGORITHM, key, iv)
    let encrypted = cipher.update(plaintext, 'utf8', 'hex')
    encrypted += cipher.final('hex')

    const authTag = cipher.getAuthTag()

    // 格式：iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`
  }

  /**
   * AES-256-GCM 解密
   */
  private static decryptPassword(ciphertext: string): string {
    const key = this.getEncryptionKey()
    const parts = ciphertext.split(':')

    if (parts.length !== 3) {
      throw new Error('Invalid ciphertext format')
    }

    const iv = Buffer.from(parts[0], 'hex')
    const authTag = Buffer.from(parts[1], 'hex')
    const encrypted = parts[2]

    const decipher = crypto.createDecipheriv(this.ENCRYPTION_ALGORITHM, key, iv)
    decipher.setAuthTag(authTag)

    let decrypted = decipher.update(encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')

    return decrypted
  }

  /**
   * 取得加密金鑰
   * 實作：從環境變數或密鑰管理系統讀取
   */
  private static getEncryptionKey(): Buffer {
    const keyString = process.env.LOCKCODE_ENCRYPTION_KEY
    if (!keyString) {
      // 開發環境預設金鑰（危險！）
      logger.warn('Using default encryption key - for development only!')
      return Buffer.from('0'.repeat(64), 'hex')
    }

    // 確保金鑰為 32 字節（256 位）
    const hash = crypto.createHash('sha256')
    hash.update(keyString)
    return hash.digest()
  }

  /**
   * 同步密碼到 Hub（非同步）
   */
  private static async syncToHub(
    venueId: string,
    courtName: string,
    lockCodeId: string,
    password: string
  ): Promise<void> {
    try {
      // 1. 準備 Broker 請求
      const brokerRequest: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.LOCKCODE,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          SequenceNumber: BigInt(Date.now()),
          LockCodeId: lockCodeId,
          Password: password,
          ValidityDays: this.DEFAULT_VALIDITY_DAYS,
        },
        timeout: 5000,
        maxRetries: 2,
      }

      // 2. 執行 Broker 呼叫
      const response = await iotBroker.execute(brokerRequest)

      // 3. 更新同步狀態
      await db.update('LockCodePassword', {
        where: { id: lockCodeId },
        data: {
          syncStatus: response.success
            ? LockCodeSyncStatus.SYNCED
            : LockCodeSyncStatus.FAILED,
          updatedAt: new Date(),
        },
      })

      if (response.success) {
        logger.info('Lock code synced to Hub', {
          lockCodeId,
          courtName,
        })
      } else {
        logger.warn('Lock code sync partial failure', {
          lockCodeId,
          errorCode: response.errorCode,
        })
      }
    } catch (error) {
      logger.error('Lock code sync error', {
        lockCodeId,
        error: error instanceof Error ? error.message : String(error),
      })

      // 標記為失敗但不拋出（允許密碼生成但同步失敗）
      await db.update('LockCodePassword', {
        where: { id: lockCodeId },
        data: {
          syncStatus: LockCodeSyncStatus.FAILED,
          updatedAt: new Date(),
        },
      })
    }
  }

  /**
   * 記錄失敗嘗試
   */
  private static async recordFailedAttempt(
    lockCodeId: string,
    venueId: string,
    courtName: string
  ): Promise<void> {
    try {
      // 可選：記錄到 DoorAccessEvent 表
      await db.insert('DoorAccessEvent', {
        id: generateId(),
        venueId,
        courtName,
        lockCodeId,
        accessResult: 'FAILED',
        attemptedPassword: null, // 不存儲嘗試的密碼
        attemptedAt: new Date(),
        createdAt: new Date(),
      })
    } catch (error) {
      logger.debug('Failed to record access attempt', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  /**
   * 標記密碼為已使用
   */
  private static async markAsUsed(lockCodeId: string): Promise<void> {
    await db.update('LockCodePassword', {
      where: { id: lockCodeId },
      data: {
        status: LockCodeStatus.USED,
        updatedAt: new Date(),
      },
    })
  }
}

export { IoTLockCodeManager }
