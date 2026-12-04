/**
 * 供應商售價預設規則（前後端共用，純函式）。
 * 比例一律用萬分比整數：1000＝10%、-1000＝-10%。
 */

export type PricingMode = 'SUPPLIER_PRICE' | 'COST_MARKUP'
export const PRICING_MODES: readonly PricingMode[] = ['SUPPLIER_PRICE', 'COST_MARKUP']

export const PRICING_MODE_LABEL: Record<PricingMode, string> = {
  SUPPLIER_PRICE: '依供應商售價加減',
  COST_MARKUP: '依成本加成',
}

export interface PricingRule {
  pricingMode: string
  pricingValue: number
  priceRoundTo: number
  defaultCostRate: number | null
}

export interface PriceSource {
  suggestedPrice: number | null
  supplierCost: number | null
}

/** 無條件進位到 roundTo 元 */
export function roundUp(n: number, roundTo: number): number {
  const step = Math.max(1, Math.floor(roundTo))
  return Math.ceil(Math.round(n) / step) * step
}

/** 預設成本：已有成本就用；否則依供應商售價 × defaultCostRate 推算；都沒有回 null（不猜） */
export function estimateCost(rule: Pick<PricingRule, 'defaultCostRate'>, src: PriceSource): number | null {
  if (src.supplierCost != null) return src.supplierCost
  if (rule.defaultCostRate == null || src.suggestedPrice == null) return null
  return Math.round((src.suggestedPrice * rule.defaultCostRate) / 10_000)
}

/** 建議售價；缺必要資料回 null，交給審核人員自己填 */
export function suggestSalePrice(rule: PricingRule, src: PriceSource): number | null {
  if (rule.pricingMode === 'COST_MARKUP') {
    const cost = estimateCost(rule, src)
    if (cost == null) return null
    return roundUp((cost * (10_000 + rule.pricingValue)) / 10_000, rule.priceRoundTo)
  }
  if (src.suggestedPrice == null) return null
  return roundUp((src.suggestedPrice * (10_000 + rule.pricingValue)) / 10_000, rule.priceRoundTo)
}

/** 給人看的規則說明 */
export function describeRule(rule: PricingRule): string {
  const pct = (bp: number) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 2)}%`
  const round = rule.priceRoundTo > 1 ? `，進位到 ${rule.priceRoundTo} 元` : ''
  const cost = rule.defaultCostRate == null ? '成本未設定（需手動填）' : `成本＝供應商售價 × ${pct(rule.defaultCostRate)}`
  const base =
    rule.pricingMode === 'COST_MARKUP'
      ? `售價＝成本 × (1 + ${pct(rule.pricingValue)})`
      : rule.pricingValue === 0
        ? '售價＝供應商售價'
        : `售價＝供應商售價 ${rule.pricingValue > 0 ? '+' : '−'} ${pct(Math.abs(rule.pricingValue))}`
  return `${base}${round}；${cost}`
}
