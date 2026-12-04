-- 庫存異動新增「操作人員」欄位（可空白，不影響既有資料）
ALTER TABLE "InventoryTransaction" ADD COLUMN "operator" TEXT;
