# 商品訂單系統恢復調查報告

**調查時間**：2026-11-30 13:41  
**系統**：顧好AI智慧場館平台  
**狀態**：已建立完整備份

## 一、既有功能與檔案清單

### 1. 資料庫模型（Prisma Schema）✅ 已存在

在 `prisma/schema.prisma` 中已定義以下模型：

| 模型 | 用途 | 欄位數 | 狀態 |
|------|------|--------|------|
| **Product** | 商品 | SKU, 名稱, 分類, 描述, 圖片, 價格, 上架狀態 | ✅ 完整 |
| **ProductInventory** | 庫存 | 目前量, 保留量, 可用量 | ✅ 完整 |
| **InventoryTransaction** | 庫存交易 | 交易類型, 數量, 餘額, 訂單參考, 供應商, 備註 | ✅ 完整 |
| **ProductOrder** | 商品訂單 | 訂單編號, 客戶, 狀態, 付款狀態, 出貨狀態, 金額 | ✅ 完整 |
| **ProductOrderItem** | 訂單明細 | 商品名稱, SKU, 數量, 單價, 小計 | ✅ 完整 |
| **ProductPayment** | 付款記錄 | 金額, 狀態, 交易編號 | ✅ 完整 |
| **ProductRefund** | 退款記錄 | 原因, 金額, 狀態, 交易編號 | ✅ 完整 |
| **CartProduct** | 購物車 | 商品, 數量 | ✅ 完整 |

**Migration 已存在**：
- `20261119161225_add_cart_product_model/migration.sql`

---

### 2. API 路由（Backend Routes）✅ 已實現

#### 商品管理
- `GET/POST /api/admin/product-management` ✅
  - GET：取得商品列表（含庫存）
  - POST：新增商品
  - 權限：ADMIN 角色

#### 庫存管理
- `GET /api/admin/product-inventory` ✅
  - 取得庫存清單
  - 包含最近 5 筆交易
  - 權限：ADMIN/STAFF

#### 商品訂單
- `GET/PATCH /api/admin/product-orders` ✅
  - GET：取得訂單列表（含篩選：狀態、付款狀態）
  - PATCH：更新訂單狀態
  - 權限：ADMIN/STAFF

#### 客戶端路由
- `GET/POST /api/products` ✅
  - 客戶端查看商城商品
  
- `GET/POST /api/product-orders` ✅
  - 客戶端查詢自己的訂單

- `GET/POST /api/cart-product` ✅
  - 購物車商品管理

---

### 3. 前台/後台頁面 ⚠️ 部分實現

#### 後台：訂單紀錄頁面 ✅
- 路徑：`/admin/bookings`
- 檔案：`src/app/admin/bookings/page.tsx`
- 分頁：
  - ✅ 場地訂單（完整實現）
  - ✅ 活動訂單（完整實現）
  - ⚠️ 商品訂單（只有佔位訊息）
  - ✅ 點數與票券（完整實現）

**商品訂單分頁現狀**（`transactions-client.tsx` L348-351）：
```
商品訂單尚未開放：系統目前沒有商城與商品資料（商品、庫存、出貨）。
開放前不會顯示任何商品訂單。
```

#### 前台：商城頁面 ❌
- 商城首頁：❌ 未實現
- 商品詳頁：❌ 未實現
- 購物車：❌ 未實現
- 結帳流程：❌ 未實現
- 訂單查詢：❌ 未實現

---

### 4. 導航與權限配置 ✅

**導航設定**（`admin-nav.ts`）：
```typescript
{ label: '商城商品上架', href: '/admin/products', permission: 'settings' }
```

**URL 別名**（`admin-nav.ts` L157-179）：
```typescript
'/admin/bookings/products': '/admin/bookings',
'/admin/product-orders': '/admin/bookings',
'/admin/marketing/products': '/admin/products',
```

---

### 5. 相關類型與 Enum ✅

**ProductOrderStatus**：
```typescript
PENDING, PAID, PROCESSING, SHIPPED, DELIVERED, CANCELLED, 
REFUND_PENDING, REFUNDED
```

**InventoryTransactionType**：
```typescript
INBOUND (進貨), OUTBOUND (出貨), ADJUSTMENT (調整),
RESERVATION (保留), UNRESERVATION (取消保留)
```

**PaymentStatus**：
```typescript
PENDING, SUCCESS, FAILED, REFUNDED
```

---

## 二、缺失與待完成項目

### 🔴 高優先級（影響商品訂單正常運作）

