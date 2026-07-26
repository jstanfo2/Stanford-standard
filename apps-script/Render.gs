/**
 * Email + SMS rendering.
 *
 * Sections are emitted in CONFIG.SECTIONS order, so reordering the newsletter
 * is a config change rather than an edit here. Each renderer returns a card's
 * inner HTML; `life_hack` and `motivation` can either stand alone in that
 * order or nest inside one of the nine via CONFIG.LAYOUT.
 *
 * Inline styles only, no remote images — the motivation quote is text for
 * exactly this reason.
 */

const S_ = {
  card: 'background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:16px;margin:12px 0;',
  h2: 'font-size:17px;margin:0 0 8px;color:#111;',
  h3: 'font-size:15px;margin:14px 0 6px;color:#111;',
  p: 'margin:6px 0;color:#222;font-size:14px;line-height:1.5;',
  muted: 'color:#666;font-size:12px;',
  th: 'background:#f6f8fa;text-align:left;border-bottom:1px solid #eee;padding:7px 6px;font-size:13px;',
  td: 'border-bottom:1px solid #eee;padding:7px 6px;font-size:13px;',
  right: 'text-align:right;',
  link: 'color:#1a56db;text-decoration:none;',
  ul: 'margin:6px 0 0 18px;padding:0;'
};

function renderEmailHtml_(d) {
  const nested = { life_hack: '', motivation: '' };
  const layout = d.layout || CONFIG.LAYOUT;

  if (layout.LIFE_HACK_IN && layout.LIFE_HACK_IN !== 'standalone') {
    nested[layout.LIFE_HACK_IN] = (nested[layout.LIFE_HACK_IN] || '') + renderLifeHack_(d);
  }
  if (layout.MOTIVATION_IN && layout.MOTIVATION_IN !== 'standalone') {
    nested[layout.MOTIVATION_IN] = (nested[layout.MOTIVATION_IN] || '') + renderMotivation_(d);
  }

  const order = d.section_order || CONFIG.SECTIONS;
  const cards = order.map(function (key) {
    if (key === 'life_hack' && layout.LIFE_HACK_IN !== 'standalone') return '';
    if (key === 'motivation' && layout.MOTIVATION_IN !== 'standalone') return '';

    const inner = renderSection_(key, d);
    if (!inner) return '';
    const extra = nested[key] || '';
    return '<div style="' + S_.card + '">' + inner + extra + '</div>';
  }).join('');

  return '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;' +
    'background:#fafbfc;padding:12px;"><div style="max-width:640px;margin:0 auto;">' +
    '<div style="' + S_.card + '"><h1 style="font-size:20px;margin:0;">The Stanford Standard</h1>' +
    '<div style="' + S_.muted + '">' + esc_(d.date) + '</div></div>' +
    cards +
    renderErrors_(d) +
    '<p style="' + S_.muted + 'text-align:center;">Generated ' +
    esc_(fmtDate_(new Date(), 'h:mm a')) + '</p>' +
    '</div></div>';
}

function renderSection_(key, d) {
  switch (key) {
    case 'devotional': return renderDevotional_(d);
    case 'weather':    return renderWeather_(d);
    case 'calendar':   return renderCalendar_(d);
    case 'news':       return renderNews_(d);
    case 'sports':     return renderSports_(d);
    case 'stocks':     return renderStocks_(d);
    case 'crypto':     return renderCrypto_(d);
    case 'ai_tech':    return renderAiTech_(d);
    case 'fitness':    return renderFitness_(d);
    case 'life_hack':  return renderLifeHack_(d);
    case 'motivation': return renderMotivation_(d);
    default:
      Logger.log('unknown section key in CONFIG.SECTIONS: %s', key);
      return '';
  }
}

/* ---------------------------------------------------------------- *
 * 1. Devotional
 * ---------------------------------------------------------------- */

function renderDevotional_(d) {
  const v = d.devotional;
  if (!v || !v.text) return '';
  return '<h2 style="' + S_.h2 + '">📖 Devotional</h2>' +
    '<p style="' + S_.p + '">' + esc_(v.text) + '</p>' +
    '<p style="' + S_.muted + '">' + esc_(v.ref) +
    (v.translation ? ' (' + esc_(v.translation) + ')' : '') + '</p>';
}

