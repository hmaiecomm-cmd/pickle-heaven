import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'

const host = process.env.TURSO_DATABASE_URL?.split('//')[1]?.split('.')[0] ?? ''

describe('後台與資料庫同步：場地逾時、活動名額（開發資料庫）', { skip: host.includes('-dev-') ? false : `只在開發資料庫執行（目前：${host || '未設定'}）` }, () => {
  let prisma: typeof import('@/lib/db').prisma
  const tag = `ZZADM${Date.now().toString(36).toUpperCase()}`
  const ids = { users: [] as string[], bookings: [] as string[], sessions: [] as string[] }
  let venueId = ''
  let courtId = ''
  let organizationId = ''

  before(async () => {
    ;({ prisma } = await import('@/lib/db'))
    const court = await prisma.court.findFirstOrThrow({ select: { id: true, venueId: true, venue: { select: { organizationId: true } } } })
    courtId = court.id
    venueId = court.venueId
    organizationId = court.venue.organizationId
  })

  after(async () => {
    if (!prisma) return
    await prisma.reservation.deleteMany({ where: { bookingId: { in: ids.bookings } } })
    await prisma.booking.deleteMany({ where: { id: { in: ids.bookings } } })
    await prisma.sessionRegistration.deleteMany({ where: { sessionId: { in: ids.sessions } } })
    await prisma.session.deleteMany({ where: { id: { in: ids.sessions } } })
    await prisma.user.deleteMany({ where: { id: { in: ids.users } } })
  })

  const user = async (n: string) => {
    const u = await prisma.user.create({ data: { displayName: `${tag}-${n}` } })
    ids.users.push(u.id)
    return u
  }

  const pendingBooking = async (n: string, expiresAt: Date, minuteOffset: number) => {
    const u = await user(n)
    const startsAt = new Date(Date.UTC(2031, 0, 5, 2, 0) + minuteOffset * 60_000 + (Date.now() % 50) * 3_600_000)
    const b = await prisma.booking.create({
      data: {
        code: `${tag}-${n.toUpperCase()}`, userId: u.id, venueId, playDate: '2031-01-05', subtotal: 500, total: 500, contactName: '測試', contactPhone: '0900000000', status: 'PENDING', expiresAt,
        items: { create: { courtId, courtName: '測試場', startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000), price: 500, rateName: '測試' } },
      },
    })
    ids.bookings.push(b.id)
    await prisma.reservation.create({ data: { courtId, startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000), status: 'BOOKED', bookingId: b.id, note: tag } })
    return b
  }

  test('4. 後台打開場地訂單列表時，逾時未付款的訂單立即轉為已逾時並釋放時段；未逾時的不受影響', async () => {
    const { listOrders } = await import('@/server/admin-orders')
    const stale = await pendingBooking('stale', new Date(Date.now() - 60_000), 0)
    const fresh = await pendingBooking('fresh', new Date(Date.now() + 30 * 60_000), 120)
    assert.equal(await prisma.reservation.count({ where: { bookingId: stale.id } }), 1)

    const result = await listOrders({ q: tag })

    const s = await prisma.booking.findUniqueOrThrow({ where: { id: stale.id } })
    const f = await prisma.booking.findUniqueOrThrow({ where: { id: fresh.id } })
    assert.equal(s.status, 'EXPIRED', '逾時訂單轉為 EXPIRED')
    assert.equal(await prisma.reservation.count({ where: { bookingId: stale.id } }), 0, '逾時訂單的時段已釋放')
    assert.equal(f.status, 'PENDING', '未逾時訂單仍為待付款')
    assert.equal(await prisma.reservation.count({ where: { bookingId: fresh.id } }), 1, '未逾時訂單仍占用時段')
    const row = result.rows.find((r) => r.id === stale.id)
    assert.ok(row, '列表查得到這筆訂單')
    assert.equal(row!.orderStatus, 'EXPIRED', '後台列表顯示的狀態就是資料庫的新狀態')
  })

  const session = async (n: string, capacity: number, waitlistEnabled: boolean) => {
    const startAt = new Date(Date.now() + 3 * 86_400_000)
    const s = await prisma.session.create({
      data: {
        organizationId, venueId, title: `${tag}-${n}`, startAt, endAt: new Date(startAt.getTime() + 2 * 3_600_000),
        bookingOpenAt: new Date(Date.now() - 3_600_000), bookingCloseAt: startAt, cancelDeadline: startAt, finalizeAt: startAt,
        capacity, reservedCapacity: 0, status: 'OPEN', waitlistEnabled, autoPromote: false,
      },
    })
    ids.sessions.push(s.id)
    return s
  }

  test('5a. 主辦人手動加人：已確認的報名以人數計算（一筆 2 人即額滿），不再超賣', async () => {
    const { joinSession } = await import('@/server/session-service')
    const s = await session('pair', 2, false)
    const a = await user('pair-a')
    await prisma.sessionRegistration.create({ data: { sessionId: s.id, userId: a.id, status: 'CONFIRMED', seats: 2 } })
    const b = await user('pair-b')
    const r = await joinSession(s.id, b.id, true)
    assert.deepEqual(r, { ok: false, reason: 'FULL_NO_WAITLIST' })
    const confirmed = await prisma.sessionRegistration.aggregate({ where: { sessionId: s.id, status: 'CONFIRMED' }, _sum: { seats: true } })
    assert.equal(confirmed._sum.seats, 2, '已確認人數沒有超過名額')
  })

  test('5b. 主辦人手動加人：暫留中、待付款的名額也計入；額滿時排入候補', async () => {
    const { joinSession } = await import('@/server/session-service')
    const s = await session('hold', 2, true)
    const a = await user('hold-a')
    await prisma.sessionRegistration.create({ data: { sessionId: s.id, userId: a.id, status: 'PENDING', seats: 2, holdExpiresAt: new Date(Date.now() + 10 * 60_000) } })
    const b = await user('hold-b')
    const r = await joinSession(s.id, b.id, true)
    assert.deepEqual(r, { ok: true, status: 'WAITLISTED', position: 1 })
  })

  test('5c. 暫留逾時後名額釋放，主辦人可以加人', async () => {
    const { joinSession } = await import('@/server/session-service')
    const s = await session('expired-hold', 2, false)
    const a = await user('exp-a')
    await prisma.sessionRegistration.create({ data: { sessionId: s.id, userId: a.id, status: 'PENDING', seats: 2, holdExpiresAt: new Date(Date.now() - 60_000) } })
    const b = await user('exp-b')
    assert.deepEqual(await joinSession(s.id, b.id, true), { ok: true, status: 'CONFIRMED' })
  })
})
