import 'server-only'
import { NextResponse } from 'next/server'
import { SupplierSecretError } from '@/lib/supplier-encryption'
import { ProductInputError } from '@/server/product-admin'
import { SupplierInputError } from '@/server/supplier-admin'
import { SupplierIntegrationError, type SupplierEnv } from '@/server/supplier-integration'

/** 可預期的錯誤轉成 400 + 中文訊息；其他錯誤往上拋給 Next 記錄 */
export function supplierError(e: unknown) {
  if (e instanceof SupplierIntegrationError) return NextResponse.json({ error: e.message, category: e.category, httpStatus: e.httpStatus }, { status: 400 })
  if (e instanceof SupplierInputError || e instanceof SupplierSecretError || e instanceof ProductInputError) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
  throw e
}

export function parseEnv(v: unknown): SupplierEnv {
  if (v === undefined || v === 'TEST') return 'TEST'
  if (v === 'PRODUCTION') return 'PRODUCTION'
  throw new SupplierInputError('environment 只能是 TEST 或 PRODUCTION')
}