/* ---------------------------------------------------------------- *
 * 2. Weather / commute
 * ---------------------------------------------------------------- */

function renderWeather_(d) {
  const w = d.weather;
  if (!w || !w.daily || !w.daily.length) return '';
  const u = w.unit_symbol || '°F';

  const head = w.current
    ? '<p style="' + S_.p + '">' + esc_(w.current.emoji) + ' <strong>' + esc_(w.current.temp) + u +
      '</strong> · ' + esc_(w.current.summary) + ' · feels like ' + esc_(w.current.feels_like) + u +
      (w.location ? ' <span style="' + S_.muted + '">' + esc_(w.location) + '</span>' : '') + '</p>'
    : '';

  const cells = w.daily.map(function (day) {
    return '<td style="' + S_.td + 'text-align:center;">' +
      '<div style="font-size:12px;color:#666;">' + esc_(day.label) + '</div>' +
      '<div style="font-size:18px;">' + esc_(day.emoji) + '</div>' +
      '<div style="font-size:13px;font-weight:600;">' + esc_(day.high) + '°</div>' +
      '<div style="font-size:12px;color:#666;">' + esc_(day.low) + '°</div>' +
      (day.pop !== null && day.pop !== undefined
        ? '<div style="font-size:11px;color:#2b6cb0;">' + esc_(day.pop) + '%</div>' : '') +
      '</td>';
  }).join('');

  const alerts = (w.alerts || []).map(function (a) { return a.event; }).filter(Boolean);

  return '<h2 style="' + S_.h2 + '">🌤️ Weather &amp; Commute</h2>' + head +
    (alerts.length ? '<p style="' + S_.p + 'color:#b45309;">⚠️ ' + esc_(alerts.join(' · ')) + '</p>' : '') +
    '<table style="width:100%;border-collapse:collapse;margin-top:6px;"><tr>' + cells + '</tr></table>' +
    renderCommute_(d.commute);
}

function renderCommute_(c) {
  if (!c || !c.enabled) return '';

  function leg(l) {
    if (!l) return '';
    const drive = l.drive
      ? '<strong>' + esc_(l.drive.duration_text) + '</strong>' +
        (l.drive.distance_text ? ' · ' + esc_(l.drive.distance_text) : '') +
        (l.drive.in_traffic && l.drive.free_flow_min !== null &&
         l.drive.duration_min - l.drive.free_flow_min >= 5
          ? ' <span style="color:#b45309;">(+' +
            esc_(l.drive.duration_min - l.drive.free_flow_min) + ' min traffic)</span>'
          : '')
      : '';
    const cond = [l.emoji, l.temp !== null ? l.temp + '°' : '', l.summary]
      .filter(Boolean).join(' ');
    const warn = (l.alerts || []).length
      ? ' <span style="color:#b45309;">⚠️ ' + esc_(l.alerts.join(', ')) + '</span>' : '';

    return '<li style="margin:4px 0;font-size:14px;"><strong>' + esc_(l.label) + '</strong> ' +
      '<span style="' + S_.muted + '">' + esc_(l.window) + '</span> — ' +
      esc_(cond) + (drive ? ' · ' + drive : '') + warn + '</li>';
  }

  const body = leg(c.morning) + leg(c.evening);
  if (!body) return '';
  return '<h3 style="' + S_.h3 + '">🚗 Commute</h3><ul style="' + S_.ul + 'list-style:none;margin-left:0;">' +
    body + '</ul>';
}

/* ---------------------------------------------------------------- *
 * 3. Calendar
 * ---------------------------------------------------------------- */

function renderCalendar_(d) {
  const items = d.calendar || [];
  const body = items.length
    ? items.map(function (r) {
      return '<li style="margin:4px 0;font-size:14px;"><strong>' + esc_(r.when) + '</strong> — ' +
        esc_(r.title) +
        (r.location ? ' <span style="' + S_.muted + '">(' + esc_(r.location) + ')</span>' : '') +
        '</li>';
    }).join('')
    : '<li style="' + S_.muted + '">Nothing on the calendar.</li>';

  return '<h2 style="' + S_.h2 + '">🗓️ Calendar</h2><ul style="' + S_.ul + '">' + body + '</ul>';
}

