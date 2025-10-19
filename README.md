# 台灣便利商店即期食品查詢

本專案受 [tbdavid2019/taiwan-7-11](https://huggingface.co/spaces/tbdavid2019/taiwan-7-11) 專案啟發，希望能讓即期食品被妥善利用，減少浪費，發揮社會價值。

**正式環境網址:** [https://taiwan-expiring-ifood-finder.funtuan.workers.dev](https://taiwan-expiring-ifood-finder.funtuan.workers.dev)

## 頁面說明

網站提供一個簡單的介面，使用者點擊「尋找附近店家」後，瀏覽器會要求授權取得 GPS 位置。授權後，頁面將會顯示使用者附近（預設 3 公里內）的 7-11 與全家便利商店的即期食品庫存。

### 7-11 地點偏差說明

由於 7-11 的 API 未提供門市的精確經緯度，只提供距離，目前地圖上的 7-11 位置是基於「使用者位置 + API回傳距離 + 隨機角度」計算得出，因此可能與實際位置有偏差，僅供參考。全家便利商店的門市位置則為準確。

## 功能特色

- 🏪 支援 7-11 和全家便利商店
- 📍 根據 GPS 座標查詢附近門市
- 🍱 顯示即期食品庫存資訊
- 📏 可自訂搜尋範圍（公里）
- ⚡ 基於 Cloudflare Workers 的高效能邊緣運算
- 🌐 支援 CORS

## 安裝部署

### 1. 安裝依賴

```bash
npm install
```

### 2. 本地開發

```bash
npm run dev
```

### 3. 部署到 Cloudflare

```bash
npm run deploy
```

## 設定說明

### 環境變數

在 `wrangler.toml` 中設定以下變數：

- `MID_V`: 7-11 API 的 MID_V 參數（已預設）

**注意**: MID_V 可能會過期，若 API 回傳錯誤，請更新此參數。

## 技術架構

- **平台**: Cloudflare Workers
- **語言**: JavaScript
- **API 來源**:
  - 7-11: `lovefood.openpoint.com.tw`
  - 全家: `stamp.family.com.tw`

## 注意事項

1. **API 限制**: 請遵守 7-11 和全家 API 的使用條款，避免過度請求
2. **Token 過期**: 7-11 的 MID_V 可能會過期，需要定期更新
3. **座標精確度**: 建議使用 GPS 取得的精確座標以獲得最佳結果

## 授權

MIT License
