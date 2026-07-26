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

  /**
   * The nine-section format, in send order. Renderers walk this list, so
   * reordering here reorders the newsletter and the viewer page together.
   *
   * `life_hack` and `motivation` are the two standing blocks outside the nine.
   * Move them anywhere in this list, or set them inside a section via
   * LAYOUT below.
   */
  SECTIONS: [
    'devotional',   // 1. Devotional (NKJV)
    'weather',      // 2. Weather / commute
    'calendar',     // 3. Calendar
    'news',         // 4. News
    'sports',       // 5. Sports
    'stocks',       // 6. Stocks
    'crypto',       // 7. Crypto
    'ai_tech',      // 8. AI / tech
    'fitness',      // 9. Fitness
    'life_hack',
    'motivation'
  ],

  LAYOUT: {
    // 'standalone' keeps the block in SECTIONS above. Naming one of the nine
    // section keys instead nests the block inside that section's card and
    // drops it from the top-level order.
    LIFE_HACK_IN: 'standalone',
    MOTIVATION_IN: 'standalone'
  },

  /* ------------------------------------------------------------------ *
   * 1. Devotional — NKJV
   * ------------------------------------------------------------------ */

  DEVOTIONAL: {
    // YouVersion version id. NKJV is 114. (NIV 111, ESV 59, KJV 1, NLT 116.)
    // Verify against the verse text on the first run — see README.
    VERSION_ID: 114,
    VERSION_LABEL: 'NKJV'
  },

  /* ------------------------------------------------------------------ *
   * 2. Weather / commute
   * ------------------------------------------------------------------ */

  WEATHER: {
    LAT: 35.9606,      // <- set to your location
    LON: -83.9207,
    LABEL: 'Knoxville, TN',
    UNITS: 'imperial', // imperial | metric
    DAYS: 7,           // always a 7-day forecast
    CACHE_SECONDS: 60 * 60
  },

  COMMUTE: {
    ENABLED: true,

    // Leave ORIGIN/DESTINATION blank to skip the drive-time lookup and show
    // the weather-only commute window. Uses the built-in Apps Script Maps
    // service, so there's no extra API key to manage.
    ORIGIN: '',
    DESTINATION: '',

    // Local hour the commute starts (24h). Conditions are summarised across
    // this hour and the next.
    DEPART_HOUR: 7,
    RETURN_HOUR: 17,

    // Only run on weekdays.
    WEEKDAYS_ONLY: true,

    // Flag the commute when any of these cross a threshold in the window.
    ALERT: {
      POP_PCT: 40,        // chance of precipitation
      WIND: 20,           // mph (or m/s under metric)
      VISIBILITY_M: 3000, // metres
      LOW_TEMP: 33,       // ice risk, in the configured units
      HIGH_TEMP: 95
    }
  },

  /* ------------------------------------------------------------------ *
   * 3. Calendar — existing Google Calendar / Tasks integration
   * ------------------------------------------------------------------ */

  CALENDAR: {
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
   * 4. News  &  8. AI / tech
   * ------------------------------------------------------------------ */

  NEWS: {
    LANGUAGE: 'en',
    COUNT: 5,
    FEEDS: [
      { key: 'business', label: 'Top Business', query: 'business OR markets OR economy' },
      {
        key: 'pe_tax',
        label: 'PE / Partnership Tax / Big Four',
        query: '"private equity" OR "partnership tax" OR "Big Four" OR Deloitte OR PwC OR EY OR KPMG'
      }
    ]
  },

  AI_TECH: {
    COUNT: 5,
    QUERY: '"artificial intelligence" OR "machine learning" OR Anthropic OR OpenAI OR ' +
           '"large language model" OR semiconductors OR "data center"',
    // Prefer these outlets when NewsAPI returns more than COUNT results.
    PREFERRED_SOURCES: ['The Verge', 'Ars Technica', 'TechCrunch', 'Wired', 'Reuters', 'Bloomberg']
  },

  /* ------------------------------------------------------------------ *
   * 5. Sports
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

    SHOW_PGA: true,
    NEWS_CACHE_SECONDS: 60 * 30
  },

  /* ------------------------------------------------------------------ *
   * 6. Stocks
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

    CHART_URL: function (symbol) {
      return 'https://finance.yahoo.com/quote/' + encodeURIComponent(symbol);
    }
  },

  /* ------------------------------------------------------------------ *
   * 7. Crypto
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
   * Biggest Movers (24h) — watchlist-scoped, not market-wide.
   * Applies to both the stocks and crypto sections.
   * ------------------------------------------------------------------ */

  MOVERS: {
    // How many gainers and how many losers to surface in each section.
    COUNT: 3,
    // Ignore anything whose absolute move is below this (percent), so a flat
    // day doesn't produce a "biggest mover" that moved 0.04%.
    MIN_ABS_PCT: 0.0
  },

  /* ------------------------------------------------------------------ *
   * 9. Fitness
   * ------------------------------------------------------------------ */

  FITNESS: {
    // Weekly training split, 0 = Sunday .. 6 = Saturday.
    PLAN: {
      0: { focus: 'Rest / mobility', detail: '20 min walk, full-body stretch' },
      1: { focus: 'Push', detail: 'Bench 5x5, overhead press 3x8, dips 3x10' },
      2: { focus: 'Run', detail: '3 miles easy, negative split the last mile' },
      3: { focus: 'Pull', detail: 'Deadlift 5x3, rows 3x10, chin-ups 3x max' },
      4: { focus: 'Conditioning', detail: '20 min intervals, 30s on / 90s off' },
      5: { focus: 'Legs', detail: 'Squat 5x5, lunges 3x12, calf raises 3x15' },
      6: { focus: 'Long effort', detail: '5+ miles or 60 min ride, conversational pace' }
    },

    // Pull workouts already on the calendar (gym sessions, races, kids' practices
    // you're coaching) so the section reflects the real day, not just the plan.
    // Matched case-insensitively against event titles.
    CALENDAR_KEYWORDS: ['workout', 'gym', 'run', 'ride', 'lift', 'training', 'race', 'practice'],

    SHOW_TOMORROW: true
  },

  /* ------------------------------------------------------------------ *
   * Life Hack / tip — weekly cadence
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
   * Motivation
   * ------------------------------------------------------------------ */

  MOTIVATION: {
    // Tried in order; first success wins.
    PROVIDERS: ['zenquotes', 'quotable'],
    CACHE_SECONDS: 60 * 60 * 12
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
