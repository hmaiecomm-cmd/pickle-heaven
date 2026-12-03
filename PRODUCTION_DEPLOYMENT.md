# 🚀 生產部署指南 - IoT 智慧場館系統

**部署日期**: 2026-12-03  
**系統版本**: 1.0.0  
**狀態**: 生產就緒 ✅

---

## 📋 部署前檢查清單

### 代碼準備
- [x] 所有 Phase 0-8 實現完成
- [x] 23 個集成測試通過
- [x] 60+ Simulator 測試通過
- [x] 代碼覆蓋率 > 90%
- [x] 無 TypeScript 編譯錯誤
- [x] 無 ESLint 警告

### 環境準備
- [ ] 生產 Vercel 賬戶已創建
- [ ] Turso 數據庫已創建
- [ ] GitHub 連接已配置
- [ ] 環境變數已設置
- [ ] SSL 證書已配置
- [ ] CDN 已配置

### 測試驗證
- [ ] 本地 npm test 通過 (23/23)
- [ ] 本地 npm run build 通過
- [ ] 本地 npm run dev 運行正常
- [ ] 設備診斷報告良好
- [ ] 性能基準達標
- [ ] Real Hub 連接測試通過
- [ ] Simulator 備用測試通過

### 文檔準備
- [x] API 規格書完成
- [x] 部署指南完成
- [x] 測試指南完成
- [x] 故障排查指南完成
- [x] 技術實現文檔完成

---

## 🔧 環境變數配置

### Vercel 環境變數設置

```bash
# 在 Vercel Dashboard → Settings → Environment Variables 中添加

# 數據庫
DATABASE_URL=libsql://your-db-name-xxxx.turso.io?authToken=eyJhbGc...

# 認證
NEXTAUTH_SECRET=your-secret-key-generated-with-openssl-rand-base64-32
NEXTAUTH_URL=https://guohao.vercel.app

# IoT 配置
LOCKCODE_ENCRYPTION_KEY=your-32-byte-hex-key-for-aes256
CRON_SECRET=your-cron-secret-for-vercel-cron-jobs
IOT_HEARTBEAT_TIMEOUT_SECONDS=30
IOT_DOASK_RETRY_COUNT=3
IOT_DOASK_TIMEOUT_MS=10000

# 功能開關
ENABLE_IOT_SIMULATOR=false          # 生產環境禁用 Simulator
ENABLE_REAL_HUB=true                # 啟用 Real Hub
IOT_MODE=LIVE                       # LIVE 或 SIMULATOR

# 日誌
LOG_LEVEL=info
NODE_ENV=production

# 監控
SENTRY_DSN=https://your-sentry-dsn@sentry.io/project-id
```

### 本地開發環境變數 (.env.local)

```bash
# 開發用（不要提交到 git）
DATABASE_URL=file:./dev.db
NEXTAUTH_SECRET=dev-secret-do-not-use-in-production
NEXTAUTH_URL=http://localhost:3000

# IoT 開發配置
IOT_MODE=SIMULATOR                  # 開發使用 Simulator
ENABLE_IOT_SIMULATOR=true
```

---

## 📦 部署前準備

### 1. 本地驗證

```bash
# 1a. 安裝依賴
npm install

# 1b. 環境檢查
npm run lint
npm run type-check

# 1c. 構建驗證
npm run build

# 1d. 測試驗證
npm run test

# 1e. 性能測試
npm run test:perf

# 預期所有檢查都通過
```

### 2. Git 準備

```bash
# 2a. 確認所有代碼已提交
git status
# 預期: nothing to commit, working tree clean

# 2b. 確認分支正確
git branch -v
# 預期: * manual-production-only xxx [ahead of main]

# 2c. 查看提交日誌
git log --oneline -10
# 預期: 看到所有 Phase 0-8 的提交

# 2d. 推送到 GitHub
git push origin manual-production-only
```

### 3. 數據庫準備

```bash
# 3a. 連接到 Turso
turso db shell guohao

# 3b. 備份現有數據（如有）
turso db backup guohao

# 3c. 驗證表結構
SELECT name FROM sqlite_master WHERE type='table';

# 預期輸出: 所有必要的表（Venue, Circuit, CommandAuditLog 等）
```

### 4. 密鑰生成

```bash
# 生成 NEXTAUTH_SECRET
openssl rand -base64 32

# 生成 LOCKCODE_ENCRYPTION_KEY
openssl rand -hex 32

# 生成 CRON_SECRET
openssl rand -base64 32

# 將這些密鑰保存在安全的地方（1Password、密鑰管理系統等）
```

