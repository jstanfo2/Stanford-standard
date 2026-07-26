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
 * Assembly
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

  const stocks = section('stocks', getStockWatch_, []);
  const crypto = section('crypto', getCryptoWatch_, []);
  const reminders = section('reminders', getReminders_, { items: [], lines: [] });
  const hack = section('life_hack', getLifeHack_, null);

  return {
    // --- meta -----------------------------------------------------
    date: fmtDate_(now, 'EEEE, MMMM d, yyyy'),
    generated_at: now.toISOString(),
    timezone: CONFIG.TIMEZONE,

    // --- existing sections ---------------------------------------
    verse: section('verse', getVerse_, { ref: '', text: '', url: '' }),
    business_news: section('business_news', getBusinessNews_, []),
    pe_tax_big4: section('pe_tax_big4', getPeTaxBig4News_, []),

    // --- 8. weather: current + 7-day ------------------------------
    weather: section('weather', getWeather_, { location: '', current: null, daily: [] }),

    // --- 1 & 3. stocks + watchlist movers -------------------------
    stock_watch: stocks,
    stock_movers_24h: getStockMovers_(stocks),

    // --- 2 & 3. crypto + watchlist movers -------------------------
    crypto_watch: crypto,
    crypto_movers_24h: getCryptoMovers_(crypto),

    // --- 4. sports ------------------------------------------------
    sports: {
      pga_top10: section('pga', getPgaTop10_, []),
      headlines: section('sports_headlines', getGeneralSportsHeadlines_, []),
      team_headlines: section('team_headlines', getTeamHeadlines_, [])
    },

    // --- 5. reminders (Calendar / Tasks) --------------------------
    reminders: reminders.lines,          // back-compat: string[]
    reminders_detail: reminders.items,   // structured

    // --- 6. life hack (weekly) ------------------------------------
    life_hack: hack ? hack.tip : '',     // back-compat: plain string
    life_hack_detail: hack,

    // --- 7. motivation --------------------------------------------
    motivation: {
      quote: section('motivation', getMotivationQuote_, null)
    },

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
