/**
 * Cloudflare Worker for Taiwan Convenience Store Near-Expiry Food Search
 * 提供 7-11 和全家便利商店即期食品查詢 API
 */

import htmlContent from './index.html';

// ============= 常數定義 =============
const USER_AGENT_7_11 = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const API_7_11_BASE = "https://lovefood.openpoint.com.tw/LoveFood/api";
const FAMILY_PROJECT_CODE = "202106302";
const API_FAMILY = "https://stamp.family.com.tw/api/maps/MapProductInfo";

// ============= 7-11 API 函數 =============

/**
 * 取得 7-11 API Token
 */
async function get711Token(midV) {
  const url = `${API_7_11_BASE}/Auth/FrontendAuth/AccessToken?mid_v=${midV}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'user-agent': USER_AGENT_7_11
    },
    body: ''
  });
  
  const data = await response.json();
  
  if (!data.isSuccess) {
    throw new Error(`取得 7-11 token 失敗: ${JSON.stringify(data)}`);
  }
  
  return data.element;
}

/**
 * 取得 7-11 附近門市列表
 */
async function get711NearbyStores(token, lat, lon) {
  const url = `${API_7_11_BASE}/Search/FrontendStoreItemStock/GetNearbyStoreList?token=${token}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'user-agent': USER_AGENT_7_11,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      CurrentLocation: { Latitude: lat, Longitude: lon },
      SearchLocation: { Latitude: lat, Longitude: lon }
    })
  });
  
  const data = await response.json();
  
  if (!data.isSuccess) {
    throw new Error(`取得 7-11 附近門市失敗: ${JSON.stringify(data)}`);
  }
  
  return data.element?.StoreStockItemList || [];
}

/**
 * 取得 7-11 門市詳細資訊
 */
