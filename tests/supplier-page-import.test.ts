import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertAllowedUrl, descriptionWithSpecs, parseProductPage } from '../src/server/supplier-page-import'
import { describeRule, estimateCost, roundUp, suggestSalePrice } from '../src/lib/supplier-pricing'

const fixture = (f: string) => readFileSync(join(__dirname, 'fixtures', f), 'utf8')

describe('從供應商官網匯入：解析 Wika 商品頁（真實網頁快照）', () => {
  const p = parseProductPage(fixture('wika-qd-fire-cream.html'), 'https://www.wikapb.com.tw/paddles/qd-fire-cream')

  test('名稱、品牌、售價、原價、庫存', () => {
    assert.equal(p.name, 'Wika QD FIRE 匹克球拍 – 奶油白 (16mm)')
    assert.equal(p.brand, 'Wika Sports')
    assert.equal(p.price, 7750)
    assert.equal(p.listPrice, 8250, '劃線原價')
    assert.equal(p.stock, 25, '「現貨 25 件」')
    assert.equal(p.inStock, true)
    assert.equal(p.externalProductId, 'qd-fire-cream', '沒有 SKU 時用網址最後一段')
  })

  test('圖庫：<base href="/"> 解析成網站根目錄，只收這個商品的圖、不收相關商品', () => {
    assert.equal(p.images[0], 'https://www.wikapb.com.tw/assets/products/qd-fire-cream.jpg')
    assert.equal(p.images.length, 6)
    assert.ok(p.images.every((u) => u.startsWith('https://www.wikapb.com.tw/')))
    assert.ok(!p.images.some((u) => u.includes('dark-orange') || u.includes('silver')), '不含其他顏色')
  })

  test('規格表與 JSON-LD 屬性', () => {
    const spec = Object.fromEntries(p.specs.map((s) => [s.name, s.value]))
    assert.equal(spec['拍面材質'], 'T700 碳纖維')
    assert.equal(spec['厚度'], '16mm')
    assert.equal(spec['重量'], '220-230g')
    assert.equal(spec['握把尺寸'], '4.25 吋')
    assert.equal(spec['認證'] !== undefined, true)
    const d = descriptionWithSpecs(p)!
    assert.ok(d.startsWith('Wika 與越南匹克球冠軍'))
    assert.ok(d.includes('產品規格\n・拍面材質：T700 碳纖維'))
  })

  test('分類頁（多個顏色）不當成單一商品', () => {
    assert.throws(() => parseProductPage(fixture('wika-qd-fire-category.html'), 'https://www.wikapb.com.tw/paddles/qd-fire'), /不是單一商品頁/)
  })
})

describe('從網址匯入：只允許供應商官網網域（防 SSRF）', () => {
  const site = 'https://www.wikapb.com.tw'
  test('同網域、去掉 www、子網域可以', () => {
    assert.equal(assertAllowedUrl('https://www.wikapb.com.tw/paddles/nextx-red', site).hostname, 'www.wikapb.com.tw')
    assert.ok(assertAllowedUrl('https://wikapb.com.tw/x', site))
    assert.ok(assertAllowedUrl('https://shop.wikapb.com.tw/x', site))
  })
  test('其他網域、相似網域、IP、本機、帳密、非 http 一律拒絕', () => {
    for (const bad of ['https://evil.com/x', 'https://wikapb.com.tw.evil.com/x', 'https://notwikapb.com.tw/x', 'http://127.0.0.1/x', 'http://169.254.169.254/latest', 'http://localhost:3000', 'https://user:pw@www.wikapb.com.tw/x', 'file:///etc/passwd']) {
      assert.throws(() => assertAllowedUrl(bad, site), undefined, bad)
    }
  })
  test('供應商沒填官網就不能匯入', () => {
    assert.throws(() => assertAllowedUrl('https://www.wikapb.com.tw/x', null), /官網網址/)
  })
})

describe('售價預設規則', () => {
  const rule = (o: Partial<{ pricingMode: string; pricingValue: number; priceRoundTo: number; defaultCostRate: number | null }> = {}) => ({ pricingMode: 'SUPPLIER_PRICE', pricingValue: 0, priceRoundTo: 10, defaultCostRate: null, ...o })
  const src = { suggestedPrice: 7750, supplierCost: null }

  test('預設：跟供應商售價一樣', () => assert.equal(suggestSalePrice(rule(), src), 7750))
  test('9 折並進位到 10 元', () => assert.equal(suggestSalePrice(rule({ pricingValue: -1000 }), src), 6980))
  test('加價 5% 進位到 100 元', () => assert.equal(suggestSalePrice(rule({ pricingValue: 500, priceRoundTo: 100 }), src), 8200))
  test('沒設成本比例就不推算成本（不猜）', () => {
    assert.equal(estimateCost(rule(), src), null)
    assert.equal(suggestSalePrice(rule({ pricingMode: 'COST_MARKUP', pricingValue: 3000 }), src), null)
  })
  test('成本 70%、成本加成 30%', () => {
    const r = rule({ pricingMode: 'COST_MARKUP', pricingValue: 3000, defaultCostRate: 7000 })
    assert.equal(estimateCost(r, src), 5425)
    assert.equal(suggestSalePrice(r, src), 7060)
  })
  test('已有實際成本時以實際成本為準', () => assert.equal(estimateCost(rule({ defaultCostRate: 7000 }), { suggestedPrice: 7750, supplierCost: 5000 }), 5000))
  test('進位與說明文字', () => {
    assert.equal(roundUp(7051, 10), 7060)
    assert.equal(roundUp(7050, 1), 7050)
    assert.equal(describeRule(rule()), '售價＝供應商售價，進位到 10 元；成本未設定（需手動填）')
  })
})