/* ---------------------------------------------------------------- *
 * 4. News   /   8. AI & tech
 * ---------------------------------------------------------------- */

function renderNews_(d) {
  const feeds = (d.news || []).filter(function (f) { return f.items && f.items.length; });
  if (!feeds.length) return '';

  return '<h2 style="' + S_.h2 + '">📰 News</h2>' + feeds.map(function (f) {
    return '<h3 style="' + S_.h3 + '">' + esc_(f.label) + '</h3><ul style="' + S_.ul + '">' +
      f.items.map(articleLi_).join('') + '</ul>';
  }).join('');
}

function renderAiTech_(d) {
  const items = d.ai_tech || [];
  if (!items.length) return '';
  return '<h2 style="' + S_.h2 + '">🤖 AI &amp; Tech</h2><ul style="' + S_.ul + '">' +
    items.map(articleLi_).join('') + '</ul>';
}

function articleLi_(a) {
  return '<li style="margin:5px 0;font-size:14px;"><a href="' + esc_(a.url) + '" style="' + S_.link +
    '">' + esc_(a.title) + '</a>' +
    (a.source ? ' <span style="' + S_.muted + '">' + esc_(a.source) + '</span>' : '') + '</li>';
}

/* ---------------------------------------------------------------- *
 * 5. Sports
 * ---------------------------------------------------------------- */

function renderSports_(d) {
  const s = d.sports;
  if (!s) return '';
  const parts = [];

  (s.team_headlines || []).forEach(function (t) {
    if (!t.headlines || !t.headlines.length) return;
    parts.push('<h3 style="' + S_.h3 + '">' + esc_(t.label) +
      ' <span style="' + S_.muted + '">' + esc_(t.league) + '</span></h3><ul style="' + S_.ul + '">' +
      t.headlines.map(articleLi_).join('') + '</ul>');
  });

  if (s.headlines && s.headlines.length) {
    parts.push('<h3 style="' + S_.h3 + '">Around the Leagues</h3><ul style="' + S_.ul + '">' +
      s.headlines.map(function (h) {
        return '<li style="margin:4px 0;font-size:14px;"><a href="' + esc_(h.url) + '" style="' +
          S_.link + '">' + esc_(h.title) + '</a>' +
          (h.league ? ' <span style="' + S_.muted + '">' + esc_(h.league) + '</span>' : '') + '</li>';
      }).join('') + '</ul>');
  }

  if (s.pga_top10 && s.pga_top10.length) {
    const rows = s.pga_top10.map(function (r) {
      return '<tr><td style="' + S_.td + '">' + esc_(r.pos) + '</td><td style="' + S_.td + '">' +
        esc_(r.player) + '</td><td style="' + S_.td + '">' + esc_(r.score) + '</td><td style="' +
        S_.td + '">' + esc_(r.thru) + '</td></tr>';
    }).join('');
    parts.push('<h3 style="' + S_.h3 + '">⛳ PGA TOUR — Top 10</h3>' +
      '<table style="width:100%;border-collapse:collapse;"><tr><th style="' + S_.th + '">Pos</th>' +
      '<th style="' + S_.th + '">Player</th><th style="' + S_.th + '">Score</th>' +
      '<th style="' + S_.th + '">Thru</th></tr>' + rows + '</table>');
  }

  if (!parts.length) return '';
  return '<h2 style="' + S_.h2 + '">🏟️ Sports</h2>' + parts.join('');
}

/* ---------------------------------------------------------------- *
 * 6. Stocks   /   7. Crypto
 * ---------------------------------------------------------------- */

