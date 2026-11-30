# 商城系統整合前備份清單

**備份時間：** 2026-11-30 13:25  
**備份原因：** 商城商品上架頁面整合到系統設定  
**備份範圍：** 完整商城系統（前台、後台、API、數據庫、組件）

## 📁 備份內容

### 1. 前台商城（shop-frontend/）
- `page.tsx` — 商城主頁面
- `shop-client.tsx` — 客户端組件
- `shop.module.css` — 樣式
- `demo-products.ts` — 演示商品數據

**路由：** `/shop`

### 2. 後台商品庫存管理（admin-products/）
- `page.tsx` — 庫存管理頁面
- `product-inventory-client.tsx` — 庫存客户端（演示數據）
- `product-inventory.module.css` — 樣式

**路由：** `/admin/products`

### 3. API 端點（api/）
- `route.ts` — `/api/products` GET 端點
  - 功能：取得前台上架商品清單
  - 篩選：`published=true`、`status!='INACTIVE'`
  - 分類支持：RACKET, APPAREL, BALLS, ACCESSORIES

### 4. 商城組件（components/）
- `product-card.tsx` — 商品卡片組件
- `product-card.module.css` — 卡片樣式
- `category-filter.tsx` — 分類篩選組件
- `category-filter.module.css` — 篩選樣式
- `product-detail-dialog.tsx` — 商品詳細彈窗
- `product-detail-dialog.module.css` — 彈窗樣式

### 5. 數據庫模型（db-schema/）
- `product-models.prisma` — Prisma 商品相關模型
  - `Product` — 商品主表
  - `ProductInventory` — 庫存管理
  - `InventoryTransaction` — 庫存異動
  - `ProductOrder` — 訂單主表
  - `ProductOrderItem` — 訂單明細
  - `ProductPayment` — 付款記錄
  - `ProductRefund` — 退款記錄
  - `CartProduct` — 購物車項目

### 6. 類型定義（types/）
- `types.ts` — 前後端共用類型
  - `ProductCategory` 枚舉
  - `Product` 界面
  - `ProductOrderDTO` 界面

### 7. 導航配置
- `admin-nav.ts` — 後台側欄導航配置（整合前版本）

### 8. 其他頁面
- `marketing-products-page.tsx.backup` — `/admin/marketing/products` 未開放頁面備份

## 🔗 關鍵路由對應

| 路由 | 類型 | 組件 | 狀態 |
|------|------|------|------|
| `/shop` | 前台 | `src/app/shop/page.tsx` | ✅ 運作中 |
| `/admin/products` | 後台 | `src/app/admin/products/page.tsx` | ✅ 運作中 |
| `/api/products` | API | `src/app/api/products/route.ts` | ✅ 運作中 |
| `/admin/marketing/products` | 後台 | `src/app/admin/marketing/products/page.tsx` | ⏸️ 未開放 |

## 📊 商品數據結構

### Product 模型欄位
```
- id: string (cuid)
- venueId: string
- sku: string (唯一)
- name: string
- category: ProductCategory (RACKET|APPAREL|BALLS|ACCESSORIES)
- description: string?
- imageUrl: string?
- price: int (新台幣整數元)
- published: boolean (default: false)
- status: string (ACTIVE|INACTIVE|LOW_STOCK|SOLD_OUT)
- lowStockThreshold: int (default: 10)
- createdAt: DateTime
- updatedAt: DateTime
```

### ProductInventory 模型欄位
```
- id: string (cuid)
- productId: string (唯一)
- currentQuantity: int (目前庫存)
- reservedQuantity: int (保留庫存)
- availableQuantity: int (可用庫存)
- createdAt: DateTime
- updatedAt: DateTime
```

## 🔐 權限設置

後台商品管理需要的權限：
- `settings` — 系統設定權限
- `staff` — 後台工作人員權限

## ⚠️ 重要提醒

1. **勿直接修改此備份** — 備份用於復原，若需修改應在原始位置進行
2. **前台商城已上線** — `/shop` 已連接到資料庫，可直接使用
3. **後台尚未連接** — `/admin/products` 目前使用演示數據，需連接到實際資料庫
4. **行銷頁面待開放** — `/admin/marketing/products` 將在整合後改為完整商品管理

## 📝 整合計劃

### 目標
將後台商品上架功能正式整合到「系統設定」或「商城設定」分類

### 步驟
1. ✅ 建立完整備份（本文件）
2. ⏳ 更新後台導航 — 添加商品管理菜單
3. ⏳ 連接庫存客户端到資料庫
4. ⏳ 更新 `/admin/marketing/products` 路由
5. ⏳ 進行權限驗證
6. ⏳ 類型檢查與測試
7. ⏳ 部署到 Vercel

## 🔄 復原步驟

若整合過程中發生問題，可復原：

```bash
# 1. 復原前台商城
cp -r backups/before-marketplace-settings-20261130-1325/shop-frontend/* src/app/shop/

# 2. 復原後台庫存
cp -r backups/before-marketplace-settings-20261130-1325/admin-products/* src/app/admin/products/

# 3. 復原 API
cp backups/before-marketplace-settings-20261130-1325/api/route.ts src/app/api/products/

# 4. 復原組件
cp -r backups/before-marketplace-settings-20261130-1325/components/* src/components/shop/

# 5. 復原導航配置
cp backups/before-marketplace-settings-20261130-1325/admin-nav.ts src/app/admin/
```

---

**後續操作由整合流程自動產生。請勿手動修改此檔案。**
