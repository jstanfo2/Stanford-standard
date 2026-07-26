# The Stanford Standard — Apps Script workflow

Modules that build the daily briefing payload and send it. `../Index.html` is
the phone viewer that reads the JSON they produce.

> **These were written without access to the live project.** The Apps Script
> project at `script.google.com/.../15HT_AXmFGhRg...` couldn't be read from
> here — Apps Script sources export through the Apps Script API rather than the
> Drive API, and the Drive read was blocked besides. So this is the nine-section
> format rebuilt to spec, not a diff against your current code. Treat it as a
> reference implementation to merge section by section; the section boundaries
> line up one-to-one with your format, so each file should drop against its
> counterpart. Where your existing code already does something well (your
> NewsAPI queries, your PGA parsing), keep yours — the parts that matter here
> are the eight changes listed below.

Apps Script puts every file in the same global scope, so the split is purely
organisational — function names are unique across all files.

## The nine-section format

Section order lives in `CONFIG.SECTIONS`, and both the email renderer and the
viewer walk that list. Reordering the newsletter is a config edit, not a code
edit.

| # | Section | Module | Key |
|---|---|---|---|
| 1 | Devotional (NKJV) | `Devotional.gs` | `devotional` |
| 2 | Weather / commute | `Weather.gs` | `weather` |
| 3 | Calendar | `Calendar.gs` | `calendar` |
| 4 | News | `News.gs` | `news` |
| 5 | Sports | `Sports.gs` | `sports` |
| 6 | Stocks | `Stocks.gs` | `stocks` |
| 7 | Crypto | `Crypto.gs` | `crypto` |
| 8 | AI / tech | `News.gs` | `ai_tech` |
| 9 | Fitness | `Fitness.gs` | `fitness` |

Plus two standing blocks: `life_hack` (`LifeHack.gs`) and `motivation`
(`Motivation.gs`). Both default to their own card after Fitness. To nest one
inside a section instead, set `CONFIG.LAYOUT`:

```js
LAYOUT: {
  LIFE_HACK_IN: 'standalone',   // or 'fitness', 'devotional', any section key
  MOTIVATION_IN: 'standalone'
}
```

Support files: `Util.gs` (HTTP/retry/cache/formatting), `Build.gs` (assembly +
delivery), `Render.gs` (email HTML + SMS), `appsscript.json` (scopes, Tasks
service).

## Setup

