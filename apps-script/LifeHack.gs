/**
 * Life Hack / Tip — weekly cadence.
 *
 * One tip is generated per week by the Claude API and served unchanged in
 * every day's send within that week. It rotates on CONFIG.LIFE_HACK.ROTATION_DAY.
 * A running log of past tips is kept in Script Properties and passed to Claude
 * so it doesn't repeat itself.
 */

/**
 * @return {{title, tip, why, week_of, week_key, generated_at, is_new}}
 */
function getLifeHack_() {
  const key = currentWeekKey_();
  const current = readJsonProp_(PROP_KEYS.LIFE_HACK_CURRENT, null);

  if (current && current.week_key === key) {
    return Object.assign({}, current, { is_new: false });
  }

  // A new week. Lock so two triggers firing together can't both spend a call.
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    // Another execution is generating it — serve last week's rather than fail.
    return current
      ? Object.assign({}, current, { is_new: false })
      : fallbackHack_(key);
  }

  try {
    const recheck = readJsonProp_(PROP_KEYS.LIFE_HACK_CURRENT, null);
    if (recheck && recheck.week_key === key) {
      return Object.assign({}, recheck, { is_new: false });
    }

    const log = readJsonProp_(PROP_KEYS.LIFE_HACK_LOG, []);
    let generated = null;
    try {
      generated = generateWeeklyTip_(log, key);
    } catch (e) {
      Logger.log('weekly tip generation failed: %s', e);
    }

    if (!generated) {
      // Keep serving the previous week rather than showing an empty section.
      return current
        ? Object.assign({}, current, { is_new: false })
        : fallbackHack_(key);
    }

    const record = {
      week_key: key,
      week_of: weekOfLabel_(key),
      title: generated.title,
      tip: generated.tip,
      why: generated.why || '',
      theme: generated.theme || '',
      generated_at: new Date().toISOString()
    };

    setProp_(PROP_KEYS.LIFE_HACK_CURRENT, JSON.stringify(record));

    log.unshift({ week_key: key, title: record.title, tip: record.tip, theme: record.theme });
    setProp_(PROP_KEYS.LIFE_HACK_LOG,
      JSON.stringify(log.slice(0, CONFIG.LIFE_HACK.LOG_SIZE)));

    return Object.assign({}, record, { is_new: true });
  } finally {
    lock.releaseLock();
  }
}

/** Past tips, newest first — handy for a "previously" list or an audit. */
function getLifeHackLog_() {
  return readJsonProp_(PROP_KEYS.LIFE_HACK_LOG, []);
}

/* ---------------------------------------------------------------- *
 * Week keying
 * ---------------------------------------------------------------- */

/** Key for the week containing `date`, anchored on the rotation day. */
function weekKeyFor_(date) {
  // 'u' is ISO day-of-week 1..7 (Mon..Sun); %7 maps it to 0=Sun..6=Sat.
  const dow = Number(fmtDate_(date, 'u')) % 7;
  const back = (dow - CONFIG.LIFE_HACK.ROTATION_DAY + 7) % 7;
  return fmtDate_(addDays_(date, -back), 'yyyy-MM-dd');
}

function currentWeekKey_() {
  return weekKeyFor_(today_());
}

function weekOfLabel_(weekKey) {
  const parts = weekKey.split('-');
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return 'Week of ' + fmtDate_(d, 'MMM d, yyyy');
}

/* ---------------------------------------------------------------- *
 * Claude API
 * ---------------------------------------------------------------- */

function generateWeeklyTip_(log, weekKey) {
  const apiKey = prop_(PROP_KEYS.ANTHROPIC, true);

  const past = (log || []).slice(0, 40).map(function (e, i) {
    return (i + 1) + '. ' + e.title + (e.theme ? ' [' + e.theme + ']' : '');
  }).join('\n') || '(none yet — this is the first week)';

  // Nudge toward a different theme than the last few weeks used.
  const recentThemes = {};
  (log || []).slice(0, 4).forEach(function (e) { if (e.theme) recentThemes[e.theme] = true; });
  const suggested = CONFIG.LIFE_HACK.THEMES.filter(function (t) { return !recentThemes[t]; });
  const themePool = (suggested.length ? suggested : CONFIG.LIFE_HACK.THEMES).join(', ');

  const system =
    'You write the weekly "Life Hack" for The Stanford Standard, a personal daily ' +
    'briefing newsletter. The reader is a working professional with a family, ' +
    'interested in finance, tax, technology, and practical systems.\n\n' +
    'Write one concrete, actionable tip that can be acted on this week. Be specific ' +
    'and practical — name the actual steps, tool, or number. No filler, no ' +
    'motivational framing, no "did you know". Avoid anything that reads as generic ' +
    'advice the reader has heard a hundred times.';

  const user =
    'Generate this week\'s tip (' + weekOfLabel_(weekKey) + ').\n\n' +
    'Pick a theme from: ' + themePool + '.\n\n' +
    'Do not repeat or closely restate any of these previous tips:\n' + past + '\n\n' +
    'Return: a short title (under 8 words), the tip itself (2-4 sentences), and one ' +
    'sentence on why it is worth doing.';

  const payload = {
    model: CONFIG.LIFE_HACK.MODEL,
    max_tokens: CONFIG.LIFE_HACK.MAX_TOKENS,
    system: system,
    messages: [{ role: 'user', content: user }],
    output_config: {
      effort: 'low',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            tip: { type: 'string' },
            why: { type: 'string' },
            theme: { type: 'string' }
          },
          required: ['title', 'tip', 'why', 'theme'],
          additionalProperties: false
        }
      }
    }
  };

  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    payload: JSON.stringify(payload)
  });

  const code = res.getResponseCode();
  const body = res.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('Claude API ' + code + ': ' + body.slice(0, 400));
  }

  const json = JSON.parse(body);
  if (json.stop_reason === 'refusal') {
    throw new Error('Claude declined the request: ' +
      (json.stop_details ? json.stop_details.category : 'unknown'));
  }

  const textBlock = (json.content || []).filter(function (b) { return b.type === 'text'; })[0];
  if (!textBlock || !textBlock.text) throw new Error('Claude returned no text block');

  const parsed = JSON.parse(textBlock.text);
  if (!parsed.title || !parsed.tip) throw new Error('Claude returned an incomplete tip');
  return parsed;
}

/* ---------------------------------------------------------------- *
 * Helpers
 * ---------------------------------------------------------------- */

function readJsonProp_(key, dflt) {
  const raw = prop_(key);
  if (!raw) return dflt;
  try { return JSON.parse(raw); } catch (e) { return dflt; }
}

function fallbackHack_(weekKey) {
  return {
    week_key: weekKey,
    week_of: weekOfLabel_(weekKey),
    title: 'Tip unavailable this week',
    tip: 'The weekly tip could not be generated. It will refresh on the next run.',
    why: '',
    theme: '',
    generated_at: new Date().toISOString(),
    is_new: false
  };
}

/**
 * Manual override — force a fresh tip for the current week (e.g. after a bad
 * generation). Run from the Apps Script editor.
 */
function regenerateWeeklyTip() {
  PropertiesService.getScriptProperties().deleteProperty(PROP_KEYS.LIFE_HACK_CURRENT);
  const hack = getLifeHack_();
  Logger.log('New tip: %s — %s', hack.title, hack.tip);
  return hack;
}
