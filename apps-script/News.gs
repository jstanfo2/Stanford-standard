/**
 * Section 4 — News, and Section 8 — AI / tech.
 *
 * Both are NewsAPI `/v2/everything` queries; they live in one file because
 * they share the fetch, dedupe, and ranking helpers.
 */

/** @return {Array<{key, label, items}>} one entry per configured news feed. */
function getNews_() {
  return CONFIG.NEWS.FEEDS.map(function (feed) {
    return {
      key: feed.key,
      label: feed.label,
      items: newsApiSearch_('news_' + feed.key, feed.query, CONFIG.NEWS.COUNT)
    };
  });
}

/** Section 8 — AI / tech headlines, preferred outlets first. */
function getAiTechNews_() {
  const items = newsApiSearch_('news_ai_tech', CONFIG.AI_TECH.QUERY, CONFIG.AI_TECH.COUNT * 4);
  if (!items.length) return [];

  const rank = {};
  CONFIG.AI_TECH.PREFERRED_SOURCES.forEach(function (s, i) { rank[s.toLowerCase()] = i; });

  // Stable sort: preferred outlets first (in listed order), everything else
  // after in the order NewsAPI returned it (already newest-first).
  return items
    .map(function (a, i) {
      const r = rank[String(a.source || '').toLowerCase()];
      return { a: a, pref: r === undefined ? 999 : r, i: i };
    })
    .sort(function (x, y) { return x.pref === y.pref ? x.i - y.i : x.pref - y.pref; })
    .map(function (x) { return x.a; })
    .slice(0, CONFIG.AI_TECH.COUNT);
}

/* ---------------------------------------------------------------- *
 * NewsAPI
 * ---------------------------------------------------------------- */

function newsApiSearch_(cacheKey, query, pageSize) {
  return cached_(cacheKey, 60 * 60, function () {
    const apiKey = prop_(PROP_KEYS.NEWSAPI, true);
    const from = fmtDate_(addDays_(today_(), -2), 'yyyy-MM-dd');

    const url = 'https://newsapi.org/v2/everything' +
      '?q=' + encodeURIComponent(query) +
      '&from=' + from +
      '&language=' + encodeURIComponent(CONFIG.NEWS.LANGUAGE) +
      '&sortBy=publishedAt' +
      '&pageSize=' + Math.min(pageSize, 100);

    const json = fetchJson_(url, { headers: { 'X-Api-Key': apiKey } });
    const articles = (json && json.articles) || [];

    const seen = {};
    return articles.map(function (a) {
      return {
        title: plain_(a.title),
        url: a.url,
        source: (a.source && a.source.name) || '',
        published: a.publishedAt || ''
      };
    }).filter(function (a) {
      if (!a.title || !a.url) return false;
      // The same wire story shows up under several outlets; keep the first.
      const k = a.title.toLowerCase().slice(0, 80);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }) || [];
}
