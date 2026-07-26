/**
 * Shared helpers: properties, HTTP with retry, caching, formatting.
 */

/** Read a Script Property. Throws when `required` and the key is missing. */
function prop_(key, required) {
  const v = PropertiesService.getScriptProperties().getProperty(key);
  if (!v && required) {
    throw new Error('Missing Script Property: ' + key);
  }
  return v || '';
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}

/**
 * GET JSON with retry + backoff. Returns the parsed body, or null on a
 * non-2xx response after all retries (callers decide what a miss means).
 */
function fetchJson_(url, options) {
  const opts = Object.assign({
    method: 'get',
    muteHttpExceptions: true,
    followRedirects: true,
    validateHttpsCertificates: true
  }, options || {});

  const attempts = opts.attempts || 3;
  delete opts.attempts;

  let lastErr = '';
  for (let i = 0; i < attempts; i++) {
    try {
      const res = UrlFetchApp.fetch(url, opts);
      const code = res.getResponseCode();
      const body = res.getContentText();

      if (code >= 200 && code < 300) {
        return body ? JSON.parse(body) : null;
      }

      // 4xx other than 429 will not fix themselves — stop early.
      if (code >= 400 && code < 500 && code !== 429) {
        Logger.log('fetchJson_ %s -> %s %s', url, code, body.slice(0, 300));
        return null;
      }
      lastErr = code + ' ' + body.slice(0, 200);
    } catch (e) {
      lastErr = String(e);
    }
    Utilities.sleep(Math.pow(2, i) * 750);
  }

  Logger.log('fetchJson_ failed after %s attempts: %s -> %s', attempts, url, lastErr);
  return null;
}

/** Cache-through wrapper. `producer` runs only on a miss. */
function cached_(key, seconds, producer) {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) {
    try { return JSON.parse(hit); } catch (e) { /* fall through and refresh */ }
  }
  const value = producer();
  if (value !== null && value !== undefined) {
    try {
      cache.put(key, JSON.stringify(value), Math.min(seconds, 21600));
    } catch (e) {
      // Value over the 100KB cache-entry limit; serving it uncached is fine.
      Logger.log('cache put skipped for %s: %s', key, e);
    }
  }
  return value;
}

/** Number coercion that treats '', null, 'None' and NaN as null. */
function num_(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[%,$,]/g, ''));
  return isFinite(n) ? n : null;
}

/** Round to `places`, returning null rather than NaN. */
function round_(n, places) {
  if (n === null || n === undefined || !isFinite(n)) return null;
  const f = Math.pow(10, places === undefined ? 2 : places);
  return Math.round(n * f) / f;
}

/** '+1.23' / '-0.44' — signed percent string for display. */
function pct_(n) {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

/** Price string with sensible precision for both $68,000 and $0.0000123. */
function price_(n) {
  if (n === null || n === undefined || !isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (abs >= 1) return '$' + n.toFixed(2);
  if (abs >= 0.01) return '$' + n.toFixed(4);
  return '$' + n.toPrecision(3);
}

function fmtDate_(date, pattern) {
  return Utilities.formatDate(date, CONFIG.TIMEZONE, pattern);
}

function today_() {
  const now = new Date();
  // Normalize to midnight in the configured timezone.
  const stamp = fmtDate_(now, 'yyyy/MM/dd') + ' 00:00:00';
  return new Date(stamp);
}

function addDays_(date, n) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + n);
  return d;
}

/** Strip HTML and collapse whitespace — ESPN descriptions carry markup. */
function plain_(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Escape for safe interpolation into the email HTML. */
function esc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
