/**
 * News sections (unchanged behaviour, kept here so the build is self-contained).
 *   - Top Business
 *   - PE / Partnership Tax / Big Four
 */

function getBusinessNews_() {
  return newsApiSearch_('news_business', CONFIG.NEWS.BUSINESS_QUERY);
}

function getPeTaxBig4News_() {
  return newsApiSearch_('news_petax', CONFIG.NEWS.PE_TAX_QUERY);
}

function newsApiSearch_(cacheKey, query) {
  return cached_(cacheKey, 60 * 60, function () {
    const apiKey = prop_(PROP_KEYS.NEWSAPI, true);
    const from = fmtDate_(addDays_(today_(), -2), 'yyyy-MM-dd');

    const url = 'https://newsapi.org/v2/everything' +
      '?q=' + encodeURIComponent(query) +
      '&from=' + from +
      '&language=' + encodeURIComponent(CONFIG.NEWS.LANGUAGE) +
      '&sortBy=publishedAt' +
      '&pageSize=' + CONFIG.NEWS.COUNT;

    const json = fetchJson_(url, { headers: { 'X-Api-Key': apiKey } });
    const articles = (json && json.articles) || [];

    return articles.map(function (a) {
      return {
        title: plain_(a.title),
        url: a.url,
        source: (a.source && a.source.name) || '',
        published: a.publishedAt || ''
      };
    }).filter(function (a) { return a.title && a.url; });
  }) || [];
}
