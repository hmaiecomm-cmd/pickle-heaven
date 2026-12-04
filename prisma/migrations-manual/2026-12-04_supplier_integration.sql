-- 第三方供應商通路整合（第一階段）
-- 套用：node --env-file=.env.local scripts/apply-sql.mjs prisma/migrations-manual/2026-12-04_supplier_integration.sql
--   注意：.env 的 TURSO_DATABASE_URL 指向正式庫，套用開發庫一定要加 --env-file=.env.local
--
-- Product 只用 ADD COLUMN，不重建表：Turso 上 PRAGMA foreign_keys=off 不保證跨語句生效，
-- 重建 Product 會因 DROP TABLE 的隱含 DELETE 連帶刪除庫存、圖片、購物車並清空訂單明細的商品關聯。
-- Supplier 需把 venueId 改為可為空，SQLite 只能重建；只在 Supplier／進貨單／商品供應商關聯都沒有資料時才允許。

-- 防呆：有任何供應商相關資料就中止（CHECK 失敗 → apply-sql 結束）
CREATE TABLE IF NOT EXISTS "_guard_20261204_supplier" ("n" INTEGER NOT NULL CHECK ("n" = 0));
INSERT INTO "_guard_20261204_supplier" ("n") SELECT (SELECT COUNT(*) FROM "Supplier") + (SELECT COUNT(*) FROM "PurchaseOrder") + (SELECT COUNT(*) FROM "ProductSupplier");
DROP TABLE "_guard_20261204_supplier";

-- 移除未使用的重複表（src 內零引用）
DROP TABLE IF EXISTS "InventoryAdjustment";
DROP TABLE IF EXISTS "InboundItem";
DROP TABLE IF EXISTS "InboundOrder";
DROP TABLE IF EXISTS "OutboundItem";
DROP TABLE IF EXISTS "OutboundOrder";

-- 重建 Supplier（空表）
DROP TABLE "Supplier";
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "companyName" TEXT,
    "taxId" TEXT,
    "website" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "apiBaseUrl" TEXT,
    "apiAuthType" TEXT NOT NULL DEFAULT 'NONE',
    "apiKeyEncrypted" TEXT,
    "apiSecretEncrypted" TEXT,
    "oauthTokenEncrypted" TEXT,
    "oauthRefreshTokenEncrypted" TEXT,
    "apiVersion" TEXT,
    "webhookUrl" TEXT,
    "webhookSecretEncrypted" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "integrationMode" TEXT NOT NULL DEFAULT 'API',
    "cooperationStartDate" DATETIME,
    "cooperationEndDate" DATETIME,
    "settlementCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
    "returnPolicy" TEXT,
    "refundPolicy" TEXT,
    "defaultLeadDays" INTEGER NOT NULL DEFAULT 7,
    "shippingLeadTimeDays" INTEGER,
    "shippingMethods" JSONB,
    "afterSalesResponsibility" TEXT,
    "commissionType" TEXT NOT NULL DEFAULT 'PERCENTAGE',
    "commissionRate" INTEGER NOT NULL DEFAULT 0,
    "lastConnectionAt" DATETIME,
    "lastSyncAt" DATETIME,
    "lastSuccessAt" DATETIME,
    "lastHttpStatus" INTEGER,
    "lastErrorMessage" TEXT,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "remark" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Supplier_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_code_key" ON "Supplier"("code");
CREATE INDEX IF NOT EXISTS "Supplier_code_idx" ON "Supplier"("code");
CREATE INDEX IF NOT EXISTS "Supplier_status_idx" ON "Supplier"("status");
CREATE INDEX IF NOT EXISTS "Supplier_active_idx" ON "Supplier"("active");
CREATE INDEX IF NOT EXISTS "Supplier_integrationMode_idx" ON "Supplier"("integrationMode");

-- Product 新增來源欄位（重跑時 duplicate column 會被 apply-sql 略過）
ALTER TABLE "Product" ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'OWN';
ALTER TABLE "Product" ADD COLUMN "supplierId" TEXT REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Product" ADD COLUMN "externalProductId" TEXT;
ALTER TABLE "Product" ADD COLUMN "externalVariantId" TEXT;
ALTER TABLE "Product" ADD COLUMN "externalUrl" TEXT;
ALTER TABLE "Product" ADD COLUMN "supplierCost" INTEGER;
ALTER TABLE "Product" ADD COLUMN "commissionRateOverride" INTEGER;
ALTER TABLE "Product" ADD COLUMN "estimatedShipDays" INTEGER;
ALTER TABLE "Product" ADD COLUMN "showThirdPartyShippingLabel" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "showSupplierName" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "autoDelistOnLowStock" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "autoDelistOnSupplierDelist" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "priceChangeRequiresReview" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "autoSyncStock" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "supplierReviewStatus" TEXT NOT NULL DEFAULT 'APPROVED';
CREATE INDEX IF NOT EXISTS "Product_sourceType_idx" ON "Product"("sourceType");
CREATE INDEX IF NOT EXISTS "Product_supplierId_idx" ON "Product"("supplierId");