function renderStocks_(d) {
  const rows = (d.stocks && d.stocks.watch) || [];
  if (!rows.length) return '';

  const body = rows.map(function (r) {
    return '<tr><td style="' + S_.td + '"><a href="' + esc_(r.chart_url) + '" style="' + S_.link +
      'font-weight:600;">' + esc_(r.symbol) + '</a></td>' +
      '<td style="' + S_.td + S_.right + '">' + esc_(r.price_display) + '</td>' +
      '<td style="' + S_.td + S_.right + colorFor_(r.chg_pct) + '">' + esc_(pct_(r.chg_pct)) + '</td></tr>';
  }).join('');

  return '<h2 style="' + S_.h2 + '">📊 Stocks</h2>' +
    '<table style="width:100%;border-collapse:collapse;">' +
    '<tr><th style="' + S_.th + '">Ticker</th><th style="' + S_.th + S_.right + '">Price</th>' +
    '<th style="' + S_.th + S_.right + '">24h</th></tr>' + body + '</table>' +
    renderMovers_(d.stocks && d.stocks.movers_24h, 'chg_pct');
}

function renderCrypto_(d) {
  const rows = (d.crypto && d.crypto.watch) || [];
  if (!rows.length) return '';

  const body = rows.map(function (r) {
    return '<tr><td style="' + S_.td + '"><a href="' + esc_(r.chart_url) + '" style="' + S_.link +
      'font-weight:600;">' + esc_(r.symbol) + '</a></td>' +
      '<td style="' + S_.td + S_.right + '">' + esc_(r.price_display) + '</td>' +
      '<td style="' + S_.td + S_.right + colorFor_(r.chg_1h) + '">' + esc_(pct_(r.chg_1h)) + '</td>' +
      '<td style="' + S_.td + S_.right + colorFor_(r.chg_24h) + '">' + esc_(pct_(r.chg_24h)) + '</td></tr>';
  }).join('');

  return '<h2 style="' + S_.h2 + '">🪙 Crypto</h2>' +
    '<table style="width:100%;border-collapse:collapse;">' +
    '<tr><th style="' + S_.th + '">Coin</th><th style="' + S_.th + S_.right + '">Price</th>' +
    '<th style="' + S_.th + S_.right + '">1h</th><th style="' + S_.th + S_.right + '">24h</th></tr>' +
    body + '</table>' +
    renderMovers_(d.crypto && d.crypto.movers_24h, 'chg_24h');
}

/** Biggest Movers (24h) — ranked within the watchlist, never market-wide. */
function renderMovers_(movers, field) {
  if (!movers) return '';
  const g = movers.gainers || [];
  const l = movers.losers || [];
  if (!g.length && !l.length) {
    return '<h3 style="' + S_.h3 + '">🚀 Biggest Movers (24h)</h3>' +
      '<p style="' + S_.muted + '">Watchlist was flat — no standout movers.</p>';
  }

  function line(r, arrow) {
    return '<li style="margin:3px 0;font-size:13px;">' + arrow + ' <strong>' + esc_(r.symbol) +
      '</strong> <span style="' + colorFor_(r[field]) + '">' + esc_(pct_(r[field])) + '</span></li>';
  }

  return '<h3 style="' + S_.h3 + '">🚀 Biggest Movers (24h)</h3>' +
    '<ul style="' + S_.ul + 'list-style:none;margin-left:0;">' +
    g.map(function (r) { return line(r, '▲'); }).join('') +
    l.map(function (r) { return line(r, '▼'); }).join('') +
    '</ul>';
}

/* ---------------------------------------------------------------- *
 * 9. Fitness
 * ---------------------------------------------------------------- */

function renderFitness_(d) {
  const f = d.fitness;
  if (!f || !f.today) return '';

  function day(x, isToday) {
    if (!x) return '';
    const sched = (x.scheduled || []).map(function (e) {
      return '<li style="margin:3px 0;font-size:13px;">' + esc_(e.when) + ' — ' + esc_(e.title) +
        (e.location ? ' <span style="' + S_.muted + '">(' + esc_(e.location) + ')</span>' : '') + '</li>';
    }).join('');

    return '<p style="' + S_.p + '"><strong>' + esc_(x.label) + ': ' + esc_(x.focus) + '</strong>' +
      (isToday ? '' : ' <span style="' + S_.muted + '">(preview)</span>') + '</p>' +
      (x.detail ? '<p style="' + S_.muted + '">' + esc_(x.detail) + '</p>' : '') +
      (sched ? '<ul style="' + S_.ul + '">' + sched + '</ul>' : '');
  }

  return '<h2 style="' + S_.h2 + '">💪 Fitness</h2>' +
    day(f.today, true) + day(f.tomorrow, false);
}

