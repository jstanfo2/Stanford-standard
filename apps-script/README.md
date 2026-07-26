# The Stanford Standard — Apps Script workflow

These are the Google Apps Script modules that build the daily briefing payload
and send it. `../Index.html` is the phone viewer that reads the JSON they
produce.

The existing script wasn't in this repo, so each concern is a separate `.gs`
file you can merge one at a time rather than one monolith to diff against.
Apps Script puts every file in the same global scope, so the split is purely
organisational — function names are unique across all files.

## Files

| File | What it owns |
|---|---|
| `Config.gs` | Watchlists, team ids, cadence, location. **Start here.** |
| `Util.gs` | HTTP with retry, caching, number/date/HTML formatting |
| `Stocks.gs` | Stock watchlist + watchlist-scoped 24h movers |
| `Crypto.gs` | Crypto watchlist + watchlist-scoped 24h movers |
| `Sports.gs` | PGA top 10, general headlines, per-team headlines |
| `Weather.gs` | Current conditions + 7-day forecast |
| `Reminders.gs` | Google Calendar + Google Tasks reminders |
| `LifeHack.gs` | Weekly tip via the Claude API, with a repeat-avoidance log |
| `Motivation.gs` | Quote of the day (ZenQuotes → Quotable → local) |
| `News.gs` | Top Business, PE / Partnership Tax / Big Four |
| `Verse.gs` | YouVersion verse of the day |
| `Build.gs` | Assembles the payload, writes the JSON, sends email + SMS |
| `Render.gs` | Email HTML and SMS digest |
| `appsscript.json` | Runtime, OAuth scopes, Tasks advanced service |

## Setup

