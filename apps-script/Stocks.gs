/**
 * Stock watchlist + biggest movers (24h), scoped to the watchlist.
 *
 * Primary source: Alpha Vantage GLOBAL_QUOTE, one call per ticker. The %
 * change is computed straight from the quote, so "biggest movers" is ranked
 * across the watchlist only — never market-wide.
 *
 * Fallback: TOP_GAINERS_LOSERS is a single call that covers the whole market;
 * when a per-ticker quote fails (rate limit, transient error) we look the
 * ticker up in that payload rather than dropping it from the table.
 */

const AV_BASE = 'https://www.alphavantage.co/query';

/** @return {Array<Object>} one row per watchlist ticker, in config order. */
function getStockWatch_() {
  const key = prop_(PROP_KEYS.ALPHA_VANTAGE, true);
  const symbols = CONFIG.STOCKS.WATCHLIST;
  const rows = [];
  const missing = [];

  symbols.forEach(function (symbol, i) {
    const row = cached_('av_quote_' + symbol, CONFIG.STOCKS.QUOTE_CACHE_SECONDS, function () {
      if (i > 0) Utilities.sleep(CONFIG.STOCKS.REQUEST_DELAY_MS);
      return avGlobalQuote_(symbol, key);
    });

    if (row && row.price !== null) {
      rows.push(row);
    } else {
      missing.push(symbol);
      rows.push(emptyStockRow_(symbol));
    }
  });

  if (missing.length) {
    const fallback = avTopMoversMap_(key);
    if (fallback) {
      for (let i = 0; i < rows.length; i++) {
        const f = fallback[rows[i].symbol];
        if (f && rows[i].price === null) {
          rows[i] = f;
        }
      }
    }
  }

  return rows;
}

/**
 * Biggest movers within the watchlist, ranked by 24h (last close-to-close) %.
 * @return {{gainers: Array, losers: Array}}
 */
function getStockMovers_(rows) {
  const n = CONFIG.MOVERS.COUNT;
  const min = CONFIG.MOVERS.MIN_ABS_PCT;

  const ranked = (rows || [])
    .filter(function (r) { return r && r.chg_pct !== null && Math.abs(r.chg_pct) >= min; })
    .sort(function (a, b) { return b.chg_pct - a.chg_pct; });

  const gainers = ranked.filter(function (r) { return r.chg_pct > 0; }).slice(0, n);
  const losers = ranked.filter(function (r) { return r.chg_pct < 0; })
    .sort(function (a, b) { return a.chg_pct - b.chg_pct; })
    .slice(0, n);

  return { gainers: gainers, losers: losers };
}

/* ---------------------------------------------------------------- *
 * Alpha Vantage
 * ---------------------------------------------------------------- */

function avGlobalQuote_(symbol, apiKey) {
  const url = AV_BASE +
    '?function=GLOBAL_QUOTE' +
    '&symbol=' + encodeURIComponent(symbol) +
    '&apikey=' + encodeURIComponent(apiKey);

  const json = fetchJson_(url);
  if (!json) return null;

  // Alpha Vantage signals throttling with a 200 + {"Note": ...} / {"Information": ...}
  if (json.Note || json.Information) {
    Logger.log('Alpha Vantage throttled on %s: %s', symbol, json.Note || json.Information);
    return null;
  }

  const q = json['Global Quote'] || json['Global Quote - DATA DELAYED BY 15 MINUTES'];
  if (!q || !q['05. price']) return null;

  const price = num_(q['05. price']);
  const change = num_(q['09. change']);
  const chgPct = num_(q['10. change percent']);

  return {
    symbol: symbol,
    price: round_(price, 2),
    price_display: price_(price),
    change: round_(change, 2),
    chg_pct: round_(chgPct, 2),
    prev_close: round_(num_(q['08. previous close']), 2),
    volume: num_(q['06. volume']),
    as_of: q['07. latest trading day'] || '',
    chart_url: CONFIG.STOCKS.CHART_URL(symbol)
  };
}

/**
 * One market-wide TOP_GAINERS_LOSERS call, reduced to a map of the tickers we
 * actually care about. Used only to backfill failed per-ticker quotes.
 */
function avTopMoversMap_(apiKey) {
  return cached_('av_top_movers', 60 * 30, function () {
    const url = AV_BASE + '?function=TOP_GAINERS_LOSERS&apikey=' + encodeURIComponent(apiKey);
    const json = fetchJson_(url);
    if (!json || json.Note || json.Information) return null;

    const wanted = {};
    CONFIG.STOCKS.WATCHLIST.forEach(function (s) { wanted[s] = true; });

    const map = {};
    ['top_gainers', 'top_losers', 'most_actively_traded'].forEach(function (bucket) {
      (json[bucket] || []).forEach(function (e) {
        const symbol = String(e.ticker || '').toUpperCase();
        if (!wanted[symbol] || map[symbol]) return;
        const price = num_(e.price);
        map[symbol] = {
          symbol: symbol,
          price: round_(price, 2),
          price_display: price_(price),
          change: round_(num_(e.change_amount), 2),
          chg_pct: round_(num_(e.change_percentage), 2),
          prev_close: null,
          volume: num_(e.volume),
          as_of: '',
          chart_url: CONFIG.STOCKS.CHART_URL(symbol)
        };
      });
    });
    return map;
  });
}

function emptyStockRow_(symbol) {
  return {
    symbol: symbol,
    price: null,
    price_display: '—',
    change: null,
    chg_pct: null,
    prev_close: null,
    volume: null,
    as_of: '',
    chart_url: CONFIG.STOCKS.CHART_URL(symbol)
  };
}
