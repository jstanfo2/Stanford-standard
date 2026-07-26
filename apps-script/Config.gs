/**
 * The Stanford Standard — configuration.
 *
 * Everything that changes between "what the briefing tracks" and "how it runs"
 * lives here. Secrets do NOT live here — they go in Script Properties
 * (Project Settings > Script Properties). See README.md for the key list.
 */

const CONFIG = {

  /* ------------------------------------------------------------------ *
   * General
   * ------------------------------------------------------------------ */

  TIMEZONE: 'America/New_York',

  /* ------------------------------------------------------------------ *
   * 1. Stock watchlist
   * ------------------------------------------------------------------ */

  STOCKS: {
    // Order here is the order shown in the table.
    WATCHLIST: ['META', 'MSFT', 'AMZN', 'TSLA', 'NVDA', 'AMD', 'COIN', 'SIMO', 'SPCX', 'MSTR'],

    // Alpha Vantage free tier is 25 requests/day. One GLOBAL_QUOTE per ticker
    // = 10 calls per run, so a single daily send fits comfortably. Quotes are
    // cached so re-running the build during the day costs nothing extra.
    QUOTE_CACHE_SECONDS: 60 * 60 * 6,

    // Pause between Alpha Vantage calls (their per-minute throttle).
    REQUEST_DELAY_MS: 900,

    // Chart link used in the rendered table.
    CHART_URL: function (symbol) {
      return 'https://finance.yahoo.com/quote/' + encodeURIComponent(symbol);
    }
  },

  /* ------------------------------------------------------------------ *
   * 2. Crypto watchlist
   * ------------------------------------------------------------------ */

  CRYPTO: {
    // `id` is the CoinGecko coin id. Where a ticker is ambiguous (several
    // listed coins share the symbol) the id below is a best guess and is
    // verified at runtime: Crypto.gs checks that the resolved coin's symbol
    // matches, and if not it re-resolves via /search and caches the result in
    // Script Properties under CG_ID_<SYMBOL>. To pin one permanently, set that
    // property by hand and it wins over everything here.
    WATCHLIST: [
      { symbol: 'HYPE',  id: 'hyperliquid' },
      { symbol: 'ETH',   id: 'ethereum' },
      { symbol: 'BTC',   id: 'bitcoin' },
      { symbol: 'SOL',   id: 'solana' },
      { symbol: 'PENGU', id: 'pudgy-penguins' },
      { symbol: 'REKT',  id: '' },  // ambiguous ticker — resolved at runtime
      { symbol: 'WLFI',  id: 'world-liberty-financial' },
      { symbol: 'LIT',   id: '' }   // ambiguous ticker — resolved at runtime
    ],

    VS_CURRENCY: 'usd',
    MARKETS_CACHE_SECONDS: 60 * 10,
    CHART_URL: function (coinId) {
      return 'https://www.coingecko.com/en/coins/' + encodeURIComponent(coinId);
    }
  },

  /* ------------------------------------------------------------------ *
   * 3. Top movers (24h) — watchlist-scoped, not market-wide
   * ------------------------------------------------------------------ */

  MOVERS: {
    // How many gainers and how many losers to surface in each section.
    COUNT: 3,
    // Ignore anything whose absolute move is below this (percent), so a flat
    // day doesn't produce a "biggest mover" that moved 0.04%.
    MIN_ABS_PCT: 0.0
  },

  /* ------------------------------------------------------------------ *
   * 4. Sports
   * ------------------------------------------------------------------ */

  SPORTS: {
    // ESPN team ids. If an id is ever wrong or changes, Sports.gs falls back to
    // looking the team up by name in the league's /teams index and caches it.
    TEAMS: [
      {
        key: 'braves',
        label: 'Atlanta Braves',
        league: 'MLB',
        sportPath: 'baseball/mlb',
        teamId: '15',
        matchNames: ['Atlanta Braves', 'Braves']
      },
      {
        key: 'volunteers',
        label: 'Tennessee Volunteers',
        league: 'NCAA',
        sportPath: 'football/college-football',
        teamId: '2633',
        matchNames: ['Tennessee Volunteers', 'Volunteers', 'Vols']
      },
      {
        key: 'titans',
        label: 'Tennessee Titans',
        league: 'NFL',
        sportPath: 'football/nfl',
        teamId: '10',
        matchNames: ['Tennessee Titans', 'Titans']
      }
    ],

    HEADLINES_PER_TEAM: 2,

    // General (non-team) headlines already in the brief. Leave empty to drop.
    GENERAL_FEEDS: [
      { label: 'MLB', sportPath: 'baseball/mlb' },
      { label: 'NFL', sportPath: 'football/nfl' }
    ],
    GENERAL_HEADLINES: 3,

    NEWS_CACHE_SECONDS: 60 * 30
  },

  /* ------------------------------------------------------------------ *
   * 5. Reminders — existing Google Calendar / Tasks integration
   * ------------------------------------------------------------------ */

  REMINDERS: {
    // Calendar ids to read. 'primary' is the default calendar. Add the shared
    // family / kids-sports calendars here — these are the same calendars the
    // briefing already pulls household reminders from.
    CALENDAR_IDS: ['primary'],

    // How far ahead to look. 1 = today only, 2 = today + tomorrow.
    DAYS_AHEAD: 2,

    // Pull Google Tasks (where Google Reminders now live) as well. Requires the
    // Tasks advanced service to be enabled; silently skipped if it isn't.
    INCLUDE_TASKS: true,

    // Skip all-day events longer than this many days (multi-week travel blocks
    // etc. otherwise dominate the list).
    MAX_ALL_DAY_SPAN_DAYS: 3,

    MAX_ITEMS: 12
  },

  /* ------------------------------------------------------------------ *
   * 6. Life hack / tip — weekly, not daily
   * ------------------------------------------------------------------ */

  LIFE_HACK: {
    // Day the tip rotates. 0 = Sunday, 1 = Monday, ... 6 = Saturday.
    // The same tip is served every day from this day until the next one.
    ROTATION_DAY: 1,

    MODEL: 'claude-opus-5',
    MAX_TOKENS: 1024,

    // How many past tips to keep (and to show Claude so it avoids repeats).
    LOG_SIZE: 60,

    // Themes to rotate through. Purely a nudge — Claude picks what fits.
    THEMES: [
      'personal finance and tax',
      'productivity and time management',
      'health, fitness, or sleep',
      'family logistics and household systems',
      'technology and automation',
      'professional development and career'
    ]
  },

  /* ------------------------------------------------------------------ *
   * 7. Motivation quote
   * ------------------------------------------------------------------ */

  MOTIVATION: {
    // Tried in order; first success wins.
    PROVIDERS: ['zenquotes', 'quotable'],
    CACHE_SECONDS: 60 * 60 * 12
  },

  /* ------------------------------------------------------------------ *
   * 8. Weather — always a 7-day forecast
   * ------------------------------------------------------------------ */

  WEATHER: {
    LAT: 35.9606,      // <- set to your location
    LON: -83.9207,
    LABEL: 'Knoxville, TN',
    UNITS: 'imperial', // imperial | metric
    DAYS: 7,
    CACHE_SECONDS: 60 * 60
  },

  /* ------------------------------------------------------------------ *
   * Existing sections carried forward unchanged
   * ------------------------------------------------------------------ */

  NEWS: {
    BUSINESS_QUERY: 'business OR markets OR economy',
    PE_TAX_QUERY: '"private equity" OR "partnership tax" OR "Big Four" OR Deloitte OR PwC OR EY OR KPMG',
    COUNT: 5,
    LANGUAGE: 'en'
  },

  VERSE: {
    // YouVersion verse-of-the-day translation id.
    VERSION_ID: 111 // NIV
  }
};