async function get711StoreDetail(token, lat, lon, storeNo) {
  const url = `${API_7_11_BASE}/Search/FrontendStoreItemStock/GetStoreDetail?token=${token}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'user-agent': USER_AGENT_7_11,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      CurrentLocation: { Latitude: lat, Longitude: lon },
      StoreNo: storeNo
    })
  });
  
  const data = await response.json();
  
  if (!data.isSuccess) {
    throw new Error(`取得 7-11 門市(${storeNo})資料失敗: ${JSON.stringify(data)}`);
  }
  
  return data.element?.StoreStockItem || {};
}

// ============= FamilyMart API 函數 =============

/**
 * 取得全家附近門市列表
 */
async function getFamilyNearbyStores(lat, lon) {
  const response = await fetch(API_FAMILY, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json;charset=utf-8'
    },
    body: JSON.stringify({
      ProjectCode: FAMILY_PROJECT_CODE,
      latitude: lat,
      longitude: lon
    })
  });
  
  const data = await response.json();
  
  if (data.code !== 1) {
    throw new Error(`取得全家門市資料失敗: ${JSON.stringify(data)}`);
  }
  
  return data.data || [];
}

// ============= 主要查詢邏輯 =============

/**
 * 查詢附近便利商店的即期食品
 */
async function findNearbyStores(lat, lon, distanceKm, midV) {
  const maxDistance = parseFloat(distanceKm) * 1000; // 轉換為公尺
  const resultRows = [];
  
  // ---------- 查詢 7-11 ----------
  try {
    const token711 = await get711Token(midV);
    const nearbyStores711 = await get711NearbyStores(token711, lat, lon);
    
    for (const store of nearbyStores711) {
      const distM = store.Distance || 999999;
      
      if (distM <= maxDistance) {
        const storeNo = store.StoreNo;
        const storeName = store.StoreName || "7-11 未提供店名";
        const remainingQty = store.RemainingQty || 0;
        // 取得店家座標
        const storeLat = store.Latitude || null;
        const storeLng = store.Longitude || null;
        
        if (remainingQty > 0) {
          // 有即期品，取得詳細資料
          const detail = await get711StoreDetail(token711, lat, lon, storeNo);
          
          for (const cat of detail.CategoryStockItems || []) {
            const catName = cat.Name || "";
            
            for (const item of cat.ItemList || []) {
              const itemName = item.ItemName || "";
              const itemQty = item.RemainingQty || 0;
              
              resultRows.push({
                store: `7-11 ${storeName}`,
                distance: distM,
                distanceText: `${distM.toFixed(1)} m`,
                product: `${catName} - ${itemName}`,
                quantity: itemQty,
                brand: "7-11",
                latitude: storeLat,
                longitude: storeLng
              });
            }
          }
        } else {
          // 無即期品
          resultRows.push({
            store: `7-11 ${storeName}`,
            distance: distM,
            distanceText: `${distM.toFixed(1)} m`,
            product: "即期品 0 項",
            quantity: 0,
            brand: "7-11",
            latitude: storeLat,
            longitude: storeLng
          });
        }
      }
    }
  } catch (error) {
    console.error('取得 7-11 即期品時發生錯誤:', error);
  }
  
  // ---------- 查詢全家 ----------
  try {
    const nearbyStoresFamily = await getFamilyNearbyStores(lat, lon);
    
    for (const store of nearbyStoresFamily) {
      const distM = store.distance || 999999;
      
      if (distM <= maxDistance) {
        const storeName = store.name || "全家 未提供店名";
        const infoList = store.info || [];
        // 取得店家座標
        const storeLat = store.latitude || null;
        const storeLng = store.longitude || null;
        let hasItem = false;
        
        for (const bigCat of infoList) {
          const bigCatName = bigCat.name || "";
          
          for (const subcat of bigCat.categories || []) {
            const subcatName = subcat.name || "";
            
            for (const product of subcat.products || []) {
              const productName = product.name || "";
              const qty = product.qty || 0;
              
              if (qty > 0) {
                hasItem = true;
                resultRows.push({
                  store: `全家 ${storeName}`,
                  distance: distM,
                  distanceText: `${distM.toFixed(1)} m`,
                  product: `${bigCatName} - ${subcatName} - ${productName}`,
                  quantity: qty,
                  brand: "FamilyMart",
                  latitude: storeLat,
                  longitude: storeLng
                });
              }
            }
          }
        }
        
        if (!hasItem) {
          resultRows.push({
            store: `全家 ${storeName}`,
            distance: distM,
            distanceText: `${distM.toFixed(1)} m`,
            product: "即期品 0 項",
            quantity: 0,
            brand: "FamilyMart",
            latitude: storeLat,
            longitude: storeLng
          });
        }
      }
    }
  } catch (error) {
    console.error('取得全家即期品時發生錯誤:', error);
  }
  
  // 依距離排序
  resultRows.sort((a, b) => a.distance - b.distance);
  
  return resultRows;
}

// ============= Cloudflare Worker 主函數 =============

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    
    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json; charset=utf-8'
    };
    
    // 處理 OPTIONS 請求（CORS preflight）
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    
    // 路由處理
    if (path === '/' || path === '') {
      // 返回 HTML 頁面
      return new Response(htmlContent, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
    
    // API 文件
    if (path === '/api' || path === '/api/') {
      return new Response(JSON.stringify({
        message: "台灣便利商店即期食品查詢 API",
        version: "1.0.0",
        endpoints: {
          "/api/search": {
            method: "GET",
            description: "查詢附近便利商店的即期食品",
            parameters: {
              lat: "緯度 (必填)",
              lon: "經度 (必填，可用 lng)",
              distance: "搜尋範圍（公里，預設 3）"
            },
            example: "/api/search?lat=25.0330&lon=121.5654&distance=3"
          },
          "/api/711/token": {
            method: "GET",
            description: "取得 7-11 API Token"
          },
          "/api/711/stores": {
            method: "GET",
            description: "查詢 7-11 附近門市",
            parameters: {
              lat: "緯度 (必填)",
              lon: "經度 (必填，可用 lng)"
            }
          },
          "/api/family/stores": {
            method: "GET",
            description: "查詢全家附近門市",
            parameters: {
              lat: "緯度 (必填)",
              lon: "經度 (必填，可用 lng)"
            }
          }
        }
      }), {
        headers: corsHeaders
      });
    }
    
    // API: 查詢附近便利商店的即期食品
    if (path === '/api/search') {
      const lat = parseFloat(url.searchParams.get('lat') || '0');
      // 支援 lon 或 lng 兩種參數名稱
      const lon = parseFloat(url.searchParams.get('lon') || url.searchParams.get('lng') || '0');
      const distance = url.searchParams.get('distance') || '3';
      
      if (lat === 0 || lon === 0) {
        return new Response(JSON.stringify({
          success: false,
          error: "請提供有效的緯度（lat）和經度（lon 或 lng）參數"
        }), {
          status: 400,
          headers: corsHeaders
        });
      }
      
      try {
        const results = await findNearbyStores(lat, lon, distance, env.MID_V);
        
        return new Response(JSON.stringify({
          success: true,
          data: results,
          query: {
            latitude: lat,
            longitude: lon,
            distance_km: distance
          },
          count: results.length
        }), {
          headers: corsHeaders
        });
      } catch (error) {
        return new Response(JSON.stringify({
          success: false,
          error: error.message
        }), {
          status: 500,
          headers: corsHeaders
        });
      }
    }
    
    // API: 取得 7-11 Token
    if (path === '/api/711/token') {
      try {
        const token = await get711Token(env.MID_V);
        return new Response(JSON.stringify({
          success: true,
          token: token
        }), {
          headers: corsHeaders
        });
      } catch (error) {
        return new Response(JSON.stringify({
          success: false,
          error: error.message
        }), {
          status: 500,
          headers: corsHeaders
        });
      }
    }
    
    // API: 查詢 7-11 附近門市
    if (path === '/api/711/stores') {
      const lat = parseFloat(url.searchParams.get('lat') || '0');
      // 支援 lon 或 lng 兩種參數名稱
      const lon = parseFloat(url.searchParams.get('lon') || url.searchParams.get('lng') || '0');
      
      if (lat === 0 || lon === 0) {
        return new Response(JSON.stringify({
          success: false,
          error: "請提供有效的緯度（lat）和經度（lon 或 lng）參數"
        }), {
          status: 400,
          headers: corsHeaders
        });
      }
      
      try {
        const token = await get711Token(env.MID_V);
        const stores = await get711NearbyStores(token, lat, lon);
        
        return new Response(JSON.stringify({
          success: true,
          data: stores
        }), {
          headers: corsHeaders
        });
      } catch (error) {
        return new Response(JSON.stringify({
          success: false,
          error: error.message
        }), {
          status: 500,
          headers: corsHeaders
        });
      }
    }
    
    // API: 查詢全家附近門市
    if (path === '/api/family/stores') {
      const lat = parseFloat(url.searchParams.get('lat') || '0');
      // 支援 lon 或 lng 兩種參數名稱
      const lon = parseFloat(url.searchParams.get('lon') || url.searchParams.get('lng') || '0');
      
      if (lat === 0 || lon === 0) {
        return new Response(JSON.stringify({
          success: false,
          error: "請提供有效的緯度（lat）和經度（lon 或 lng）參數"
        }), {
          status: 400,
          headers: corsHeaders
        });
      }
      
      try {
        const stores = await getFamilyNearbyStores(lat, lon);
        
        return new Response(JSON.stringify({
          success: true,
          data: stores
        }), {
          headers: corsHeaders
        });
      } catch (error) {
        return new Response(JSON.stringify({
          success: false,
          error: error.message
        }), {
          status: 500,
          headers: corsHeaders
        });
      }
    }
    
    // 404 - 路由不存在
    return new Response(JSON.stringify({
      success: false,
      error: "路由不存在"
    }), {
      status: 404,
      headers: corsHeaders
    });
  }
};
