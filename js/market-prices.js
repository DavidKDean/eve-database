const marketPriceCacheKey = 'eve-market-prices-v1';
const esiMarketPricesUrl = 'https://esi.evetech.net/markets/prices?compatibility_date=2026-11-19&user_agent=EVE-Database%2F1.0.0';
const marketPriceCacheVersion = 3;
const jitaOrderBooks = new Map();
const jitaOrderBookLifetime = 5 * 60 * 1000;
const jitaOrderBookLimit = 128;
const industryIndexCacheKey = 'eve-manufacturing-system-indices-v1';
let industryIndexCache;
let industryIndexRequest;
let industryIndexRetryAt = 0;
let iskPriceFormat;
let marketTimestampFormat;
let marketPriceCache;

function formatIskPrice(amount) {
  iskPriceFormat ??= new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  return iskPriceFormat.format(amount);
}

function formatMarketTimestamp(date) {
  marketTimestampFormat ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return marketTimestampFormat.format(date);
}

function readMarketPriceCache() {
  try {
    const cache = JSON.parse(localStorage.getItem(marketPriceCacheKey));
    if (cache?.prices && typeof cache.prices === 'object' &&
        Number.isFinite(new Date(cache.updatedAt).getTime()) && Number.isFinite(cache.expiresAt)) return cache;
  } catch {
    // Saved ship estimates remain available if the market cache cannot be read.
  }
  return null;
}

function getMarketPriceCache() {
  if (marketPriceCache === undefined) marketPriceCache = readMarketPriceCache();
  return marketPriceCache;
}

function getShipMarketPrice(ship) {
  const typeId = ship.typeId ?? eveShipTypeIds.get(ship.name.trim().toLowerCase());
  const savedPrice = typeof ship.price === 'string' ? ship.price.trim() : '';
  const average = getEsiAveragePrice(typeId);
  if (Number.isFinite(average) && average > 0 && !(ship.priceEdited && savedPrice)) {
    return {
      label: 'ESI Average',
      value: `${formatIskPrice(average)} ISK`
    };
  }
  if (typeId || savedPrice) return { label: 'Estimated Price', value: savedPrice || '—' };
  return null;
}

function getEsiAveragePrice(typeId) {
  const price = getMarketPriceCache()?.prices[typeId];
  return Number.isFinite(price) && price > 0 ? price : null;
}

function pruneJitaOrderBooks(now) {
  for (const [typeId, book] of jitaOrderBooks) {
    if (book.expiresAt <= now) jitaOrderBooks.delete(typeId);
  }
  for (const [typeId, book] of jitaOrderBooks) {
    if (jitaOrderBooks.size <= jitaOrderBookLimit) break;
    if (book.expiresAt !== Infinity) jitaOrderBooks.delete(typeId);
  }
}