/** Script Property keys. Set these in Project Settings > Script Properties. */
const PROP_KEYS = {
  ALPHA_VANTAGE: 'ALPHA_VANTAGE_API_KEY',
  OPENWEATHER: 'OPENWEATHER_API_KEY',
  NEWSAPI: 'NEWSAPI_API_KEY',
  COINGECKO: 'COINGECKO_API_KEY',        // optional (demo or pro key)
  COINGECKO_PRO: 'COINGECKO_PRO',        // 'true' if the key is a Pro key
  ANTHROPIC: 'ANTHROPIC_API_KEY',
  YOUVERSION: 'YOUVERSION_TOKEN',
  SENDGRID: 'SENDGRID_API_KEY',
  TWILIO_SID: 'TWILIO_ACCOUNT_SID',
  TWILIO_TOKEN: 'TWILIO_AUTH_TOKEN',
  TWILIO_FROM: 'TWILIO_FROM_NUMBER',
  TWILIO_TO: 'TWILIO_TO_NUMBER',
  MAIL_TO: 'BRIEFING_EMAIL_TO',
  MAIL_FROM: 'BRIEFING_EMAIL_FROM',
  DATA_FILE_ID: 'DATA_JSON_FILE_ID',     // Drive file the viewer page reads

  // Internal state (written by the script, not by you)
  LIFE_HACK_CURRENT: 'LIFE_HACK_CURRENT',
  LIFE_HACK_LOG: 'LIFE_HACK_LOG'
};