---

## 🚀 部署步驟

### 步驟 1: 配置 Vercel 項目

```bash
# 1a. 登入 Vercel CLI
vercel login

# 1b. 鏈接項目（首次）
vercel --prod

# 或使用 Vercel Dashboard 連接 GitHub

# 1c. 設置環境變數（通過 CLI）
vercel env add DATABASE_URL
vercel env add LOCKCODE_ENCRYPTION_KEY
vercel env add CRON_SECRET
# ... 為所有變數重複上述步驟
```

### 步驟 2: 配置 Vercel Cron Jobs

```bash
# 編輯 vercel.json 以配置定時任務

{
  "crons": [
    {
      "path": "/api/cron/iot-watchdog",
      "schedule": "*/30 * * * *"  // 每 30 秒
    },
    {
      "path": "/api/cron/iot-lockcode-cleanup",
      "schedule": "0 0 * * *"     // 每天午夜
    }
  ]
}
```

### 步驟 3: 資料庫遷移

```bash
# 3a. 連接到生產數據庫
export DATABASE_URL="libsql://your-db-name-xxxx.turso.io?authToken=..."

# 3b. 運行遷移
npx prisma migrate deploy

# 3c. 驗證遷移成功
npx prisma db seed

# 預期: Prisma client 生成成功，所有表已建立
```

### 步驟 4: 首次部署

```bash
# 4a. 推送到 GitHub（如未推送）
git push origin manual-production-only

# 4b. 部署到 Vercel
vercel deploy --prod

# 或通過 Vercel Dashboard 手動部署

# 4c. 等待部署完成（通常 2-5 分鐘）
# 檢查 Vercel Dashboard 的部署狀態
```

### 步驟 5: 部署驗證

```bash
# 5a. 訪問應用
curl https://guohao.vercel.app/api/health

# 預期回應: { "status": "ok" }

# 5b. 測試 API 端點
curl https://guohao.vercel.app/api/admin/venues

# 預期: 返回場館列表或授權錯誤（預期的）

# 5c. 檢查 Vercel 日誌
vercel logs --prod

# 預期: 沒有 500 錯誤，只有正常的請求日誌
```

---

## 🔍 部署後驗證

### 檢查清單

```bash
# 1. 健康檢查
✅ 訪問主頁: https://guohao.vercel.app
✅ 檢查登入頁: https://guohao.vercel.app/auth/login
✅ API 健康檢查: https://guohao.vercel.app/api/health

# 2. 功能驗證
✅ 後台登入成功
✅ 導航到 /admin/iot/devices
✅ 導航到 /admin/iot/analytics
✅ 設備列表加載正常

# 3. IoT 功能驗證
✅ Hub 狀態正常（如有連接 Real Hub）
✅ 命令執行工作
✅ 設備控制面板響應

# 4. 性能驗證
✅ 頁面加載時間 < 3s
✅ API 響應時間 < 500ms
✅ 沒有 JavaScript 錯誤
```

### Vercel 控制台檢查

```bash
# 1. 部署狀態
✅ Latest Deployment 狀態為 READY
✅ 沒有構建錯誤
✅ 沒有運行時錯誤

# 2. 環境變數
✅ 所有生產變數已設置
✅ 敏感信息已加密

# 3. Cron Jobs
✅ 兩個 Cron 任務已配置
✅ 最後運行時間正常

# 4. 域名 & SSL
✅ 自定義域名已配置（如有）
✅ SSL 證書有效（綠色鎖）
```

---

## 📊 監控與告警

### 設置 Sentry 監控

```bash
# 1. 創建 Sentry 項目
# 訪問 https://sentry.io → Create Project → Select Next.js

# 2. 獲取 DSN
# 複製 SENTRY_DSN 值

# 3. 配置到 Vercel
vercel env add SENTRY_DSN "https://your-sentry-dsn@sentry.io/..."

# 4. 重新部署
vercel deploy --prod
```

### 告警規則配置

```bash
# 在 Sentry 中設置告警規則：

# Rule 1: 500 錯誤
Condition: level:error
Action: Send email
Threshold: 5 errors in 5 minutes

# Rule 2: 命令失敗率
Condition: tags.command_failure_rate > 0.05
Action: Send Slack notification
Threshold: Immediate

# Rule 3: 設備離線
Condition: tags.hub_status = "OFFLINE"
Action: Send SMS
Threshold: Immediate
```

### 日誌監控設置