/* ---------------------------------------------------------------- *
 * Standing blocks
 * ---------------------------------------------------------------- */

function renderLifeHack_(d) {
  const lh = d.life_hack;
  if (!lh || !lh.tip) return '';
  return '<h2 style="' + S_.h2 + '">🛠️ Life Hack of the Week</h2>' +
    '<p style="' + S_.muted + '">' + esc_(lh.week_of) +
    (lh.theme ? ' · ' + esc_(lh.theme) : '') + '</p>' +
    '<p style="' + S_.p + '"><strong>' + esc_(lh.title) + '</strong></p>' +
    '<p style="' + S_.p + '">' + esc_(lh.tip) + '</p>' +
    (lh.why ? '<p style="' + S_.muted + '">' + esc_(lh.why) + '</p>' : '');
}

function renderMotivation_(d) {
  const q = d.motivation;
  if (!q || !q.text) return '';
  return '<h2 style="' + S_.h2 + '">🔥 Motivation</h2>' +
    '<p style="' + S_.p + 'font-style:italic;">“' + esc_(q.text) + '”</p>' +
    '<p style="' + S_.muted + '">— ' + esc_(q.author) + '</p>';
}

function renderErrors_(d) {
  if (!d.errors || !d.errors.length) return '';
  return '<div style="' + S_.card + 'background:#fff6f6;border-color:#f3c9c9;">' +
    '<h2 style="' + S_.h2 + '">⚠️ Feed issues</h2><ul style="' + S_.ul + '">' +
    d.errors.map(function (e) {
      return '<li style="' + S_.muted + '">' + esc_(e) + '</li>';
    }).join('') + '</ul></div>';
}

function colorFor_(n) {
  if (n === null || n === undefined) return 'color:#666;';
  return n >= 0 ? 'color:#15803d;' : 'color:#b91c1c;';
}

/* ---------------------------------------------------------------- *
 * SMS digest
 * ---------------------------------------------------------------- */

function renderSmsText_(d) {
  const lines = ['Stanford Standard — ' + fmtDate_(new Date(), 'MMM d')];

  const w = d.weather;
  if (w && w.current && w.daily && w.daily.length) {
    const t = w.daily[0];
    lines.push('Wx: ' + w.current.temp + '° now, ' + t.high + '/' + t.low +
      (t.pop ? ' ' + t.pop + '% rain' : ''));
  }

  const c = d.commute;
  if (c && c.enabled && c.morning) {
    const drive = c.morning.drive ? c.morning.drive.duration_text : '';
    const warn = (c.morning.alerts || [])[0];
    if (drive || warn) {
      lines.push('Commute: ' + [drive, warn].filter(Boolean).join(' · '));
    }
  }

  function top(m, field) {
    if (!m) return '';
    const g = (m.gainers || [])[0];
    const l = (m.losers || [])[0];
    const bits = [];
    if (g) bits.push(g.symbol + ' ' + pct_(g[field]));
    if (l) bits.push(l.symbol + ' ' + pct_(l[field]));
    return bits.join(', ');
  }
  const sb = top(d.stocks && d.stocks.movers_24h, 'chg_pct');
  const cb = top(d.crypto && d.crypto.movers_24h, 'chg_24h');
  if (sb) lines.push('Stocks: ' + sb);
  if (cb) lines.push('Crypto: ' + cb);

  const todayItems = (d.calendar || []).filter(function (x) {
    return String(x.when).indexOf('Today') === 0;
  });
  if (todayItems.length) {
    lines.push('Today: ' + todayItems.slice(0, 3).map(function (x) { return x.title; }).join('; '));
  }

  if (d.fitness && d.fitness.today && d.fitness.today.focus) {
    lines.push('Fitness: ' + d.fitness.today.focus);
  }
  if (d.life_hack && d.life_hack.title) lines.push('Tip: ' + d.life_hack.title);

  return lines.join('\n').slice(0, 1500);
}
