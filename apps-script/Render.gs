/**
 * Email + SMS rendering.
 *
 * Mirrors the section order and card format of the viewer page. Inline styles
 * only, no remote images — the motivation quote is text for exactly this reason.
 */

function renderEmailHtml_(d) {
  const S = {
    card: 'background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:16px;margin:12px 0;',
    h2: 'font-size:17px;margin:0 0 8px;color:#111;',
    p: 'margin:6px 0;color:#222;font-size:14px;line-height:1.5;',
    muted: 'color:#666;font-size:12px;',
    th: 'background:#f6f8fa;text-align:left;border-bottom:1px solid #eee;padding:7px 6px;font-size:13px;',
    td: 'border-bottom:1px solid #eee;padding:7px 6px;font-size:13px;',
    right: 'text-align:right;'
  };

  const parts = [];
  parts.push('<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;' +
    'background:#fafbfc;padding:12px;">');
  parts.push('<div style="max-width:640px;margin:0 auto;">');
  parts.push('<div style="' + S.card + '"><h1 style="font-size:20px;margin:0;">The Stanford Standard</h1>' +
    '<div style="' + S.muted + '">' + esc_(d.date) + '</div></div>');

  // Verse
  if (d.verse && d.verse.text) {
    parts.push('<div style="' + S.card + '"><h2 style="' + S.h2 + '">📖 Verse</h2><p style="' + S.p + '">' +
      '<strong>' + esc_(d.verse.ref) + '</strong> — ' + esc_(d.verse.text) + '</p></div>');
  }

  // Weather — 7 day
  parts.push(renderWeatherHtml_(d.weather, S));

  // Motivation
  const q = d.motivation && d.motivation.quote;
  if (q && q.text) {
    parts.push('<div style="' + S.card + '"><h2 style="' + S.h2 + '">🔥 Motivation</h2>' +
      '<p style="' + S.p + 'font-style:italic;">“' + esc_(q.text) + '”</p>' +
      '<p style="' + S.muted + '">— ' + esc_(q.author) + '</p></div>');
  }

  // News
  parts.push(renderLinkListHtml_('📈 Top Business', d.business_news, S));
  parts.push(renderLinkListHtml_('🏢 PE / Partnership Tax / Big Four', d.pe_tax_big4, S));

  // Stocks
  parts.push(renderStocksHtml_(d, S));

  // Crypto
  parts.push(renderCryptoHtml_(d, S));

  // Sports
  parts.push(renderSportsHtml_(d.sports, S));

  // Reminders
  const rem = (d.reminders_detail && d.reminders_detail.length)
    ? d.reminders_detail.map(function (r) {
      return '<li style="margin:4px 0;font-size:14px;"><strong>' + esc_(r.when) + '</strong> — ' +
        esc_(r.title) + (r.location ? ' <span style="' + S.muted + '">(' + esc_(r.location) + ')</span>' : '') +
        '</li>';
    }).join('')
    : (d.reminders || []).map(function (r) {
      return '<li style="margin:4px 0;font-size:14px;">' + esc_(r) + '</li>';
    }).join('');
  parts.push('<div style="' + S.card + '"><h2 style="' + S.h2 + '">🗓️ Reminders</h2><ul style="margin:6px 0 0 18px;padding:0;">' +
    (rem || '<li style="' + S.muted + '">Nothing on the calendar.</li>') + '</ul></div>');

  // Life hack — weekly
  const lh = d.life_hack_detail;
  if (lh && lh.tip) {
    parts.push('<div style="' + S.card + '"><h2 style="' + S.h2 + '">🛠️ Life Hack of the Week</h2>' +
      '<p style="' + S.muted + '">' + esc_(lh.week_of) + (lh.theme ? ' · ' + esc_(lh.theme) : '') + '</p>' +
      '<p style="' + S.p + '"><strong>' + esc_(lh.title) + '</strong></p>' +
      '<p style="' + S.p + '">' + esc_(lh.tip) + '</p>' +
      (lh.why ? '<p style="' + S.muted + '">' + esc_(lh.why) + '</p>' : '') +
      '</div>');
  }

  parts.push('<p style="' + S.muted + 'text-align:center;">Generated ' +
    esc_(fmtDate_(new Date(), 'h:mm a')) + ' ' + esc_(d.timezone || '') + '</p>');
  parts.push('</div></div>');
  return parts.join('');
}

