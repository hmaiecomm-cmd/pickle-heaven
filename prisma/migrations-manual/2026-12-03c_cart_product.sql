-- 商城購物車資料表（CartProduct）：2026-12-03 補建商品表時遺漏；只新增空表與索引

-- CreateTable
CREATE TABLE IF NOT EXISTS "CartProduct" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cartToken" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CartProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CartProduct_cartToken_idx" ON "CartProduct"("cartToken");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CartProduct_productId_idx" ON "CartProduct"("productId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CartProduct_cartToken_productId_key" ON "CartProduct"("cartToken", "productId");
