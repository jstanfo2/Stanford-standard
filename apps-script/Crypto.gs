/**
 * Crypto watchlist + biggest movers (24h), scoped to the watchlist.
 *
 * Uses CoinGecko /coins/markets with price_change_percentage=1h,24h, ordered
 * by price_change_percentage_24h — the movers list is then just the head and
 * tail of that ordering, restricted to the watchlist ids.
 *
 * Ambiguous tickers (several listed coins share a symbol) are resolved once
 * via /search and pinned in Script Properties as CG_ID_<SYMBOL>.
 */

function cgBase_() {
  return prop_(PROP_KEYS.COINGECKO_PRO) === 'true'
    ? 'https://pro-api.coingecko.com/api/v3'
    : 'https://api.coingecko.com/api/v3';
}

function cgHeaders_() {
  const key = prop_(PROP_KEYS.COINGECKO);
  if (!key) return {};
  return prop_(PROP_KEYS.COINGECKO_PRO) === 'true'
    ? { 'x-cg-pro-api-key': key }
    : { 'x-cg-demo-api-key': key };
}

/** @return {Array<Object>} one row per watchlist coin, in config order. */
function getCryptoWatch_() {
  const wanted = CONFIG.CRYPTO.WATCHLIST.map(function (c) {
    return { symbol: c.symbol.toUpperCase(), id: resolveCoinId_(c) };
  });

  const ids = wanted.map(function (c) { return c.id; }).filter(Boolean);
  const markets = ids.length ? cgMarkets_(ids) : [];

  const bySymbol = {};
  const byId = {};
  markets.forEach(function (m) {
    byId[m.id] = m;
    bySymbol[String(m.symbol || '').toUpperCase()] = m;
  });

  return wanted.map(function (c) {
    const m = byId[c.id] || bySymbol[c.symbol];
    if (!m) return emptyCryptoRow_(c.symbol, c.id);
    return {
      symbol: c.symbol,
      name: m.name || c.symbol,
      coin_id: m.id,
      price: round_(m.current_price, 8),
      price_display: price_(m.current_price),
      chg_1h: round_(m.price_change_percentage_1h_in_currency, 2),
      chg_24h: round_(m.price_change_percentage_24h_in_currency !== undefined
        ? m.price_change_percentage_24h_in_currency
        : m.price_change_percentage_24h, 2),
      market_cap: m.market_cap === undefined ? null : m.market_cap,
      chart_url: CONFIG.CRYPTO.CHART_URL(m.id)
    };
  });
}

/** @return {{gainers: Array, losers: Array}} within the watchlist only. */
function getCryptoMovers_(rows) {
  const n = CONFIG.MOVERS.COUNT;
  const min = CONFIG.MOVERS.MIN_ABS_PCT;

  const ranked = (rows || [])
    .filter(function (r) { return r && r.chg_24h !== null && Math.abs(r.chg_24h) >= min; })
    .sort(function (a, b) { return b.chg_24h - a.chg_24h; });

  const gainers = ranked.filter(function (r) { return r.chg_24h > 0; }).slice(0, n);
  const losers = ranked.filter(function (r) { return r.chg_24h < 0; })
    .sort(function (a, b) { return a.chg_24h - b.chg_24h; })
    .slice(0, n);

  return { gainers: gainers, losers: losers };
}

/* ---------------------------------------------------------------- *
 * CoinGecko
 * ---------------------------------------------------------------- */

function cgMarkets_(ids) {
  const cacheKey = 'cg_markets_' + Utilities.base64EncodeWebSafe(ids.slice().sort().join(','));
  return cached_(cacheKey, CONFIG.CRYPTO.MARKETS_CACHE_SECONDS, function () {
    const url = cgBase_() + '/coins/markets' +
      '?vs_currency=' + encodeURIComponent(CONFIG.CRYPTO.VS_CURRENCY) +
      '&ids=' + encodeURIComponent(ids.join(',')) +
      '&order=price_change_percentage_24h_desc' +
      '&per_page=250&page=1&sparkline=false' +
      '&price_change_percentage=1h%2C24h';

    const json = fetchJson_(url, { headers: cgHeaders_() });
    return Array.isArray(json) ? json : [];
  }) || [];
}

/**
 * Resolve a watchlist entry to a CoinGecko id.
 * Order of precedence: pinned Script Property > configured id > /search lookup.
 */
function resolveCoinId_(entry) {
  const symbol = entry.symbol.toUpperCase();
  const pinned = prop_('CG_ID_' + symbol);
  if (pinned) return pinned;

  if (entry.id) return entry.id;

  const found = cgSearchId_(symbol);
  if (found) {
    setProp_('CG_ID_' + symbol, found);
    Logger.log('Resolved %s -> CoinGecko id "%s". Pin a different id by setting the ' +
      'CG_ID_%s Script Property.', symbol, found, symbol);
    return found;
  }

  Logger.log('Could not resolve a CoinGecko id for %s.', symbol);
  return '';
}

/**
 * Pick the best /search hit for a symbol: exact symbol match, highest market
 * cap rank first (CoinGecko already returns /search roughly in that order).
 */
function cgSearchId_(symbol) {
  return cached_('cg_search_' + symbol, 60 * 60 * 24, function () {
    const url = cgBase_() + '/search?query=' + encodeURIComponent(symbol);
    const json = fetchJson_(url, { headers: cgHeaders_() });
    const coins = (json && json.coins) || [];

    const exact = coins.filter(function (c) {
      return String(c.symbol || '').toUpperCase() === symbol;
    });

    const pool = exact.length ? exact : coins;
    if (!pool.length) return '';

    pool.sort(function (a, b) {
      const ra = a.market_cap_rank === null || a.market_cap_rank === undefined ? 1e9 : a.market_cap_rank;
      const rb = b.market_cap_rank === null || b.market_cap_rank === undefined ? 1e9 : b.market_cap_rank;
      return ra - rb;
    });
    return pool[0].id || '';
  }) || '';
}

function emptyCryptoRow_(symbol, coinId) {
  return {
    symbol: symbol,
    name: symbol,
    coin_id: coinId || '',
    price: null,
    price_display: '—',
    chg_1h: null,
    chg_24h: null,
    market_cap: null,
    chart_url: coinId ? CONFIG.CRYPTO.CHART_URL(coinId) : 'https://www.coingecko.com/'
  };
}
