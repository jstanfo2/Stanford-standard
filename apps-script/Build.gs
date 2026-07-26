/**
 * Build + publish the daily payload.
 *
 * Entry points:
 *   runDailyBriefing()  — the one to put on a time-driven trigger
 *   publishDataJson()   — build + write the JSON the viewer page reads
 *   previewPayload()    — build only, log the JSON (no sends, no writes)
 *
 * Every section is wrapped so a single failing API degrades that section
 * instead of killing the whole send. Failures land in payload.errors.
 */

function runDailyBriefing() {
  const payload = buildPayload_();
  publishToDrive_(payload);
  sendEmail_(payload);
  sendSms_(payload);
  return payload;
}

function publishDataJson() {
  const payload = buildPayload_();
  publishToDrive_(payload);
  return payload;
}

function previewPayload() {
  const payload = buildPayload_();
  Logger.log(JSON.stringify(payload, null, 2));
  return payload;
}

/* ---------------------------------------------------------------- *
 * Assembly — the nine-section format, in CONFIG.SECTIONS order
 * ---------------------------------------------------------------- */

function buildPayload_() {
  const now = new Date();
  const errors = [];

  function section(name, fn, dflt) {
    try {
      const v = fn();
      return v === null || v === undefined ? dflt : v;
    } catch (e) {
      Logger.log('section %s failed: %s', name, e);
      errors.push(name + ': ' + (e && e.message ? e.message : String(e)));
      return dflt;
    }
  }

  // Fetched first because later sections read from them.
  const weather = section('weather', getWeather_,
    { location: '', current: null, daily: [], hourly: [], source: 'unavailable' });
  const calendar = section('calendar', getCalendar_, { items: [], lines: [] });
  const stocks = section('stocks', getStockWatch_, []);
  const crypto = section('crypto', getCryptoWatch_, []);
  const hack = section('life_hack', getLifeHack_, null);

  return {
    // --- meta -----------------------------------------------------
    date: fmtDate_(now, 'EEEE, MMMM d, yyyy'),
    generated_at: now.toISOString(),
    timezone: CONFIG.TIMEZONE,
    section_order: CONFIG.SECTIONS,
    layout: CONFIG.LAYOUT,

    // --- 1. Devotional (NKJV) -------------------------------------
    devotional: section('devotional', getDevotional_,
      { ref: '', text: '', translation: CONFIG.DEVOTIONAL.VERSION_LABEL, url: '' }),

    // --- 2. Weather / commute -------------------------------------
    weather: weather,
    commute: section('commute', function () { return getCommute_(weather); },
      { enabled: false, skipped: 'error' }),

    // --- 3. Calendar ----------------------------------------------
    calendar: calendar.items,
    calendar_lines: calendar.lines,

    // --- 4. News --------------------------------------------------
    news: section('news', getNews_, []),

    // --- 5. Sports ------------------------------------------------
    sports: {
      pga_top10: CONFIG.SPORTS.SHOW_PGA ? section('pga', getPgaTop10_, []) : [],
      headlines: section('sports_headlines', getGeneralSportsHeadlines_, []),
      team_headlines: section('team_headlines', getTeamHeadlines_, [])
    },

    // --- 6. Stocks (+ watchlist movers) ---------------------------
    stocks: {
      watch: stocks,
      movers_24h: getStockMovers_(stocks)
    },

    // --- 7. Crypto (+ watchlist movers) ---------------------------
    crypto: {
      watch: crypto,
      movers_24h: getCryptoMovers_(crypto)
    },

    // --- 8. AI / tech ---------------------------------------------
    ai_tech: section('ai_tech', getAiTechNews_, []),

    // --- 9. Fitness -----------------------------------------------
    fitness: section('fitness', function () { return getFitness_(calendar.items); },
      { today: null, tomorrow: null, scheduled: [], plan_only: true }),

    // --- standing blocks ------------------------------------------
    life_hack: hack,
    motivation: section('motivation', getMotivationQuote_, null),

    errors: errors
  };
}

/* ---------------------------------------------------------------- *
 * Publish — the JSON the viewer page (Index.html) fetches
 * ---------------------------------------------------------------- */

function publishToDrive_(payload) {
  const fileId = prop_(PROP_KEYS.DATA_FILE_ID);
  const json = JSON.stringify(payload);

  if (fileId) {
    DriveApp.getFileById(fileId).setContent(json);
    return fileId;
  }

  const file = DriveApp.createFile('stanford-standard-data.json', json, MimeType.PLAIN_TEXT);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  setProp_(PROP_KEYS.DATA_FILE_ID, file.getId());

  Logger.log('Created data file %s. Point Index.html DATA_URL at:\n%s',
    file.getId(), 'https://drive.google.com/uc?export=download&id=' + file.getId());
  return file.getId();
}

/* ---------------------------------------------------------------- *
 * Delivery
 * ---------------------------------------------------------------- */

function sendEmail_(payload) {
  const apiKey = prop_(PROP_KEYS.SENDGRID);
  const to = prop_(PROP_KEYS.MAIL_TO);
  const from = prop_(PROP_KEYS.MAIL_FROM);
  if (!apiKey || !to || !from) {
    Logger.log('SendGrid not configured; skipping email.');
    return;
  }

  const res = UrlFetchApp.fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + apiKey },
    payload: JSON.stringify({
      personalizations: [{ to: to.split(',').map(function (a) { return { email: a.trim() }; }) }],
      from: { email: from, name: 'The Stanford Standard' },
      subject: 'The Stanford Standard — ' + payload.date,
      content: [{ type: 'text/html', value: renderEmailHtml_(payload) }]
    })
  });

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    Logger.log('SendGrid %s: %s', code, res.getContentText().slice(0, 400));
  }
}

function sendSms_(payload) {
  const sid = prop_(PROP_KEYS.TWILIO_SID);
  const token = prop_(PROP_KEYS.TWILIO_TOKEN);
  const from = prop_(PROP_KEYS.TWILIO_FROM);
  const to = prop_(PROP_KEYS.TWILIO_TO);
  if (!sid || !token || !from || !to) {
    Logger.log('Twilio not configured; skipping SMS.');
    return;
  }

  const res = UrlFetchApp.fetch(
    'https://api.twilio.com/2010-04-01/Accounts/' + sid + '/Messages.json', {
      method: 'post',
      muteHttpExceptions: true,
      headers: { Authorization: 'Basic ' + Utilities.base64Encode(sid + ':' + token) },
      payload: { From: from, To: to, Body: renderSmsText_(payload) }
    });

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    Logger.log('Twilio %s: %s', code, res.getContentText().slice(0, 400));
  }
}
