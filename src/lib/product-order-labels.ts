type Tone = 'green' | 'amber' | 'red' | 'gray' | 'blue' | 'violet'

export const PRODUCT_ORDER_STATUS: Record<string, readonly [string, Tone]> = {
  PENDING: ['待付款', 'amber'],
  PAID: ['已付款', 'green'],
  PROCESSING: ['處理中', 'blue'],
  SHIPPED: ['已出貨', 'blue'],
  DELIVERED: ['已完成', 'green'],
  CANCELLED: ['已取消', 'gray'],
  REFUND_PENDING: ['待退款', 'red'],
  REFUNDED: ['已退款', 'violet'],
}

export const PRODUCT_PAYMENT_STATUS: Record<string, readonly [string, Tone]> = {
  PENDING: ['待付款', 'amber'],
  SUCCESS: ['已付款', 'green'],
  FAILED: ['付款失敗', 'red'],
  REFUNDED: ['已退款', 'violet'],
}

export const PRODUCT_SHIPPING_STATUS: Record<string, readonly [string, Tone]> = {
  PENDING: ['待出貨', 'gray'],
  PROCESSING: ['備貨中', 'amber'],
  SHIPPED: ['已出貨', 'blue'],
  DELIVERED: ['已送達', 'green'],
  CANCELLED: ['已取消', 'gray'],
  RETURNED: ['已退貨', 'red'],
}

export const PRODUCT_REFUND_STATUS: Record<string, readonly [string, Tone]> = {
  PENDING: ['待處理', 'amber'],
  PROCESSING: ['處理中', 'blue'],
  COMPLETED: ['已完成', 'green'],
  FAILED: ['失敗', 'red'],
}

export const PRODUCT_PAYMENT_METHOD: Record<string, string> = { CREDIT_CARD: '信用卡', LINE_PAY: 'LINE Pay' }

export const INVENTORY_TX_TYPE: Record<string, string> = {
  INBOUND: '進貨入庫',
  OUTBOUND: '出貨扣庫',
  ADJUSTMENT: '庫存調整',
  RESERVATION: '保留庫存',
  UNRESERVATION: '取消保留',
}

export const PRODUCT_ORDER_ACTION_LABEL: Record<string, string> = {
  MARK_PAID: '標記為已付款',
  START_PROCESSING: '開始處理',
  CREATE_SHIPMENT: '建立出貨',
  MARK_SHIPPED: '標記為已出貨',
  MARK_DELIVERED: '標記為已完成',
  CANCEL: '取消訂單',
  REQUEST_REFUND: '申請退款',
  COMPLETE_REFUND: '完成退款',
  UPDATE_RECIPIENT: '修改收件資料',
  ADD_NOTE: '新增內部備註',
}

/** 商品訂單內頁分頁；舊網址的 section=list 視同 orders */
export const PRODUCT_SECTIONS = ['orders', 'inbound', 'outbound', 'inventory'] as const
export type ProductSection = (typeof PRODUCT_SECTIONS)[number]
export function normalizeProductSection(s: string | null | undefined): ProductSection {
  return (PRODUCT_SECTIONS as readonly string[]).includes(s ?? '') ? (s as ProductSection) : 'orders'
}