-- 新表
CREATE TABLE IF NOT EXISTS "SupplierApiLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplierId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "environment" TEXT NOT NULL DEFAULT 'TEST',
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "httpStatus" INTEGER,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "durationMs" INTEGER,
    "idempotencyKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplierApiLog_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplierApiLog_supplierId_createdAt_idx" ON "SupplierApiLog"("supplierId", "createdAt");
CREATE INDEX IF NOT EXISTS "SupplierApiLog_action_idx" ON "SupplierApiLog"("action");
CREATE INDEX IF NOT EXISTS "SupplierApiLog_environment_idx" ON "SupplierApiLog"("environment");
CREATE INDEX IF NOT EXISTS "SupplierApiLog_idempotencyKey_idx" ON "SupplierApiLog"("idempotencyKey");

CREATE TABLE IF NOT EXISTS "SupplierWebhookLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplierId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "signatureValid" BOOLEAN NOT NULL DEFAULT false,
    "signature" TEXT,
    "rawPayload" JSONB NOT NULL,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "processedAt" DATETIME,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplierWebhookLog_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplierWebhookLog_supplierId_createdAt_idx" ON "SupplierWebhookLog"("supplierId", "createdAt");
CREATE INDEX IF NOT EXISTS "SupplierWebhookLog_eventType_idx" ON "SupplierWebhookLog"("eventType");
CREATE INDEX IF NOT EXISTS "SupplierWebhookLog_processed_idx" ON "SupplierWebhookLog"("processed");

CREATE TABLE IF NOT EXISTS "SupplierProductImport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplierId" TEXT NOT NULL,
    "externalProductId" TEXT NOT NULL,
    "externalVariantId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "images" JSONB,
    "specifications" JSONB,
    "brand" TEXT,
    "barcode" TEXT,
    "supplierCost" INTEGER,
    "supplierStock" INTEGER,
    "supplierListed" BOOLEAN NOT NULL DEFAULT true,
    "rawData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
    "syncError" TEXT,
    "productId" TEXT,
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" DATETIME,
    "reviewedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SupplierProductImport_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SupplierProductImport_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplierProductImport_supplierId_status_idx" ON "SupplierProductImport"("supplierId", "status");
CREATE INDEX IF NOT EXISTS "SupplierProductImport_status_idx" ON "SupplierProductImport"("status");
CREATE INDEX IF NOT EXISTS "SupplierProductImport_productId_idx" ON "SupplierProductImport"("productId");
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierProductImport_supplierId_externalProductId_externalVariantId_key" ON "SupplierProductImport"("supplierId", "externalProductId", "externalVariantId");

CREATE TABLE IF NOT EXISTS "SupplierOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "platformOrderId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "purchaseCostTotal" INTEGER NOT NULL DEFAULT 0,
    "commissionAmount" INTEGER NOT NULL DEFAULT 0,
    "settlementAmount" INTEGER NOT NULL DEFAULT 0,
    "supplierTrackingNumber" TEXT,
    "shippingCompany" TEXT,
    "apiRequestAt" DATETIME,
    "apiResponseAt" DATETIME,
    "apiResponseRaw" JSONB,
    "idempotencyKey" TEXT NOT NULL,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SupplierOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierOrder_code_key" ON "SupplierOrder"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierOrder_idempotencyKey_key" ON "SupplierOrder"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "SupplierOrder_supplierId_status_idx" ON "SupplierOrder"("supplierId", "status");
CREATE INDEX IF NOT EXISTS "SupplierOrder_platformOrderId_idx" ON "SupplierOrder"("platformOrderId");
CREATE INDEX IF NOT EXISTS "SupplierOrder_status_idx" ON "SupplierOrder"("status");
CREATE INDEX IF NOT EXISTS "SupplierOrder_createdAt_idx" ON "SupplierOrder"("createdAt");

CREATE TABLE IF NOT EXISTS "SupplierOrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplierOrderId" TEXT NOT NULL,
    "productOrderItemId" TEXT,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "supplierCost" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplierOrderItem_supplierOrderId_fkey" FOREIGN KEY ("supplierOrderId") REFERENCES "SupplierOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SupplierOrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplierOrderItem_supplierOrderId_idx" ON "SupplierOrderItem"("supplierOrderId");
CREATE INDEX IF NOT EXISTS "SupplierOrderItem_productId_idx" ON "SupplierOrderItem"("productId");
