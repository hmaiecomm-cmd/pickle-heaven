/*
  Warnings:

  - You are about to drop the column `category` on the `Product` table. All the data in the column will be lost.
  - Added the required column `categoryId` to the `Product` table without a default value. This is not possible if the table is not empty.
  - Added the required column `code` to the `Product` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "ProductCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "venueId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "isCover" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryAdjustment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "InboundOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "InboundItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "InboundItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "InboundOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OutboundOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "OutboundItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "OutboundItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "OutboundOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EdgeHubHeartbeat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "edgeId" TEXT NOT NULL,
    "courtName" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "currentTime" DATETIME NOT NULL,
    "connectionStatus" TEXT NOT NULL,
    "hubAddress" TEXT,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reportedAt" DATETIME NOT NULL,
    "latency" INTEGER,
    "clockDrift" INTEGER,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "IoTApiLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "sequenceNumber" INTEGER,
    "requestBody" TEXT,
    "requestAt" DATETIME NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseBody" TEXT,
    "responseAt" DATETIME NOT NULL,
    "latency" INTEGER NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DeviceStatusHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "value" TEXT,
    "status" TEXT NOT NULL,
    "sequenceNumber" INTEGER,
    "errorCode" TEXT,
    "source" TEXT NOT NULL,
    "reservationId" TEXT,
    "stateExpired" BOOLEAN NOT NULL DEFAULT false,
    "mismatch" BOOLEAN NOT NULL DEFAULT false,
    "lastCommandId" TEXT,
    "lastCommandStatus" TEXT,
    "lastCommandAt" DATETIME,
    "reportedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DoaskCommandHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "commandId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "equipmentCode" TEXT NOT NULL,
    "equipmentName" TEXT NOT NULL,
    "channel" INTEGER,
    "requestedValue" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "triggerType" TEXT,
    "bookingId" TEXT,
    "requestedAt" DATETIME NOT NULL,
    "sentAt" DATETIME,
    "acknowledgedAt" DATETIME,
    "completedAt" DATETIME,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "responsePayload" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "LockcodeSyncHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "venueId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "syncId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "syncType" TEXT NOT NULL,
    "totalCodes" INTEGER NOT NULL,
    "acceptedCodes" INTEGER NOT NULL,
    "rejectedCodes" INTEGER NOT NULL,
    "validStartTime" DATETIME,
    "validEndTime" DATETIME,
    "requestedAt" DATETIME NOT NULL,
    "responseAt" DATETIME,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "rejectedDetail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "price" INTEGER NOT NULL,
    "msrp" INTEGER,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "visible" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'INACTIVE',
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 10,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Product_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Product" ("createdAt", "description", "id", "imageUrl", "lowStockThreshold", "name", "price", "published", "sku", "status", "updatedAt", "venueId") SELECT "createdAt", "description", "id", "imageUrl", "lowStockThreshold", "name", "price", "published", "sku", "status", "updatedAt", "venueId" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
CREATE UNIQUE INDEX "Product_code_key" ON "Product"("code");
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
CREATE INDEX "Product_venueId_idx" ON "Product"("venueId");
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");
CREATE INDEX "Product_published_idx" ON "Product"("published");
CREATE INDEX "Product_status_idx" ON "Product"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ProductCategory_venueId_idx" ON "ProductCategory"("venueId");

-- CreateIndex
CREATE INDEX "ProductImage_productId_idx" ON "ProductImage"("productId");

-- CreateIndex
CREATE INDEX "InventoryAdjustment_productId_idx" ON "InventoryAdjustment"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "InboundOrder_orderId_key" ON "InboundOrder"("orderId");

-- CreateIndex
CREATE INDEX "InboundOrder_venueId_idx" ON "InboundOrder"("venueId");

-- CreateIndex
CREATE INDEX "InboundOrder_status_idx" ON "InboundOrder"("status");

-- CreateIndex
CREATE INDEX "InboundItem_orderId_idx" ON "InboundItem"("orderId");

-- CreateIndex
CREATE INDEX "InboundItem_productId_idx" ON "InboundItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "OutboundOrder_orderId_key" ON "OutboundOrder"("orderId");

-- CreateIndex
CREATE INDEX "OutboundOrder_venueId_idx" ON "OutboundOrder"("venueId");

-- CreateIndex
CREATE INDEX "OutboundOrder_status_idx" ON "OutboundOrder"("status");

-- CreateIndex
CREATE INDEX "OutboundItem_orderId_idx" ON "OutboundItem"("orderId");

-- CreateIndex
CREATE INDEX "OutboundItem_productId_idx" ON "OutboundItem"("productId");

-- CreateIndex
CREATE INDEX "EdgeHubHeartbeat_venueId_idx" ON "EdgeHubHeartbeat"("venueId");

-- CreateIndex
CREATE INDEX "EdgeHubHeartbeat_siteId_idx" ON "EdgeHubHeartbeat"("siteId");

-- CreateIndex
CREATE INDEX "EdgeHubHeartbeat_lastSeenAt_idx" ON "EdgeHubHeartbeat"("lastSeenAt");

-- CreateIndex
CREATE INDEX "EdgeHubHeartbeat_createdAt_idx" ON "EdgeHubHeartbeat"("createdAt");

-- CreateIndex
CREATE INDEX "IoTApiLog_venueId_idx" ON "IoTApiLog"("venueId");

-- CreateIndex
CREATE INDEX "IoTApiLog_siteId_idx" ON "IoTApiLog"("siteId");

-- CreateIndex
CREATE INDEX "IoTApiLog_method_idx" ON "IoTApiLog"("method");

-- CreateIndex
CREATE INDEX "IoTApiLog_path_idx" ON "IoTApiLog"("path");

-- CreateIndex
CREATE INDEX "IoTApiLog_requestAt_idx" ON "IoTApiLog"("requestAt");

-- CreateIndex
CREATE INDEX "IoTApiLog_expiresAt_idx" ON "IoTApiLog"("expiresAt");

-- CreateIndex
CREATE INDEX "DeviceStatusHistory_venueId_idx" ON "DeviceStatusHistory"("venueId");

-- CreateIndex
CREATE INDEX "DeviceStatusHistory_deviceId_idx" ON "DeviceStatusHistory"("deviceId");

-- CreateIndex
CREATE INDEX "DeviceStatusHistory_reportedAt_idx" ON "DeviceStatusHistory"("reportedAt");

-- CreateIndex
CREATE INDEX "DeviceStatusHistory_createdAt_idx" ON "DeviceStatusHistory"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DoaskCommandHistory_commandId_key" ON "DoaskCommandHistory"("commandId");

-- CreateIndex
CREATE INDEX "DoaskCommandHistory_venueId_idx" ON "DoaskCommandHistory"("venueId");

-- CreateIndex
CREATE INDEX "DoaskCommandHistory_siteId_idx" ON "DoaskCommandHistory"("siteId");

-- CreateIndex
CREATE INDEX "DoaskCommandHistory_commandId_idx" ON "DoaskCommandHistory"("commandId");

-- CreateIndex
CREATE INDEX "DoaskCommandHistory_status_idx" ON "DoaskCommandHistory"("status");

-- CreateIndex
CREATE INDEX "DoaskCommandHistory_requestedAt_idx" ON "DoaskCommandHistory"("requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "LockcodeSyncHistory_syncId_key" ON "LockcodeSyncHistory"("syncId");

-- CreateIndex
CREATE INDEX "LockcodeSyncHistory_venueId_idx" ON "LockcodeSyncHistory"("venueId");

-- CreateIndex
CREATE INDEX "LockcodeSyncHistory_siteId_idx" ON "LockcodeSyncHistory"("siteId");

-- CreateIndex
CREATE INDEX "LockcodeSyncHistory_syncId_idx" ON "LockcodeSyncHistory"("syncId");

-- CreateIndex
CREATE INDEX "LockcodeSyncHistory_status_idx" ON "LockcodeSyncHistory"("status");

-- CreateIndex
CREATE INDEX "LockcodeSyncHistory_requestedAt_idx" ON "LockcodeSyncHistory"("requestedAt");
