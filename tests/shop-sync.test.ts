import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'

const host = process.env.TURSO_DATABASE_URL?.split('//')[1]?.split('.')[0] ?? ''

describe('商城：後台上架 → 資料庫 → 前台 → 下單 → 庫存 → 後台（開發資料庫）', { skip: host.includes('-dev-') ? false : `只在開發資料庫執行（目前：${host || '未設定'}）` }, () => {
  let prisma: typeof import('@/lib/db').prisma
  let admin: typeof import('@/server/product-admin')
  let shop: typeof import('@/server/shop-inventory')
  let orders: typeof import('@/server/product-orders-admin')
  const tag = `ZZSYNC${Date.now().toString(36)}`
  const cart = (n: string) => `${tag}-cart-${n}`
  let userId = ''
  let categoryId = ''
  let productId = ''
  const orderIds: string[] = []

  before(async () => {
    ;({ prisma } = await import('@/lib/db'))
    admin = await import('@/server/product-admin')
    shop = await import('@/server/shop-inventory')
    orders = await import('@/server/product-orders-admin')
    userId = (await prisma.user.findFirstOrThrow({ select: { id: true } })).id
    categoryId = (await admin.createCategory(null, { name: `${tag}球拍` })).id
  })

  after(async () => {
    if (!prisma) return
    await prisma.cartProduct.deleteMany({ where: { cartToken: { startsWith: tag } } })
    await prisma.shipment.deleteMany({ where: { orderId: { in: orderIds } } })
    await prisma.auditLog.deleteMany({ where: { target: { in: orderIds.map((i) => `product-order:${i}`) } } })
    await prisma.productOrder.deleteMany({ where: { id: { in: orderIds } } })
    if (productId) await prisma.product.deleteMany({ where: { id: productId } })
    await prisma.product.deleteMany({ where: { sku: { startsWith: tag } } })
    if (categoryId) await prisma.productCategory.deleteMany({ where: { id: categoryId } })
  })

  const inv = async () => prisma.productInventory.findUniqueOrThrow({ where: { productId } })
  const checkout = async (token: string) => {
    const o = await shop.createProductOrderFromCart(userId, token, { recipientName: '測試', recipientPhone: '0900', recipientAddress: '測試地址', shippingMethod: '宅配' })
    orderIds.push(o.id)
    return o
  }

  test('1. 草稿不出現在前台（列表與詳情網址都看不到）', async () => {
    const p = await admin.createProduct(null, { name: `${tag} 球拍`, sku: `${tag}-1`, categoryId, price: 1000, msrp: 1200, initialStock: 5, description: '同步測試' })
    productId = p.id
    const { data } = await shop.listShopProducts({ q: tag })
    assert.equal(data.length, 0)
    assert.equal(await shop.getShopProduct(productId), null)
  })

  test('2. 發布後前台顯示，名稱、描述、分類、SKU、售價、原價、圖片、庫存與後台一致', async () => {
    await prisma.productImage.create({ data: { productId, url: 'data:image/png;base64,AAAA', isCover: true } })
    await admin.updateProduct(productId, { published: true })
    const db = await prisma.product.findUniqueOrThrow({ where: { id: productId }, include: { category: true, inventory: true } })
    const fe = (await shop.getShopProduct(productId))!
    assert.ok(fe, '詳情可見')
    assert.deepEqual(
      { id: fe.id, name: fe.name, description: fe.description, categoryName: fe.categoryName, sku: fe.sku, price: fe.price, msrp: fe.msrp, available: fe.availableQuantity },
      { id: db.id, name: db.name, description: db.description, categoryName: db.category.name, sku: db.sku, price: db.price, msrp: db.msrp, available: db.inventory!.availableQuantity },
    )
    assert.equal(fe.imageUrl, 'data:image/png;base64,AAAA', '前台讀後台上傳的封面圖')
    assert.equal((await shop.listShopProducts({ q: tag })).data[0]?.id, productId)
  })

  test('3. 後台修改價格後前台立即同步', async () => {
    await admin.updateProduct(productId, { price: 900 })
    assert.equal((await shop.getShopProduct(productId))!.price, 900)
  })

  test('4. 後台下架後前台立即隱藏，購物車與結帳都擋下', async () => {
    await shop.addToShopCart(cart('off'), productId, 1)
    await admin.updateProduct(productId, { published: false })
    assert.equal(await shop.getShopProduct(productId), null)
    assert.equal((await shop.getShopCart(cart('off'))).items[0].problem, '商品已下架')
    await assert.rejects(checkout(cart('off')), /已下架/)
    await assert.rejects(shop.addToShopCart(cart('off2'), productId, 1), /已下架/)
    await admin.updateProduct(productId, { published: true })
  })

  test('5. 購物車合併數量後才檢查庫存；超過庫存不能加入', async () => {
    await shop.addToShopCart(cart('a'), productId, 3)
    await assert.rejects(shop.addToShopCart(cart('a'), productId, 3), /庫存不足/)
    const c = await shop.getShopCart(cart('a'))
    assert.equal(c.items[0].quantity, 3)
    assert.equal(c.items[0].unitPrice, 900, '購物車價格取自資料庫')
    await prisma.cartProduct.deleteMany({ where: { cartToken: cart('a') } })
  })

  test('6. 下單保留庫存、快照正確、清空購物車；重送不會重複建單', async () => {
    await shop.addToShopCart(cart('b'), productId, 2)
    const o = await checkout(cart('b'))
    const i = await inv()
    assert.deepEqual([i.currentQuantity, i.reservedQuantity, i.availableQuantity], [5, 2, 3])
    assert.equal(i.availableQuantity, i.currentQuantity - i.reservedQuantity)
    assert.equal(o.total, 1800)
    assert.deepEqual([o.items[0].productName, o.items[0].productSku, o.items[0].unitPrice], [`${tag} 球拍`, `${tag}-1`, 900])
    await assert.rejects(checkout(cart('b')), /購物車是空的/)
    const tx = await prisma.inventoryTransaction.findFirstOrThrow({ where: { orderReference: o.code, type: 'RESERVATION' } })
    assert.equal(tx.operator, `customer:${userId}`)
    assert.equal((await shop.getShopProduct(productId))!.availableQuantity, 3, '前台可用庫存同步')
  })

  test('7. 前台、後台、資料庫的訂單 ID 一致', async () => {
    const id = orderIds[0]
    const d = await orders.getProductOrderDetail(id)
    assert.equal(d?.id, id)
    const listed = await prisma.productOrder.findMany({ where: { userId }, select: { id: true } })
    assert.ok(listed.some((x) => x.id === id))
  })

  test('8. 付款回呼重送不重複處理、不動庫存', async () => {
    const id = orderIds[0]
    assert.equal((await shop.markProductOrderPaid(id, { actor: 'test' })).claimed, true)
    assert.equal((await shop.markProductOrderPaid(id, { actor: 'test' })).claimed, false)
    const i = await inv()
    assert.deepEqual([i.currentQuantity, i.reservedQuantity], [5, 2])
  })

  test('9. 出貨正式扣庫存（目前 −2、保留 −2），記錄操作人員', async () => {
    const id = orderIds[0]
    await orders.runProductOrderAction(id, { action: 'MARK_SHIPPED', shippingCompany: '黑貓' }, 'admin-test')
    const i = await inv()
    assert.deepEqual([i.currentQuantity, i.reservedQuantity, i.availableQuantity], [3, 0, 3])
    const tx = await prisma.inventoryTransaction.findFirstOrThrow({ where: { orderReference: (await prisma.productOrder.findUniqueOrThrow({ where: { id } })).code, type: 'OUTBOUND' } })
    assert.equal(tx.operator, 'admin-test')
  })

  test('10. 已出貨退款：勾選退貨才回補庫存', async () => {
    const id = orderIds[0]
    await orders.runProductOrderAction(id, { action: 'REQUEST_REFUND', amount: 1800, reason: '退貨' }, 'admin-test')
    const r = await prisma.productRefund.findFirstOrThrow({ where: { orderId: id } })
    await orders.runProductOrderAction(id, { action: 'COMPLETE_REFUND', refundId: r.id, restock: true }, 'admin-test')
    assert.equal((await inv()).currentQuantity, 5)
  })

  test('11. 未出貨取消：釋放保留，不動目前庫存', async () => {
    await shop.addToShopCart(cart('c'), productId, 1)
    const o = await checkout(cart('c'))
    assert.equal((await inv()).reservedQuantity, 1)
    await orders.runProductOrderAction(o.id, { action: 'CANCEL', reason: '客人取消' }, 'admin-test')
    const i = await inv()
    assert.deepEqual([i.currentQuantity, i.reservedQuantity, i.availableQuantity], [5, 0, 5])
    await assert.rejects(orders.runProductOrderAction(o.id, { action: 'CANCEL', reason: '再取消' }, 'admin-test'), /不能取消/)
  })

  test('12. 未付款逾時自動取消並釋放保留', async () => {
    await shop.addToShopCart(cart('d'), productId, 2)
    const o = await checkout(cart('d'))
    await prisma.productOrder.update({ where: { id: o.id }, data: { createdAt: new Date(Date.now() - (shop.PRODUCT_ORDER_HOLD_MINUTES + 5) * 60_000) } })
    assert.ok((await shop.expireStaleProductOrders()) >= 1)
    const after = await prisma.productOrder.findUniqueOrThrow({ where: { id: o.id } })
    assert.equal(after.status, 'CANCELLED')
    assert.equal((await inv()).reservedQuantity, 0)
    assert.equal(await shop.expireStaleProductOrders(), 0, '重複執行不會重複釋放')
    assert.equal((await inv()).availableQuantity, 5)
  })

  test('13. 兩位顧客同時買最後的庫存只有一位成功（不超賣）', async () => {
    await shop.addToShopCart(cart('e1'), productId, 3)
    await shop.addToShopCart(cart('e2'), productId, 3)
    const results = await Promise.allSettled([checkout(cart('e1')), checkout(cart('e2'))])
    const ok = results.filter((r) => r.status === 'fulfilled').length
    assert.equal(ok, 1, '只有一筆成功')
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    assert.match(String(rejected.reason?.message), /庫存不足/)
    const i = await inv()
    assert.deepEqual([i.reservedQuantity, i.availableQuantity], [3, 2])
  })

  test('14. 有訂單的商品不能刪除，歷史訂單保留商品快照', async () => {
    await assert.rejects(admin.deleteProduct(productId), /不能刪除/)
    const item = await prisma.productOrderItem.findFirstOrThrow({ where: { orderId: orderIds[0] } })
    assert.equal(item.productSku, `${tag}-1`)
  })
})
