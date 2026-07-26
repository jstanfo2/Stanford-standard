/**
 * Verse of the day (YouVersion), unchanged.
 *
 * YouVersion's public VOTD endpoint is unauthenticated but rate-limited and
 * occasionally reshapes its payload, so the parse is defensive and the section
 * degrades to an empty verse rather than failing the build.
 */

function getVerse_() {
  return cached_('verse_' + fmtDate_(today_(), 'yyyy-MM-dd'), 60 * 60 * 12, function () {
    const dayOfYear = Number(fmtDate_(today_(), 'D'));
    const url = 'https://developers.youversionapi.com/1.0/verse_of_the_day/' + dayOfYear +
      '?version_id=' + CONFIG.VERSE.VERSION_ID;

    const token = prop_(PROP_KEYS.YOUVERSION);
    const json = fetchJson_(url, {
      headers: token
        ? { 'X-YouVersion-Developer-Token': token, 'Accept': 'application/json' }
        : { 'Accept': 'application/json' }
    });

    const verse = json && json.verse;
    if (!verse) return { ref: '', text: '', url: '' };

    return {
      ref: (verse.human_reference || (verse.reference && verse.reference.human) || ''),
      text: plain_(verse.text || ''),
      url: verse.url || ''
    };
  }) || { ref: '', text: '', url: '' };
}