function renderWeatherHtml_(w, S) {
  if (!w || !w.daily || !w.daily.length) return '';
  const u = w.unit_symbol || '°F';

  const head = w.current
    ? '<p style="' + S.p + '">' + esc_(w.current.emoji) + ' <strong>' + esc_(w.current.temp) + u +
      '</strong> · ' + esc_(w.current.summary) + ' · feels like ' + esc_(w.current.feels_like) + u +
      (w.location ? ' <span style="' + S.muted + '">' + esc_(w.location) + '</span>' : '') + '</p>'
    : '';

  const cells = w.daily.map(function (day) {
    return '<td style="' + S.td + 'text-align:center;white-space:nowrap;">' +
      '<div style="font-size:12px;color:#666;">' + esc_(day.label) + '</div>' +
      '<div style="font-size:18px;">' + esc_(day.emoji) + '</div>' +
      '<div style="font-size:13px;"><strong>' + esc_(day.high) + '°</strong> ' +
      '<span style="color:#666;">' + esc_(day.low) + '°</span></div>' +
      (day.pop !== null && day.pop !== undefined
        ? '<div style="font-size:11px;color:#2b6cb0;">' + esc_(day.pop) + '%</div>' : '') +
      '</td>';
  }).join('');

  return '<div style="' + S.card + '"><h2 style="' + S.h2 + '">🌤️ Weather — 7 Day</h2>' + head +
    '<table style="width:100%;border-collapse:collapse;margin-top:6px;"><tr>' + cells + '</tr></table></div>';
}

function renderLinkListHtml_(title, items, S) {
  if (!items || !items.length) return '';
  const lis = items.map(function (a) {
    return '<li style="margin:5px 0;font-size:14px;"><a href="' + esc_(a.url) +
      '" style="color:#1a56db;text-decoration:none;">' + esc_(a.title) + '</a>' +
      (a.source ? ' <span style="' + S.muted + '">' + esc_(a.source) + '</span>' : '') + '</li>';
  }).join('');
  return '<div style="' + S.card + '"><h2 style="' + S.h2 + '">' + title +
    '</h2><ul style="margin:6px 0 0 18px;padding:0;">' + lis + '</ul></div>';
}

function renderStocksHtml_(d, S) {
  const rows = d.stock_watch || [];
  if (!rows.length) return '';

  const body = rows.map(function (r) {
    return '<tr><td style="' + S.td + '"><a href="' + esc_(r.chart_url) +
      '" style="color:#1a56db;text-decoration:none;font-weight:600;">' + esc_(r.symbol) + '</a></td>' +
      '<td style="' + S.td + S.right + '">' + esc_(r.price_display) + '</td>' +
      '<td style="' + S.td + S.right + colorFor_(r.chg_pct) + '">' + esc_(pct_(r.chg_pct)) + '</td></tr>';
  }).join('');

  return '<div style="' + S.card + '"><h2 style="' + S.h2 + '">📊 Stock Watch</h2>' +
    '<table style="width:100%;border-collapse:collapse;">' +
    '<tr><th style="' + S.th + '">Ticker</th><th style="' + S.th + S.right + '">Price</th>' +
    '<th style="' + S.th + S.right + '">24h</th></tr>' + body + '</table>' +
    renderMoversHtml_('🚀 Biggest Movers (24h)', d.stock_movers_24h, 'chg_pct', S) + '</div>';
}

function renderCryptoHtml_(d, S) {
  const rows = d.crypto_watch || [];
  if (!rows.length) return '';

  const body = rows.map(function (r) {
    return '<tr><td style="' + S.td + '"><a href="' + esc_(r.chart_url) +
      '" style="color:#1a56db;text-decoration:none;font-weight:600;">' + esc_(r.symbol) + '</a></td>' +
      '<td style="' + S.td + S.right + '">' + esc_(r.price_display) + '</td>' +
      '<td style="' + S.td + S.right + colorFor_(r.chg_1h) + '">' + esc_(pct_(r.chg_1h)) + '</td>' +
      '<td style="' + S.td + S.right + colorFor_(r.chg_24h) + '">' + esc_(pct_(r.chg_24h)) + '</td></tr>';
  }).join('');

  return '<div style="' + S.card + '"><h2 style="' + S.h2 + '">🪙 Crypto Watch</h2>' +
    '<table style="width:100%;border-collapse:collapse;">' +
    '<tr><th style="' + S.th + '">Coin</th><th style="' + S.th + S.right + '">Price</th>' +
    '<th style="' + S.th + S.right + '">1h</th><th style="' + S.th + S.right + '">24h</th></tr>' +
    body + '</table>' +
    renderMoversHtml_('🚀 Biggest Movers (24h)', d.crypto_movers_24h, 'chg_24h', S) + '</div>';
}

