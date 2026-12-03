# 🚀 生產部署指引

## 當前狀態
- ✅ 代碼已全部提交
- ✅ 推送至 `manual-production-only` 分支
- ✅ TypeScript 類型檢查通過
- ✅ 7 個功能提交已完成

## 部署步驟

### 方法 1：Vercel CLI 部署（推薦）
```bash
# 1. 全局安裝 Vercel CLI（如未安裝）
npm i -g vercel

# 2. 登入 Vercel
vercel login

# 3. 生產部署
vercel deploy --prod

# 4. 驗證
# 等待 Vercel 自動構建（通常 2-5 分鐘）
# 訪問生產 URL 測試
```

### 方法 2：GitHub 推送觸發
```bash
# Vercel 已配置 GitHub 自動部署
# manual-production-only 分支 → 生產部署

git status  # 確認所有提交已推送
git log --oneline -5  # 查看最近提交
```

## 部署驗證清單

部署完成後，訪問生產站點測試：

### 後台驗證 (admin)
- [ ] 訪問 `/admin/bookings?tab=product-management`
- [ ] 商品清單正常載入
- [ ] 搜尋功能正常
- [ ] 分頁導覽正常
- [ ] 點擊商品進行編輯

### 前台驗證 (shop)
- [ ] 訪問 `/shop/products`
- [ ] 商品網格正常顯示
- [ ] 搜尋功能正常
- [ ] 點擊商品進入詳情頁
- [ ] 加入購物車按鈕可點擊

## 完整功能清單

| 功能 | 狀態 | 路由 |
|------|------|------|
| 商品管理 | ✅ | /admin/bookings?tab=product-management |
| 商品編輯 | ✅ | 編輯表單、圖片上傳、發布 |
| 商品清單 | ✅ | 分頁、搜尋、篩選 |
| 前台商城 | ✅ | /shop/products |
| 商品詳情 | ✅ | /shop/products/[id] |
| 購物車 | ✅ | localStorage 管理 |

## 技術統計

- **後台提交：** 7 commits
- **新增代碼：** ~1,350 行
- **API 端點：** 5 個
- **前端頁面：** 2 個（商城首頁、詳情頁）

## 常見問題

Q: 部署失敗如何排查？
A: 查看 Vercel 部署日誌，確認是否有缺失依賴或構建錯誤

Q: 部署多長時間？
A: 通常 2-5 分鐘完成構建和部署

Q: 如何回滾？
A: Vercel 提供版本控制，可快速切換之前的部署版本

---

**立即部署命令：**

```bash
vercel deploy --prod
```
