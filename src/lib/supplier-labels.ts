type Tone = 'green' | 'red' | 'amber' | 'gray' | 'blue' | 'violet'

export const SUPPLIER_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: '草稿', tone: 'gray' },
  PENDING_REVIEW: { label: '待審核', tone: 'amber' },
  AUTHORIZED: { label: '已授權', tone: 'green' },
  SUSPENDED: { label: '已停用', tone: 'gray' },
  API_ERROR: { label: 'API 異常', tone: 'red' },
  TERMINATED: { label: '合作結束', tone: 'gray' },
}

export const INTEGRATION_MODE: Record<string, string> = {
  API: 'API 串接（可自動同步）',
  AFFILIATE: '導流連結（無 API）',
  MANUAL: '人工處理（無 API）',
}

export const AUTH_TYPE: Record<string, string> = {
  NONE: '不需認證',
  API_KEY: 'API Key',
  OAUTH2: 'OAuth 2.0 Token',
}

export const SETTLEMENT_CYCLE: Record<string, string> = {
  WEEKLY: '每週',
  BIWEEKLY: '每兩週',
  MONTHLY: '每月',
  CUSTOM: '另議',
}

export const IMPORT_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING_REVIEW: { label: '待審核', tone: 'amber' },
  APPROVED: { label: '已審核', tone: 'blue' },
  LISTED: { label: '已上架', tone: 'green' },
  DELISTED: { label: '已下架／不採用', tone: 'gray' },
  SYNC_ERROR: { label: '同步異常', tone: 'red' },
  SUPPLIER_DELETED: { label: '供應商已刪除', tone: 'red' },
}

export const PRODUCT_SOURCE: Record<string, string> = {
  OWN: '自有商品',
  SUPPLIER: '供應商商品',
  AFFILIATE: '聯盟導流商品',
}

/** 萬分比 → 顯示用百分比，1250 → "12.5" */
export const bpToPercent = (bp: number | null | undefined) => (bp == null ? '' : String(bp / 100))
export const percentToBp = (s: string) => (s.trim() === '' ? null : Math.round(Number(s) * 100))