1. **Script Properties** (Project Settings → Script Properties):

   | Key | Required | Notes |
   |---|---|---|
   | `ALPHA_VANTAGE_API_KEY` | yes | Stocks |
   | `OPENWEATHER_API_KEY` | yes | Weather + commute conditions |
   | `NEWSAPI_API_KEY` | yes | News + AI/tech |
   | `ANTHROPIC_API_KEY` | yes | Weekly life hack |
   | `COINGECKO_API_KEY` | no | Demo or Pro key; raises rate limits |
   | `COINGECKO_PRO` | no | `true` if the key above is a Pro key |
   | `YOUVERSION_TOKEN` | no | Devotional |
   | `SENDGRID_API_KEY`, `BRIEFING_EMAIL_TO`, `BRIEFING_EMAIL_FROM` | for email | |
   | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_TO_NUMBER` | for SMS | |
   | `DATA_JSON_FILE_ID` | auto | Written on first run |
   | `CG_ID_<SYMBOL>` | no | Pin a CoinGecko coin id (see below) |

2. **Enable the Tasks advanced service** (Services → Tasks API) for Google Tasks
   reminders. Without it the script logs a line and uses Calendar only.

3. **Fill in `Config.gs`** — your lat/lon, calendar ids, and commute
   origin/destination.

4. **Run `previewPayload()`** once. It builds everything, logs the JSON, and
   sends nothing. Check the log for per-section failures.

5. **Run `publishDataJson()`** once. It creates the Drive file and logs the URL;
   paste that into `DATA_URL` in `Index.html`.

6. **Add a time-driven trigger** on `runDailyBriefing`.

## What changed

1. **Stock watchlist** — META, MSFT, AMZN, TSLA, NVDA, AMD, COIN, SIMO, SPCX,
   MSTR, via Alpha Vantage `GLOBAL_QUOTE`.
2. **Crypto watchlist** — HYPE, ETH, BTC, SOL, PENGU, REKT, WLFI, LIT, via
   CoinGecko `/coins/markets`.
3. **Biggest Movers (24h)** — a subsection in both the stocks and crypto cards,
   ranked by 24h % change **across the watchlist only**, never market-wide.
   Stocks compute the % straight from the per-ticker quotes; crypto uses
   `/coins/markets` ordered by `price_change_percentage_24h`. A single
   `TOP_GAINERS_LOSERS` call is used only to backfill a throttled quote, never
   as the ranking source.
4. **Team headlines** — 1-2 each for the Braves (MLB), Volunteers (NCAA), and
   Titans (NFL) from ESPN filtered by team id, in addition to the general
   headlines and the PGA table.
5. **Calendar** — reminder details come from the Google Calendar / Tasks
   integration already in use, not a new source. The Fitness section reuses the
   same items rather than re-reading Calendar.
6. **Life hack → weekly** — one Claude-generated tip per week, repeated in every
   day's send, rotating on `CONFIG.LIFE_HACK.ROTATION_DAY` (default Monday).
   Past tips are logged and passed back to Claude so it doesn't repeat itself.
   Lock-guarded so two triggers can't both spend a call.
7. **Motivation** — a text quote from ZenQuotes (Quotable fallback) alongside
   the existing content.
8. **Weather** — always a 7-day forecast. One Call already returns 8 days of
   `daily` and 48h of `hourly` in the same request, so both the forecast and the
   commute-window conditions cost no extra calls; `hourly` is simply no longer
   excluded.

### Commute

The commute half of section 2 combines two things:

- **Conditions** in the departure window, from the `hourly` data above. Flags
  precipitation, wind, low visibility, ice risk, and extreme heat against the
  thresholds in `CONFIG.COMMUTE.ALERT`.
- **Drive time** from the built-in Apps Script Maps service — no extra API key.
  Leave `ORIGIN`/`DESTINATION` blank to skip it and show conditions only.

Weekends are skipped by default (`WEEKDAYS_ONLY`).

### Fitness

No fitness API in the stack, so the section is built from two things you already
have: the weekly split in `CONFIG.FITNESS.PLAN` (day-of-week keyed), and
anything on the calendar whose title matches `CALENDAR_KEYWORDS` — runs, gym
sessions, races, practices. Calendar entries are shown alongside the plan so the
section reflects the real day. Swap the plan for your actual split.

## Things worth knowing

- **NKJV is version id 114** in `CONFIG.DEVOTIONAL`. Check the first run's verse
  text against a known NKJV rendering — if the wording is off, the id is wrong
  and it's a one-line change.

- **`SPCX`** is on the watchlist as specified. It has historically been a
  SPAC/ETF ticker rather than an ordinary listing, so Alpha Vantage may return
  no quote. The row renders as `—` and the ticker drops out of the movers
  ranking rather than breaking the section. Remove it from config if it's dead.

- **`REKT` and `LIT`** are ambiguous CoinGecko tickers — several listed coins
  share each symbol, and picking the wrong one silently shows a wrong price.
  Both are left blank in config and resolved at runtime via `/search`, choosing
  the exact symbol match with the best market-cap rank, then cached in a
  `CG_ID_<SYMBOL>` Script Property. **Check the first run's log** — if it picked
  the wrong coin, set that property by hand and it wins over everything else.
  The same override works for any watchlist coin.

- **Alpha Vantage free tier is 25 requests/day.** Ten tickers = ten calls per
  run. Quotes are cached for 6 hours, so re-running during the day is free.

- **One Call 3.0 needs the "One Call by Call" subscription.** Without it,
  `Weather.gs` falls back to the free 5-day/3-hour endpoint aggregated into
  daily buckets — 5-6 days instead of 7, and coarser commute-hour data.
  `weather.source` in the payload says which path ran.

- **ESPN's API is undocumented.** Team ids (`Braves 15`, `Volunteers 2633`,
  `Titans 10`) are verified against the league's `/teams` index on first use and
  re-resolved by name if one is wrong, then cached for a week.

- **Google Reminders no longer exists as a separate product** — it was folded
  into Google Tasks. "Reminders" therefore means calendar events plus Tasks
  items due in the window, which is the same data the briefing already used.

- **Section failures are contained.** Each section is wrapped; a failing API
  degrades that card and adds a line to `payload.errors`, which the viewer and
  the email show in a "Feed issues" block rather than blanking the page.

## Payload shape

```jsonc
{
  "date": "Monday, July 27, 2026",
  "generated_at": "...", "timezone": "America/New_York",
  "section_order": ["devotional","weather","calendar","news","sports",
                    "stocks","crypto","ai_tech","fitness","life_hack","motivation"],
  "layout": { "LIFE_HACK_IN": "standalone", "MOTIVATION_IN": "standalone" },

  "devotional": { "ref": "", "text": "", "translation": "NKJV", "url": "" },

  "weather": {
    "location": "", "unit_symbol": "°F", "source": "onecall-3.0",
    "current": { "temp": 0, "feels_like": 0, "summary": "", "emoji": "", "humidity": 0, "wind": 0 },
    "alerts": [{ "event": "", "sender": "" }],
    "daily":  [{ "date": "", "label": "Today", "high": 0, "low": 0,
                 "summary": "", "emoji": "", "pop": 0, "wind": 0 }],   // 7 entries
    "hourly": [{ "ts": 0, "hour": 0, "label": "7 AM", "temp": 0, "pop": 0,
                 "wind": 0, "visibility": 0, "emoji": "" }]
  },
  "commute": {
    "enabled": true, "skipped": "",
    "morning": { "label": "Morning", "window": "7am–9am", "temp": 0, "summary": "", "emoji": "",
                 "pop": 0, "wind": 0, "visibility": 0, "alerts": [""],
                 "drive": { "duration_text": "", "duration_min": 0, "free_flow_min": 0,
                            "in_traffic": true, "distance_text": "", "summary": "" } },
    "evening": { /* same shape */ }
  },

  "calendar": [{ "source": "calendar|tasks", "title": "", "when": "", "date": "",
                 "all_day": false, "location": "", "notes": "" }],
  "calendar_lines": ["Today 5:30 PM — Baseball practice (Sequoyah Park)"],  // back-compat

  "news": [{ "key": "business", "label": "Top Business",
             "items": [{ "title": "", "url": "", "source": "", "published": "" }] }],

  "sports": {
    "pga_top10": [{ "pos": "", "player": "", "score": "", "thru": "" }],
    "headlines": [{ "league": "", "title": "", "url": "" }],
    "team_headlines": [{ "key": "", "label": "", "league": "",
                         "headlines": [{ "title": "", "url": "", "published": "" }] }]
  },

  "stocks": {
    "watch": [{ "symbol": "", "price": 0, "price_display": "", "change": 0,
                "chg_pct": 0, "volume": 0, "as_of": "", "chart_url": "" }],
    "movers_24h": { "gainers": [/* rows */], "losers": [/* rows */] }
  },
  "crypto": {
    "watch": [{ "symbol": "", "name": "", "coin_id": "", "price": 0,
                "price_display": "", "chg_1h": 0, "chg_24h": 0, "chart_url": "" }],
    "movers_24h": { "gainers": [/* rows */], "losers": [/* rows */] }
  },

  "ai_tech": [{ "title": "", "url": "", "source": "", "published": "" }],

  "fitness": {
    "today":    { "label": "Today", "date": "", "focus": "", "detail": "",
                  "scheduled": [{ "title": "", "when": "", "location": "" }] },
    "tomorrow": { /* same shape, or null */ },
    "scheduled": [/* all matched calendar items */], "plan_only": false
  },

  "life_hack":  { "week_key": "", "week_of": "", "title": "", "tip": "", "why": "",
                  "theme": "", "generated_at": "", "is_new": false },
  "motivation": { "text": "", "author": "", "source": "", "url": "" },

  "errors": ["weather: …"]
}
```

## Handy manual functions

- `previewPayload()` — build and log, no sends, no writes.
- `publishDataJson()` — build and write the Drive JSON only.
- `regenerateWeeklyTip()` — force a new life hack for the current week.
- `getLifeHackLog_()` — the running log of past tips.