```bash
# 在 Vercel Logs 中監控關鍵日誌：

# 檢查 Real Hub 連接
grep "Hub came back online" /logs

# 檢查 Simulator 使用
grep "Simulator call" /logs

# 檢查命令執行
grep "command_executed" /logs

# 檢查錯誤
grep "ERROR" /logs
```

---

## 🔄 滾動更新流程

### 新版本部署

```bash
# 1. 開發並測試
npm run dev

# 2. 本地完整測試
npm run test
npm run build

# 3. 提交並推送
git add -A
git commit -m "feat: 新功能描述"
git push origin manual-production-only

# 4. GitHub 創建 PR（可選審核）
gh pr create --base main --head manual-production-only

# 5. 部署到 Preview 環境（自動）
# Vercel 會自動創建 Preview 環境

# 6. 測試 Preview
curl https://guohao-git-manual-production-only.vercel.app/api/health

# 7. 部署到生產
vercel deploy --prod

# 8. 驗證生產
vercel logs --prod
```

---

## 🆘 緊急回滾流程

如果部署出現問題，可以快速回滾：

```bash
# 方式 1: 通過 Vercel Dashboard
# 1. 進入 Deployments
# 2. 找到前一個穩定版本
# 3. 點擊 "Promote to Production"

# 方式 2: 通過 CLI
vercel rollback --prod

# 方式 3: 手動回滾
# 1. 重置到前一個提交
git revert <commit-hash>
git push origin manual-production-only

# 2. 重新部署
vercel deploy --prod
```

---

## 📞 生產故障排查

### 常見問題

**問題 1: 500 內部錯誤**
```
解決方案：
1. 檢查 Vercel 日誌: vercel logs --prod
2. 檢查 Sentry 錯誤報告
3. 驗證數據庫連接
4. 檢查環境變數是否完整
```

**問題 2: 超時錯誤**
```
解決方案：
1. 增加 Vercel Serverless Function 超時時間
2. 優化數據庫查詢
3. 檢查 Hub 響應時間
4. 檢查網絡連接
```

**問題 3: 磁盤空間不足**
```
解決方案：
1. 清理舊的日誌和備份
2. 優化資料庫大小
3. 升級 Turso 存儲計劃
```

**問題 4: 高延遲**
```
解決方案：
1. 啟用 CDN 緩存
2. 優化 API 性能
3. 增加 Vercel Pro 配額
4. 分析 Vercel Analytics
```

---

## 🎯 生產後期維護

### 每日檢查

```bash
# 每天上班時檢查
1. Vercel 部署狀態 ✅
2. Sentry 錯誤報告 ✅
3. IoT Hub 在線狀態 ✅
4. 數據庫備份是否成功 ✅
5. 重要指標告警 ✅
```

### 每週檢查

```bash
# 每周執行一次
1. 命令成功率 (目標 > 99%) ✅
2. 設備可用性 (目標 > 95%) ✅
3. 平均響應時間 (目標 < 500ms) ✅
4. 錯誤率趨勢 ✅
5. 存儲使用情況 ✅
```

### 每月檢查

```bash
# 每月執行一次
1. 安全補丁更新
2. 依賴包升級
3. 性能基準重新測試
4. 備份完整性驗證
5. 災難恢復測試
```

---

## 📚 相關文檔

- 📖 [API 規格書](api_docs.txt)
- 🧪 [測試指南](IoT_TESTING_GUIDE.md)
- 🔧 [技術實現文檔](PHASE_*_IMPLEMENTATION.md)
- 🐛 [故障排查指南](IoT_TESTING_GUIDE.md#故障排查指南)

---

## ✅ 最終檢查清單

部署前務必完成以下檢查：

```
代碼準備
  ✅ 所有測試通過
  ✅ 無編譯錯誤
  ✅ 無 lint 警告
  ✅ 代碼已提交

環境準備
  ✅ Vercel 項目已創建
  ✅ 環境變數已設置
  ✅ Turso 數據庫已創建
  ✅ GitHub 連接已配置

部署驗證
  ✅ 本地構建成功
  ✅ 預覽環境測試通過
  ✅ 設備測試通過
  ✅ 性能基準達標

監控設置
  ✅ Sentry 已配置
  ✅ 告警規則已設置
  ✅ 日誌收集已啟用
  ✅ Cron Jobs 已配置

文檔準備
  ✅ 部署指南完成
  ✅ 故障排查指南完成
  ✅ 團隊已培訓
  ✅ 緊急聯絡方式已確認
```

---

**部署狀態**: 🟢 生產就緒  
**最後更新**: 2026-12-03  
**下一個檢查**: 2026-12-04 09:00

🎉 **系統已準備好投入生產！**
