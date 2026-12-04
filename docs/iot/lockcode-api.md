# Lock Code API（門鎖密碼同步）v1.0

場館 Linux PC 與雲端之間同步「未來 30 天」門禁密碼的介面。補足原規格只能隨場館計畫整份下發 48 小時密碼的缺口。

型別定義：`packages/iot-contract/src/lockcodes.ts`（平台、Gateway、場館端共用）。

## 架構

```
平台（Vercel）── PUT /internal/v1/sites/{siteId}/lockcodes ──▶ IoT Gateway
                                                              │ 比對上一版 → DELETE／ADD 批次，seq 遞增
場館 Linux PC ◀── GET /edge/v1/lockcodes?since={seq} ─────────┘（場館主動連出，瀏覽器與雲端都不連 127.0.0.1:2000）
     │ 本機保存，斷網照常驗證
門鎖鍵盤輸入 → 本機驗證 → 開鎖 → 門磁 → POST /edge/v1/events（door.code_ok／door.code_denied，只帶 codeId 與遮罩）
```

## 1. 平台 → Gateway：PUT /internal/v1/sites/{siteId}/lockcodes

平台每次都送**完整**清單（今天台北時間 00:00 起 30 天）。觸發時機與場館計畫相同：訂單付款／取消／退款、手動授權、每 15 分鐘排程。

```json
{
  "siteId": "venue001",
  "window": { "from": "2026-12-04T16:00:00.000Z", "to": "2027-01-03T16:00:00.000Z" },
  "codes": [
    { "id": "slot_abc", "code": "482913", "validFrom": "…", "validTo": "…", "slotType": "DAY", "doors": ["main"] }
  ]
}
```

回應：

```json
{ "seq": 42, "changed": true, "added": 1, "deleted": 1, "count": 30 }
```

| 規則 | 說明 |
|---|---|
| 冪等 | 內容（依 id 排序後的指紋）相同 → `changed: false`、seq 不變。順序不同視為相同。 |
| 增量 | 與上一版比對：消失或內容變動的 id 進 DELETE 批次，新增或內容變動的進 ADD 批次。先 DELETE 後 ADD，各佔一個 seq。 |
| Sliding window | 每天視窗往前滾一天，自然產生「DELETE 已過期、ADD 第 30 天」。 |
| 併發 | 多台 Gateway 同時寫入時以 expectSeq 比對，失敗自動重試 3 次，仍衝突回 409。 |
| 驗證 | `siteId` 必須與網址一致；`id` 不可重複；`code` 為 4–10 位數字；最多 20,000 筆。 |

## 2. 場館 → Gateway：GET /edge/v1/lockcodes?since={seq}

`since` 是場館本機已套用的 seq（從未同步為 0）。

| 情況 | 回應 |
|---|---|
| `since` 等於雲端 seq | `304 Not Modified` |
| `since` 落後，且 Gateway 仍保留中間所有批次（保留最近 120 批） | `200` `{ "mode": "INCREMENTAL", "seq", "window", "batches": [...] }` |
| 首次（0）、落後太多、或 `since` 比雲端新（例如 Gateway 重建） | `200` `{ "mode": "FULL_SYNC", "seq", "window", "codes": [...] }` |
| 平台從未推送 | `404 NO_LOCKCODES` |

INCREMENTAL 的批次：

```json
{ "seq": 41, "op": "DELETE", "at": "…", "deleteIds": ["slot_old"] }
{ "seq": 42, "op": "ADD", "at": "…", "codes": [ { "id": "slot_new", "code": "…", … } ] }
```

場館套用規則（共用函式 `applyLockCodeSync`）：

1. FULL_SYNC：整份取代本機清單。
2. INCREMENTAL：第一批的 seq 必須是本機 seq + 1，且批次必須連續；不連續丟 `LockCodeGapError`，場館改用 `since=0` 重新要 FULL_SYNC。
3. 套用後的清單與 seq 存在本機（實體場館須寫入磁碟）。驗證密碼時合併場館計畫內的密碼與本機 30 天清單，並檢查 `validFrom ≤ 現在 < validTo` 與門別。

## 3. 心跳

- 場館的 `POST /edge/v1/heartbeat` 帶 `lockSeq`（本機 seq）。
- Gateway 回傳雲端最新的 `lockSeq`；兩者不同時，場館立即呼叫 `GET /lockcodes?since=`。
- 所以斷網恢復後的第一次心跳就會補同步。
- Gateway 心跳紀錄保存場館回報的 `lockSeq`，後台據此顯示「雲端 seq／場館 seq」。

## 4. 平台查詢：GET /internal/v1/sites/{siteId}/lockcodes

只回摘要，**不含任何密碼**：

```json
{ "siteId": "venue001", "seq": 42, "count": 30, "window": { … }, "updatedAt": "…",
  "batches": [ { "seq": 42, "op": "ADD", "at": "…", "count": 1 } ] }
```

## 5. 安全

| 項目 | 做法 |
|---|---|
| 傳輸 | TLS ＋ HMAC 簽章（與其他 Gateway API 相同的 `x-gh-*` 標頭、nonce 防重送） |
| Gateway 保存 | 完整清單與每個批次都以 AES-256-GCM 加密（`lock_code_sets`、`lock_code_batches`，migration 004） |
| 平台資料庫 | `SlotPassword.codeCiphertext` 加密保存，送出前才解密 |
| Log 與流量紀錄 | 只記 seq、模式、筆數；場館 audit log 只記 codeId 與遮罩（`****末兩碼`） |
| 後台 | 只顯示 seq、筆數、批次數量，不顯示密碼 |

## 6. 測試

在 `edge/simulator` 執行 `npm run scenarios -- lockcode`：

| 情境 | 驗證內容 |
|---|---|
| `lockcode-full-sync` | 首次 FULL_SYNC 30 天；相同內容與不同順序重送 seq 不變；心跳回報 lockSeq；304；第 30 天密碼可開門 |
| `lockcode-sliding-window` | 滾動一天 → DELETE 1＋ADD 1、Gateway 給增量；改一組密碼先刪後加 |
| `lockcode-offline-resync` | 斷網時用本機密碼開門；斷網期間雲端新增，恢復後自動補同步 |
| `lockcode-full-fallback` | 場館 seq 比雲端新 → FULL_SYNC |
| `lockcode-isolation-masking` | 多場館不互通；Gateway 摘要、流量紀錄、本機 log 都沒有明碼 |

## 7. 部署順序

1. Gateway 執行 migration `004_lock_codes.sql` 並部署新版。
2. 部署平台。平台推送失敗只記錄 `IOT_LOCKCODES_PUSH_FAILED`，不影響場館計畫；48 小時內的密碼仍隨計畫下發。
3. 實體場館程式實作第 2、3 節（GET /lockcodes、心跳帶 lockSeq、本機保存）。在那之前，實體場館只用計畫內的 48 小時密碼。