1. **Script Properties** (Project Settings → Script Properties):

   | Key | Required | Notes |
   |---|---|---|
   | `ALPHA_VANTAGE_API_KEY` | yes | Stocks |
   | `OPENWEATHER_API_KEY` | yes | Weather |
   | `NEWSAPI_API_KEY` | yes | News |
   | `ANTHROPIC_API_KEY` | yes | Weekly life hack |
   | `COINGECKO_API_KEY` | no | Demo or Pro key; raises rate limits |
   | `COINGECKO_PRO` | no | `true` if the key above is a Pro key |
   | `YOUVERSION_TOKEN` | no | Verse of the day |
   | `SENDGRID_API_KEY`, `BRIEFING_EMAIL_TO`, `BRIEFING_EMAIL_FROM` | for email | |
   | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_TO_NUMBER` | for SMS | |
   | `DATA_JSON_FILE_ID` | auto | Written on first run |
   | `CG_ID_<SYMBOL>` | no | Pin a CoinGecko coin id (see below) |

2. **Enable the Tasks advanced service** (Services → Tasks API) if you want
   Google Tasks reminders. Without it the script logs a line and uses Calendar
   only.

3. **Set your location** in `CONFIG.WEATHER` and your calendar ids in
   `CONFIG.REMINDERS.CALENDAR_IDS` — add the shared family / kids-sports
   calendars there.

4. **Run `previewPayload()`** from the editor once. It builds everything, logs
   the JSON, and sends nothing. Check the execution log for section failures.

5. **Run `publishDataJson()`** once. It creates the Drive file and logs the URL;
   paste that into `DATA_URL` in `Index.html`.

6. **Add a time-driven trigger** on `runDailyBriefing`.

## What changed

1. **Stock watchlist** — META, MSFT, AMZN, TSLA, NVDA, AMD, COIN, SIMO, SPCX, MSTR.
2. **Crypto watchlist** — HYPE, ETH, BTC, SOL, PENGU, REKT, WLFI, LIT.
3. **Biggest Movers (24h)** — a subsection in both the stock and crypto cards,
   ranked by 24h % change **across the watchlist only**, never market-wide.
   Stocks compute the % straight from the per-ticker quotes; crypto uses
   `/coins/markets` ordered by `price_change_percentage_24h`.
4. **Team headlines** — 1-2 each for the Braves (MLB), Volunteers (NCAA), and
   Titans (NFL) from ESPN filtered by team id, in addition to the general
   headlines and the PGA table.
5. **Reminders** — read from the Google Calendar / Tasks integration already in
   use, not a new source.
6. **Life hack → weekly** — one Claude-generated tip per week, repeated in every
   day's send, rotating on `CONFIG.LIFE_HACK.ROTATION_DAY` (default Monday). Past
   tips are logged and passed back to Claude so it doesn't repeat itself.
7. **Motivation** — a text quote from ZenQuotes (Quotable as fallback) alongside
   the existing content. Text, not an image, so it can't break on blocked remote
   images or dark mode.
8. **Weather** — always a 7-day forecast. One Call already returns 8 days of
   `daily` in the same request, so days 1-7 cost no extra calls.

## Things worth knowing

- **`SPCX`** is on the watchlist as specified. It has historically been a
  SPAC/ETF ticker rather than an ordinary listing, so Alpha Vantage may return
  no quote for it. The row renders as `—` and the ticker is simply skipped in
  the movers ranking rather than breaking the section. If it's dead, drop it
  from `CONFIG.STOCKS.WATCHLIST`.

- **`REKT` and `LIT`** are ambiguous CoinGecko tickers — several listed coins
  share each symbol, and picking the wrong one silently shows the wrong price.
  Both are left blank in config and resolved at runtime via `/search`, choosing
  the exact symbol match with the best market-cap rank, then cached in a
  `CG_ID_<SYMBOL>` Script Property. Check the first run's output; if it picked
  the wrong coin, set that property to the right id by hand and it wins over
  everything else. The same override works for any watchlist coin.

- **Alpha Vantage free tier is 25 requests/day.** Ten tickers = ten calls per
  run. Quotes are cached for 6 hours, so re-running during the day is free. If a
  per-ticker quote does get throttled, the script backfills from a single
  `TOP_GAINERS_LOSERS` call rather than dropping the row.

- **One Call 3.0 needs the "One Call by Call" subscription.** If the key isn't
  subscribed, `Weather.gs` falls back to the free 5-day/3-hour forecast and
  aggregates it into daily buckets — that yields 5-6 days instead of 7.
  `weather.source` in the payload says which path ran.

- **ESPN's API is undocumented.** Team ids (`Braves 15`, `Volunteers 2633`,
  `Titans 10`) are verified against the league's `/teams` index on first use and
  re-resolved by name if one is ever wrong, then cached for a week.

- **Google Reminders no longer exists as a separate product** — it was folded
  into Google Tasks. "Reminders" therefore means calendar events plus Tasks
  items due in the window, which is the same data the briefing already used.

- **Section failures are contained.** Each section is wrapped; a failing API
  degrades that card and adds a line to `payload.errors`, which the viewer shows
  in a "Feed issues" card at the bottom rather than blanking the page.

## Payload shape

```jsonc
{
  "date": "Sunday, July 26, 2026",
  "generated_at": "...", "timezone": "America/New_York",

  "verse": { "ref": "", "text": "", "url": "" },
  "business_news": [{ "title": "", "url": "", "source": "", "published": "" }],
  "pe_tax_big4":   [{ "title": "", "url": "", "source": "", "published": "" }],

  "weather": {
    "location": "", "unit_symbol": "°F", "source": "onecall-3.0",
    "current": { "temp": 0, "feels_like": 0, "summary": "", "emoji": "", "humidity": 0, "wind": 0 },
    "alerts": [{ "event": "", "sender": "" }],
    "daily": [{ "date": "", "label": "Today", "high": 0, "low": 0,
                "summary": "", "emoji": "", "pop": 0, "wind": 0 }]   // 7 entries
  },

  "stock_watch": [{ "symbol": "", "price": 0, "price_display": "", "change": 0,
                    "chg_pct": 0, "volume": 0, "as_of": "", "chart_url": "" }],
  "stock_movers_24h":  { "gainers": [/* stock rows */], "losers": [/* stock rows */] },

  "crypto_watch": [{ "symbol": "", "name": "", "coin_id": "", "price": 0,
                     "price_display": "", "chg_1h": 0, "chg_24h": 0, "chart_url": "" }],
  "crypto_movers_24h": { "gainers": [/* crypto rows */], "losers": [/* crypto rows */] },

  "sports": {
    "pga_top10": [{ "pos": "", "player": "", "score": "", "thru": "" }],
    "headlines": [{ "league": "", "title": "", "url": "" }],
    "team_headlines": [{ "key": "", "label": "", "league": "",
                         "headlines": [{ "title": "", "url": "", "published": "" }] }]
  },

  "reminders":        ["Today 5:30 PM — Baseball practice (Sequoyah Park)"],  // back-compat
  "reminders_detail": [{ "source": "calendar|tasks", "title": "", "when": "",
                         "date": "", "all_day": false, "location": "", "notes": "" }],

  "life_hack": "…",                       // back-compat: the tip text
  "life_hack_detail": { "week_key": "", "week_of": "", "title": "", "tip": "",
                        "why": "", "theme": "", "generated_at": "", "is_new": false },

  "motivation": { "quote": { "text": "", "author": "", "source": "", "url": "" } },

  "errors": ["weather: …"]
}
```

`reminders` (string array) and `life_hack` (string) are kept so an older
renderer keeps working; the viewer prefers `reminders_detail` and
`life_hack_detail` when present.

## Handy manual functions

- `previewPayload()` — build and log, no sends, no writes.
- `publishDataJson()` — build and write the Drive JSON only.
- `regenerateWeeklyTip()` — force a new life hack for the current week.
- `getLifeHackLog_()` — the running log of past tips.
