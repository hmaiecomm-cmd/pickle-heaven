-- 供應商售價預設規則＋從網址匯入商品
-- 只用 ADD COLUMN（皆有預設值或可為空），既有資料與舊版程式不受影響。
-- 套用開發庫：node --env-file=.env.local scripts/apply-sql.mjs prisma/migrations-manual/2026-12-04_supplier_pricing_url_import.sql
-- 套用正式庫：node scripts/apply-sql.mjs prisma/migrations-manual/2026-12-04_supplier_pricing_url_import.sql（.env＝正式庫，先看「目標：」）

-- 售價預設規則：SUPPLIER_PRICE＝依供應商售價加減 pricingValue 萬分比；COST_MARKUP＝成本加成 pricingValue 萬分比
ALTER TABLE "Supplier" ADD COLUMN "pricingMode" TEXT NOT NULL DEFAULT 'SUPPLIER_PRICE';
ALTER TABLE "Supplier" ADD COLUMN "pricingValue" INTEGER NOT NULL DEFAULT 0;
-- 售價取整單位（元，無條件進位）；1＝不取整
ALTER TABLE "Supplier" ADD COLUMN "priceRoundTo" INTEGER NOT NULL DEFAULT 10;
-- 預設成本＝供應商售價 × defaultCostRate 萬分比；空值＝不推算成本
ALTER TABLE "Supplier" ADD COLUMN "defaultCostRate" INTEGER;

ALTER TABLE "SupplierProductImport" ADD COLUMN "suggestedPrice" INTEGER;
ALTER TABLE "SupplierProductImport" ADD COLUMN "listPrice" INTEGER;
ALTER TABLE "SupplierProductImport" ADD COLUMN "sourceUrl" TEXT;