function renderMoversHtml_(title, movers, field, S) {
  if (!movers) return '';
  const g = movers.gainers || [];
  const l = movers.losers || [];
  if (!g.length && !l.length) return '';

  function line(r, arrow) {
    return '<li style="margin:3px 0;font-size:13px;">' + arrow + ' <strong>' + esc_(r.symbol) +
      '</strong> <span style="' + colorFor_(r[field]) + '">' + esc_(pct_(r[field])) + '</span></li>';
  }

  return '<h2 style="' + S.h2 + 'margin-top:14px;font-size:15px;">' + title + '</h2>' +
    '<ul style="margin:4px 0 0 18px;padding:0;list-style:none;">' +
    g.map(function (r) { return line(r, '▲'); }).join('') +
    l.map(function (r) { return line(r, '▼'); }).join('') +
    '</ul>';
}

function renderSportsHtml_(s, S) {
  if (!s) return '';
  const parts = [];

  if (s.pga_top10 && s.pga_top10.length) {
    const rows = s.pga_top10.map(function (r) {
      return '<tr><td style="' + S.td + '">' + esc_(r.pos) + '</td><td style="' + S.td + '">' +
        esc_(r.player) + '</td><td style="' + S.td + '">' + esc_(r.score) + '</td><td style="' +
        S.td + '">' + esc_(r.thru) + '</td></tr>';
    }).join('');
    parts.push('<h2 style="' + S.h2 + 'font-size:15px;">⛳ PGA TOUR — Top 10</h2>' +
      '<table style="width:100%;border-collapse:collapse;"><tr><th style="' + S.th + '">Pos</th>' +
      '<th style="' + S.th + '">Player</th><th style="' + S.th + '">Score</th>' +
      '<th style="' + S.th + '">Thru</th></tr>' + rows + '</table>');
  }

  (s.team_headlines || []).forEach(function (t) {
    if (!t.headlines || !t.headlines.length) return;
    const lis = t.headlines.map(function (h) {
      return '<li style="margin:4px 0;font-size:14px;"><a href="' + esc_(h.url) +
        '" style="color:#1a56db;text-decoration:none;">' + esc_(h.title) + '</a></li>';
    }).join('');
    parts.push('<h2 style="' + S.h2 + 'font-size:15px;margin-top:14px;">' + esc_(t.label) +
      ' <span style="' + S.muted + '">' + esc_(t.league) + '</span></h2>' +
      '<ul style="margin:4px 0 0 18px;padding:0;">' + lis + '</ul>');
  });

  if (s.headlines && s.headlines.length) {
    const lis = s.headlines.map(function (h) {
      return '<li style="margin:4px 0;font-size:14px;"><a href="' + esc_(h.url) +
        '" style="color:#1a56db;text-decoration:none;">' + esc_(h.title) + '</a>' +
        (h.league ? ' <span style="' + S.muted + '">' + esc_(h.league) + '</span>' : '') + '</li>';
    }).join('');
    parts.push('<h2 style="' + S.h2 + 'font-size:15px;margin-top:14px;">Around the Leagues</h2>' +
      '<ul style="margin:4px 0 0 18px;padding:0;">' + lis + '</ul>');
  }

  if (!parts.length) return '';
  return '<div style="' + S.card + '"><h2 style="' + S.h2 + '">🏟️ Sports</h2>' + parts.join('') + '</div>';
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

  const sm = d.stock_movers_24h || {};
  const cm = d.crypto_movers_24h || {};
  function top(m) {
    const g = (m.gainers || [])[0];
    const l = (m.losers || [])[0];
    const bits = [];
    if (g) bits.push(g.symbol + ' ' + pct_(g.chg_pct !== undefined ? g.chg_pct : g.chg_24h));
    if (l) bits.push(l.symbol + ' ' + pct_(l.chg_pct !== undefined ? l.chg_pct : l.chg_24h));
    return bits.join(', ');
  }
  const stockBits = top(sm);
  const cryptoBits = top(cm);
  if (stockBits) lines.push('Stocks: ' + stockBits);
  if (cryptoBits) lines.push('Crypto: ' + cryptoBits);

  const r = (d.reminders_detail || []).filter(function (x) { return x.when.indexOf('Today') === 0; });
  if (r.length) {
    lines.push('Today: ' + r.slice(0, 3).map(function (x) { return x.title; }).join('; '));
  }

  const lh = d.life_hack_detail;
  if (lh && lh.title) lines.push('Tip: ' + lh.title);

  return lines.join('\n').slice(0, 1500);
}