function loadJitaSellOrders(typeId) {
  const cached = jitaOrderBooks.get(typeId);
  const now = Date.now();
  if (cached?.expiresAt > now) {
    jitaOrderBooks.delete(typeId);
    jitaOrderBooks.set(typeId, cached);
    return cached.request;
  }
  pruneJitaOrderBooks(now);

  const url = new URL(esiMarketPricesUrl.replace('/markets/prices?', '/markets/10000002/orders?'));
  url.searchParams.set('order_type', 'sell');
  url.searchParams.set('type_id', typeId);
  const orders = new Map();
  const entry = { expiresAt: Infinity };
  entry.request = (async () => {
    let pages = 1;
    let expiresAt = Date.now() + jitaOrderBookLifetime;
    for (let page = 1; page <= pages; page++) {
      url.searchParams.set('page', page);
      const response = await fetch(url, {
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error('Jita sell orders unavailable');
      if (page === 1) pages = Number(response.headers.get('X-Pages') ?? 1);
      const expires = Date.parse(response.headers.get('Expires'));
      if (Number.isFinite(expires)) expiresAt = Math.min(expiresAt, expires);
      for (const order of await response.json()) {
        if (order.location_id === 60003760 && !order.is_buy_order && order.price > 0 && order.volume_remain > 0) {
          const { price, volume_remain, min_volume } = order;
          orders.set(order.order_id, { price, volume_remain, min_volume });
        }
      }
    }
    entry.expiresAt = Math.max(expiresAt, Date.now() + 1000);
    pruneJitaOrderBooks(Date.now());
    return [...orders.values()].sort((a, b) => a.price - b.price);
  })().catch(error => {
    jitaOrderBooks.delete(typeId);
    throw error;
  });
  jitaOrderBooks.set(typeId, entry);
  return entry.request;
}

function costJitaSellOrders(orders, quantities) {
  const remaining = [...quantities];
  const costs = remaining.map(() => 0);
  let quantity = remaining.reduce((sum, count) => sum + count, 0);
  let group = 0;
  for (const order of orders) {
    let count = Math.min(quantity, order.volume_remain);
    if (count < order.min_volume) continue;
    const unitPrice = Math.round(order.price * 100);
    quantity -= count;
    while (count > 0) {
      const allocated = Math.min(count, remaining[group]);
      costs[group] += allocated * unitPrice;
      remaining[group] -= allocated;
      count -= allocated;
      if (!remaining[group]) group++;
    }
    if (!quantity) return costs;
  }
  return null;
}

function getEsiAdjustedPrice(typeId) {
  const price = getMarketPriceCache()?.adjustedPrices?.[typeId];
  return Number.isFinite(price) && price >= 0 ? price : null;
}

function getIndustryCostIndex(systemId, activity = 'manufacturing') {
  const indices = activity === 'invention' ? industryIndexCache?.inventionIndices
    : activity === 'reaction' ? industryIndexCache?.reactionIndices : industryIndexCache?.indices;
  const index = indices?.[systemId];
  return Number.isFinite(index) && index >= 0 ? index : null;
}

function indexIndustryCosts(rows) {
  const indices = {};
  const reactionIndices = {};
  const inventionIndices = {};
  for (const { solar_system_id: id, cost_indices: costs } of rows) {
    if (!Number.isInteger(id) || !costs) continue;
    const manufacturing = costs.find(entry => entry.activity === 'manufacturing')?.cost_index;
    const reaction = costs.find(entry => entry.activity === 'reaction')?.cost_index;
    const invention = costs.find(entry => entry.activity === 'invention')?.cost_index;
    if (Number.isFinite(manufacturing) && manufacturing >= 0) indices[id] = manufacturing;
    if (Number.isFinite(reaction) && reaction >= 0) reactionIndices[id] = reaction;
    if (Number.isFinite(invention) && invention >= 0) inventionIndices[id] = invention;
  }
  return { indices, reactionIndices, inventionIndices };
}

async function loadIndustryCostIndices() {
  if (industryIndexCache === undefined) {
    try {
      industryIndexCache = JSON.parse(localStorage.getItem(industryIndexCacheKey));
    } catch {
      industryIndexCache = null;
    }
  }
  if (!navigator.onLine || (industryIndexCache?.inventionIndices && industryIndexCache.expiresAt > Date.now()) ||
      industryIndexRetryAt > Date.now()) return;
  if (!industryIndexRequest) {
    industryIndexRequest = (async () => {
      try {
        const response = await fetch(esiMarketPricesUrl.replace('/markets/prices?', '/industry/systems?'), {
          credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) throw new Error('ESI industry indices unavailable');
        const { indices, reactionIndices, inventionIndices } = indexIndustryCosts(await response.json());
        if (![indices, reactionIndices, inventionIndices].every(index => Object.keys(index).length)) {
          throw new Error('ESI returned incomplete industry indices');
        }
        const expires = Date.parse(response.headers.get('Expires'));
        industryIndexCache = { indices, reactionIndices, inventionIndices, expiresAt: expires > Date.now() ? expires : Date.now() + 3600000 };
        try {
          localStorage.setItem(industryIndexCacheKey, JSON.stringify(industryIndexCache));
        } catch {
          // Keep the current indices in memory.
        }
      } catch {
        industryIndexRetryAt = Date.now() + 60000;
      }
    })().finally(() => { industryIndexRequest = undefined; });
  }
  await industryIndexRequest;
}

function indexMarketPrices(rows) {
  const prices = {};
  const adjustedPrices = {};
  for (const { type_id: id, average_price: average, adjusted_price: adjusted } of rows) {
    if (!Number.isInteger(id)) continue;
    if (Number.isFinite(average) && average > 0) prices[id] = average;
    if (Number.isFinite(adjusted) && adjusted >= 0) adjustedPrices[id] = adjusted;
  }
  return { prices, adjustedPrices };
}

function startShipMarketPriceUpdates(onUpdate) {
  const hour = 60 * 60 * 1000;
  const retryDelay = 15 * 60 * 1000;
  let timer;
  let pending = false;
  let retryAt = 0;

  function reportStatus(state) {
    onUpdate(state, getMarketPriceCache()?.updatedAt);
  }

  async function refresh() {
    if (pending) return;
    clearTimeout(timer);
    if (!navigator.onLine) {
      reportStatus('offline');
      return;
    }

    const now = Date.now();
    getMarketPriceCache();
    if (marketPriceCache?.version === marketPriceCacheVersion && marketPriceCache.expiresAt > now) {
      reportStatus('current');
      timer = setTimeout(refresh, marketPriceCache.expiresAt - now);
      return;
    }
    if (retryAt > now) {
      reportStatus(marketPriceCache ? 'cached' : 'unavailable');
      timer = setTimeout(refresh, retryAt - now);
      return;
    }

    pending = true;
    if (marketPriceCache) reportStatus('cached');
    try {
      const headers = marketPriceCache?.version === marketPriceCacheVersion && marketPriceCache.etag
        ? { 'If-None-Match': marketPriceCache.etag } : {};
      const response = await fetch(esiMarketPricesUrl, {
        headers, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(12000)
      });
      if (!response.ok && !(response.status === 304 && marketPriceCache?.version === marketPriceCacheVersion)) {
        const retryAfter = response.headers.get('Retry-After');
        const retryTime = retryAfter && /^\d+$/.test(retryAfter)
          ? Date.now() + Number(retryAfter) * 1000
          : Date.parse(retryAfter);
        retryAt = Math.max(Date.now() + retryDelay, retryTime || 0);
        throw new Error('ESI prices unavailable');
      }

      const expires = Date.parse(response.headers.get('Expires'));
      const expiresAt = expires > Date.now() ? expires : Date.now() + hour;
      if (response.status === 304) {
        marketPriceCache = { ...marketPriceCache, expiresAt };
      } else {
        const { prices, adjustedPrices } = indexMarketPrices(await response.json());
        if (!Object.keys(prices).length) throw new Error('ESI returned no average prices');
        const modified = Date.parse(response.headers.get('Last-Modified'));
        marketPriceCache = {
          prices, adjustedPrices, expiresAt, version: marketPriceCacheVersion,
          updatedAt: Number.isFinite(modified) ? modified : Date.now(),
          etag: response.headers.get('ETag')
        };
      }
      retryAt = 0;
      try {
        localStorage.setItem(marketPriceCacheKey, JSON.stringify(marketPriceCache));
      } catch {
        // Prices remain available for the current session.
      }
    } catch {
      retryAt ||= Date.now() + retryDelay;
    } finally {
      pending = false;
    }
    refresh();
  }

  window.addEventListener('online', refresh);
  window.addEventListener('offline', () => {
    clearTimeout(timer);
    reportStatus('offline');
  });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(refresh, { timeout: 1200 });
  else refresh();
}

let fitPriceFormat;
function formatFitPrice(price) {
  fitPriceFormat ??= new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return fitPriceFormat.format(price);
}