1. **商品訂單列表 UI** ❌
   - 位置：`/admin/bookings?tab=products`
   - 需要實現：
     - 訂單列表（表格或卡片）
     - 搜尋與篩選
     - 訂單詳細頁面
     - 狀態更新（付款、出貨、完成）

2. **商品管理頁面** ❌
   - 位置：`/admin/products`（已有路由別名指向 `/admin/settings`）
   - 需要實現：
     - 商品列表（新增、編輯、刪除）
     - 商品分類管理
     - 商品上架/下架
     - 庫存初始設定

3. **庫存管理頁面** ❌
   - 路徑：無（可在 `商品管理` 或單獨頁面）
   - 需要實現：
     - 庫存查詢
     - 庫存調整（手動校正）
     - 庫存異動紀錄查看

4. **進貨管理** ❌
   - 路徑：無（建議 `/admin/inventory/inbound`）
   - API 已定義：`POST /api/admin/product-inventory/inbound`
   - 需要實現：
     - 進貨單建立
     - 供應商管理
     - 進貨日期、成本、批次
     - 進貨後自動更新庫存

5. **出貨管理** ❌
   - 路徑：無（建議 `/admin/inventory/outbound` 或訂單內）
   - 需要實現：
     - 出貨單建立
     - 物流方式選擇
     - 物流編號追蹤
     - 出貨後更新訂單狀態

### 🟡 中優先級（前台客戶體驗）

6. **客戶端商城** ❌
   - 商品列表頁面
   - 商品詳細頁面
   - 購物車
   - 結帳流程
   - 訂單查詢

### 🟢 低優先級（系統整合）

7. **金流整合** ⚠️
   - 商品訂單付款（已定義模型，需整合現有金流）

8. **LINE 通知** ⚠️
   - 訂單確認通知
   - 出貨通知
   - 完成通知

---

## 三、既有資料庫遷移與完整性

### Migration 狀態
- ✅ `20261119161225_add_cart_product_model` 已應用
- ✅ Schema 已同步至 Turso

### 資料表 Checklist
| 表名 | 備註 |
|------|------|
| Product | ✅ 已存在 |
| ProductInventory | ✅ 已存在 |
| InventoryTransaction | ✅ 已存在 |
| ProductOrder | ✅ 已存在 |
| ProductOrderItem | ✅ 已存在 |
| ProductPayment | ✅ 已存在 |
| ProductRefund | ✅ 已存在 |
| CartProduct | ✅ 已存在 |

**進貨/出貨表缺失**：
- PurchaseOrder（進貨單） ❌
- PurchaseOrderItem（進貨明細） ❌
- Shipment（出貨單） ❌
- ShipmentItem（出貨明細） ❌
- Supplier（供應商） ❌

---

## 四、備份位置

```
backups/before-product-order-recovery-20261130-1341/
├── src/
│   ├── app/admin/          (後台頁面與元件)
│   ├── app/api/            (API 路由)
│   └── lib/                (工具函數)
├── prisma/
│   ├── schema.prisma       (完整 schema)
│   └── migrations/         (所有 migration)
└── 其他配置檔
```

---

## 五、建議恢復方案

### 第一階段：最小可行版本（MVP）
1. ✅ 商品訂單列表 UI（使用既有 API）
2. ✅ 商品管理基本 CRUD
3. ✅ 庫存查詢與基本調整

### 第二階段：完整功能
4. 進貨管理（需新增 Prisma 模型）
5. 出貨管理（需新增 Prisma 模型）
6. 庫存自動扣減邏輯優化

### 第三階段：用戶體驗
7. 前台商城頁面
8. 購物車與結帳
9. LINE 通知整合

---

## 六、關鍵發現

### ✅ 優勢
- **基礎設施完整**：所有核心資料模型與 API 已定義
- **API 層已實現**：商品管理、庫存、訂單 API 都有基本實現
- **權限系統就位**：既有的 ADMIN/STAFF 角色可直接使用

### ⚠️ 風險
- **前端 UI 大部分缺失**：需要較多開發工作
- **進出貨模型缺失**：需要新增 Prisma 模型與 migration
- **客戶端商城完全缺失**：需要新實現前台頁面

### 🎯 下一步
- 確認 UI 恢復的優先順序
- 決定是否需要進出貨管理功能
- 開始實現商品訂單列表 UI
- 建立或恢復前台商城頁面

---

**報告生成**：2026-11-30 13:41  
**調查人員**：Claude Code  
**備份完成**：✅ 所有相關檔案已複製至 backups/before-product-order-recovery-20261130-1341/
