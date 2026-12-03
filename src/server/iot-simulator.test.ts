/**
 * IoT Simulator 完整測試套件
 *
 * 覆蓋：
 * - 所有 5 個 API endpoint
 * - 重複請求去重
 * - 狀態管理
 * - 設備控制
 * - 測試場景（超時、失敗等）
 * - 並發請求
 * - 性能基準
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { IoTSimulator, SimulatorTestScenario } from '~/server/iot-simulator'

describe('IoTSimulator', () => {
  beforeEach(() => {
    IoTSimulator.reset()
  })

  afterEach(() => {
    IoTSimulator.reset()
  })

  // ========== Heartbeat Tests ==========
  describe('Heartbeat API', () => {
    it('should handle heartbeat request', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(123456789),
      }

      const response = await IoTSimulator.handleHeartbeat(payload)

      expect(response).toBeDefined()
      expect(response.Status).toBe('Success')
      expect(response.CourtName).toBe('新店 001')
      expect(response.SequenceNumber).toBe(BigInt(123456789))
    })

    it('should return cached response for duplicate SequenceNumber', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(999),
      }

      const response1 = await IoTSimulator.handleHeartbeat(payload)
      const response2 = await IoTSimulator.handleHeartbeat(payload)

      expect(response1).toEqual(response2)
    })

    it('should include current timestamp', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(111),
      }

      const before = Date.now()
      const response = await IoTSimulator.handleHeartbeat(payload)
      const after = Date.now()

      expect(response.CurrentTime).toBeGreaterThanOrEqual(BigInt(before))
      expect(response.CurrentTime).toBeLessThanOrEqual(BigInt(after))
    })
  })

  // ========== Bookinfo Tests ==========
  describe('Bookinfo API', () => {
    it('should return reservation data', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(222),
      }

      const response = await IoTSimulator.handleBookinfo(payload)

      expect(response.Status).toBe('Success')
      expect(response.DataArrayCnt).toBeGreaterThan(0)
      expect(Array.isArray(response.DataArray)).toBe(true)
      expect(response.DataArray[0]).toHaveProperty('CourtName')
      expect(response.DataArray[0]).toHaveProperty('ReservationDate')
    })

    it('should include reservation duration', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(333),
      }

      const response = await IoTSimulator.handleBookinfo(payload)

      expect(response.DataArray[0]).toHaveProperty('ReservationDuration')
      expect(response.DataArray[0].ReservationDuration).toBeGreaterThan(0)
    })
  })

  // ========== Doask Tests ==========
  describe('Doask API', () => {
    it('should control device channels', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_001',
        SequenceNumber: BigInt(444),
        Data: [
          { EquipmentName: 'CH_0', Value: 1 },
          { EquipmentName: 'CH_1', Value: 0 },
        ],
      }

      const response = await IoTSimulator.handleDoask(payload)

      expect(response.Status).toBe('Success')
      expect(response.ErrorCode).toBe(0)
      expect(response.DataArray).toBeDefined()
      expect(response.DataArray.length).toBeGreaterThanOrEqual(16)
    })

    it('should update device state correctly', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_002',
        SequenceNumber: BigInt(555),
        Data: [{ EquipmentName: 'CH_0', Value: 1 }],
      }

      await IoTSimulator.handleDoask(payload)

      const state = IoTSimulator.getDeviceState('LT_002')
      expect(state['CH_0']).toBeDefined()
      expect(state['CH_0'].status).toBe('ON')
      expect(state['CH_0'].value).toBe(1)
    })

    it('should return all 16 channels in response', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_003',
        SequenceNumber: BigInt(666),
        Data: [{ EquipmentName: 'CH_0', Value: 1 }],
      }

      const response = await IoTSimulator.handleDoask(payload)

      expect(response.DataArray.length).toBe(16)
      const channelNames = response.DataArray.map(d => d.EquipmentName)
      for (let i = 0; i < 16; i++) {
        expect(channelNames).toContain(`CH_${i}`)
      }
    })

    it('should handle OFF state correctly', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_004',
        SequenceNumber: BigInt(777),
        Data: [{ EquipmentName: 'CH_0', Value: 0 }],
      }

      const response = await IoTSimulator.handleDoask(payload)

      const ch0 = response.DataArray.find(d => d.EquipmentName === 'CH_0')
      expect(ch0.Status).toBe('OFF')
      expect(ch0.Value).toBe(0)
    })
  })

  // ========== Dostatus Tests ==========
  describe('Dostatus API', () => {
    it('should return device status', async () => {
      // 先控制設備
      await IoTSimulator.handleDoask({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_005',
        SequenceNumber: BigInt(888),
        Data: [{ EquipmentName: 'CH_0', Value: 1 }],
      })

      // 查詢狀態
      const statusPayload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_005',
        SequenceNumber: BigInt(999),
      }

      const response = await IoTSimulator.handleDostatus(statusPayload)

      expect(response.Status).toBe('Success')
      expect(response.DataArray).toBeDefined()
      const ch0 = response.DataArray.find(d => d.EquipmentName === 'CH_0')
      expect(ch0.Status).toBe('ON')
    })

    it('should return default OFF for unset channels', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_006',
        SequenceNumber: BigInt(1001),
      }

      const response = await IoTSimulator.handleDostatus(payload)

      expect(response.DataArray.length).toBe(16)
      const ch0 = response.DataArray.find(d => d.EquipmentName === 'CH_0')
      expect(ch0.Status).toBe('OFF')
    })
  })

  // ========== Lockcode Tests ==========
  describe('Lockcode API', () => {
    it('should handle lockcode request', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(1111),
        LockCodeId: 'LC_001',
        Password: '123456',
      }

      const response = await IoTSimulator.handleLockcode(payload)

      expect(response.Status).toBe('Success')
      expect(response.ErrorCode).toBe(0)
      expect(response.AcceptedCount).toBe(1)
      expect(response.RejectedCount).toBe(0)
    })
  })

  // ========== State Management Tests ==========
  describe('State Management', () => {
    it('should track device state across multiple calls', async () => {
      // 第一次設定
      await IoTSimulator.handleDoask({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_STATE',
        SequenceNumber: BigInt(2001),
        Data: [{ EquipmentName: 'CH_0', Value: 1 }],
      })

      let state = IoTSimulator.getDeviceState('LT_STATE')
      expect(state['CH_0'].status).toBe('ON')

      // 第二次更改
      await IoTSimulator.handleDoask({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_STATE',
        SequenceNumber: BigInt(2002),
        Data: [{ EquipmentName: 'CH_0', Value: 0 }],
      })

      state = IoTSimulator.getDeviceState('LT_STATE')
      expect(state['CH_0'].status).toBe('OFF')
    })

    it('should allow manual state setting', () => {
      IoTSimulator.setDeviceState('LT_MANUAL', 'CH_0', 'ON', 1)

      const state = IoTSimulator.getDeviceState('LT_MANUAL')
      expect(state['CH_0'].status).toBe('ON')
    })

    it('should allow state clearing', () => {
      IoTSimulator.setDeviceState('LT_CLEAR', 'CH_0', 'ON', 1)
      IoTSimulator.clearDeviceState('LT_CLEAR')

      const state = IoTSimulator.getDeviceState('LT_CLEAR')
      expect(state).toEqual({})
    })
  })

  // ========== Configuration Tests ==========
  describe('Configuration', () => {
    it('should apply delay configuration', async () => {
      IoTSimulator.setConfig({ delaySec: 100 })

      const start = Date.now()
      await IoTSimulator.handleHeartbeat({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(3001),
      })
      const duration = Date.now() - start

      expect(duration).toBeGreaterThanOrEqual(100)
    })

    it('should support test scenario configuration', async () => {
      IoTSimulator.setConfig({
        scenario: SimulatorTestScenario.TIMEOUT,
      })

      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_TIMEOUT',
        SequenceNumber: BigInt(3002),
        Data: [],
      }

      await expect(IoTSimulator.handleDoask(payload)).rejects.toThrow(
        'Simulator timeout'
      )
    })

    it('should support invalid format scenario', async () => {
      IoTSimulator.setConfig({
        scenario: SimulatorTestScenario.INVALID_FORMAT,
      })

      const response = await IoTSimulator.handleDoask({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: 'LT_INVALID',
        SequenceNumber: BigInt(3003),
        Data: [],
      })

      expect(response.ErrorCode).toBe(400)
      expect(response.Status).toBe('InvalidFormat')
    })
  })

  // ========== Concurrency Tests ==========
  describe('Concurrency', () => {
    it('should handle parallel requests', async () => {
      const requests = Array.from({ length: 10 }, (_, i) => ({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: `Court_${i}`,
        SequenceNumber: BigInt(4000 + i),
      }))

      const responses = await Promise.all(
        requests.map(r => IoTSimulator.handleHeartbeat(r))
      )

      expect(responses).toHaveLength(10)
      responses.forEach((r, i) => {
        expect(r.CourtName).toBe(`Court_${i}`)
      })
    })

    it('should handle concurrent device state updates', async () => {
      const updates = Array.from({ length: 5 }, (_, i) => ({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        EquipmentCode: `LT_${i}`,
        SequenceNumber: BigInt(4100 + i),
        Data: [{ EquipmentName: 'CH_0', Value: i % 2 }],
      }))

      await Promise.all(updates.map(u => IoTSimulator.handleDoask(u)))

      for (let i = 0; i < 5; i++) {
        const state = IoTSimulator.getDeviceState(`LT_${i}`)
        const expectedStatus = i % 2 === 1 ? 'ON' : 'OFF'
        expect(state['CH_0'].status).toBe(expectedStatus)
      }
    })
  })

  // ========== Deduplication Tests ==========
  describe('Deduplication', () => {
    it('should deduplicate repeated requests', async () => {
      const payload = {
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(5001),
      }

      const r1 = await IoTSimulator.handleHeartbeat(payload)
      const r2 = await IoTSimulator.handleHeartbeat(payload)

      expect(r1).toEqual(r2)
      expect(r1.SequenceNumber).toBe(BigInt(5001))
    })

    it('should not deduplicate different SequenceNumbers', async () => {
      const r1 = await IoTSimulator.handleHeartbeat({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(5002),
      })

      const r2 = await IoTSimulator.handleHeartbeat({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:01',
        CourtName: '新店 001',
        SequenceNumber: BigInt(5003),
      })

      expect(r1.SequenceNumber).toBe(BigInt(5002))
      expect(r2.SequenceNumber).toBe(BigInt(5003))
      expect(r1).not.toEqual(r2)
    })
  })

  // ========== Reset Tests ==========
  describe('Reset', () => {
    it('should clear all state on reset', () => {
      IoTSimulator.setDeviceState('LT_X', 'CH_0', 'ON', 1)

      IoTSimulator.reset()

      const state = IoTSimulator.getDeviceState()
      expect(Object.keys(state)).toHaveLength(0)
    })

    it('should clear configuration on reset', () => {
      IoTSimulator.setConfig({ delaySec: 500 })
      IoTSimulator.reset()

      const start = Date.now()
      await IoTSimulator.handleHeartbeat({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(6001),
      })
      const duration = Date.now() - start

      // 應該沒有延遲（或很小的延遲）
      expect(duration).toBeLessThan(50)
    })
  })

  // ========== Performance Tests ==========
  describe('Performance', () => {
    it('should handle heartbeat in < 10ms', async () => {
      const start = Date.now()
      await IoTSimulator.handleHeartbeat({
        CreateDate: '2026-12-03',
        CreateTime: '10:30:00',
        CourtName: '新店 001',
        SequenceNumber: BigInt(7001),
      })
      const duration = Date.now() - start

      expect(duration).toBeLessThan(10)
    })

    it('should handle 100 concurrent heartbeats in < 100ms', async () => {
      const start = Date.now()

      await Promise.all(
        Array.from({ length: 100 }, (_, i) =>
          IoTSimulator.handleHeartbeat({
            CreateDate: '2026-12-03',
            CreateTime: '10:30:00',
            CourtName: '新店 001',
            SequenceNumber: BigInt(7100 + i),
          })
        )
      )

      const duration = Date.now() - start

      expect(duration).toBeLessThan(100)
    })
  })
})
