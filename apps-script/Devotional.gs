/**
 * Section 1 — Devotional (NKJV).
 *
 * YouVersion's verse-of-the-day endpoint is rate-limited and occasionally
 * reshapes its payload, so the parse is defensive and the section degrades to
 * an empty verse rather than failing the build.
 */

function getDevotional_() {
  const empty = { ref: '', text: '', translation: CONFIG.DEVOTIONAL.VERSION_LABEL, url: '' };

  return cached_('devotional_' + fmtDate_(today_(), 'yyyy-MM-dd'), 60 * 60 * 12, function () {
    const dayOfYear = Number(fmtDate_(today_(), 'D'));
    const url = 'https://developers.youversionapi.com/1.0/verse_of_the_day/' + dayOfYear +
      '?version_id=' + CONFIG.DEVOTIONAL.VERSION_ID;

    const token = prop_(PROP_KEYS.YOUVERSION);
    const json = fetchJson_(url, {
      headers: token
        ? { 'X-YouVersion-Developer-Token': token, 'Accept': 'application/json' }
        : { 'Accept': 'application/json' }
    });

    const verse = json && json.verse;
    if (!verse) return empty;

    return {
      ref: (verse.human_reference || (verse.reference && verse.reference.human) || ''),
      text: plain_(verse.text || ''),
      translation: CONFIG.DEVOTIONAL.VERSION_LABEL,
      url: verse.url || ''
    };
  }) || empty;
}
