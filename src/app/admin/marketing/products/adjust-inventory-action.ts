'use server'

import { prisma } from '@/lib/db'
import { pagePermission } from '@/lib/admin-auth'

export async function adjustInventoryAction(
  productId: string,
  quantity: number,
  type: string,
  note: string,
) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') throw new Error('無權限')

  if (!productId || quantity === 0) {
    return { ok: false, error: '請輸入有效的商品和數量' }
  }

  if (Math.abs(quantity) > 10000) {
    return { ok: false, error: '調整數量過大' }
  }

  try {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { inventory: true },
    })

    if (!product) {
      return { ok: false, error: '商品不存在' }
    }

    const currentInventory = product.inventory || {
      id: undefined,
      productId,
      currentQuantity: 0,
      reservedQuantity: 0,
      availableQuantity: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    const newQuantity = currentInventory.currentQuantity + quantity
    if (newQuantity < 0) {
      return { ok: false, error: '調整後庫存不能為負' }
    }

    // 更新或創建庫存記錄
    const updatedInventory = await prisma.productInventory.upsert({
      where: { productId },
      create: {
        productId,
        currentQuantity: newQuantity,
        availableQuantity: newQuantity,
        reservedQuantity: 0,
      },
      update: {
        currentQuantity: newQuantity,
        availableQuantity: newQuantity - currentInventory.reservedQuantity,
      },
    })

    // 記錄庫存變動
    await prisma.inventoryTransaction.create({
      data: {
        inventoryId: updatedInventory.id,
        type: type || 'ADJUSTMENT',
        quantity,
        balanceAfter: newQuantity,
        note: note || undefined,
      },
    })

    // 更新商品狀態
    let newStatus = product.status
    if (newQuantity === 0) {
      newStatus = 'SOLD_OUT'
    } else if (newQuantity <= product.lowStockThreshold) {
      newStatus = 'LOW_STOCK'
    } else if (product.status === 'LOW_STOCK' || product.status === 'SOLD_OUT') {
      // 如果之前是低庫存或售完，現在恢復正常
      if (product.published) {
        newStatus = 'ACTIVE'
      } else {
        newStatus = 'INACTIVE'
      }
    }

    await prisma.product.update({
      where: { id: productId },
      data: { status: newStatus },
    })

    return { ok: true, data: { quantity: newQuantity, status: newStatus } }
  } catch (error) {
    console.error('調整庫存失敗:', error)
    return { ok: false, error: '調整庫存失敗' }
  }
}
