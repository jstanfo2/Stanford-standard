/**
 * Motivation — a text quote pulled from a quote API, shown alongside the
 * section's existing content.
 *
 * Text rather than an image: quote images break in a meaningful share of email
 * clients (blocked remote images, dark-mode inversion, no alt text) and carry
 * licensing exposure we don't want in a daily send.
 *
 * ZenQuotes is tried first, Quotable second, and a small local set is the last
 * resort so the section is never empty.
 */

const LOCAL_QUOTES = [
  { text: 'Whatever you do, work at it with all your heart, as working for the Lord.', author: 'Colossians 3:23' },
  { text: 'It does not matter how slowly you go as long as you do not stop.', author: 'Confucius' },
  { text: 'Discipline equals freedom.', author: 'Jocko Willink' },
  { text: 'The best time to plant a tree was twenty years ago. The second best time is now.', author: 'Chinese Proverb' },
  { text: 'Amateurs sit and wait for inspiration. The rest of us just get up and go to work.', author: 'Stephen King' },
  { text: 'What gets measured gets managed.', author: 'Peter Drucker' },
  { text: 'Compound interest is the eighth wonder of the world.', author: 'Attributed to Albert Einstein' }
];

/** @return {{text, author, source, url}} */
function getMotivationQuote_() {
  const cacheKey = 'quote_' + fmtDate_(today_(), 'yyyy-MM-dd');

  return cached_(cacheKey, CONFIG.MOTIVATION.CACHE_SECONDS, function () {
    for (let i = 0; i < CONFIG.MOTIVATION.PROVIDERS.length; i++) {
      const provider = CONFIG.MOTIVATION.PROVIDERS[i];
      try {
        const q = provider === 'zenquotes' ? zenQuote_()
          : provider === 'quotable' ? quotableQuote_()
            : null;
        if (q && q.text) return q;
      } catch (e) {
        Logger.log('quote provider %s failed: %s', provider, e);
      }
    }
    return localQuote_();
  });
}

function zenQuote_() {
  // /today returns the quote of the day; /random is the alternative.
  const json = fetchJson_('https://zenquotes.io/api/today');
  if (!Array.isArray(json) || !json.length) return null;
  const q = json[0];

  // ZenQuotes returns a rate-limit notice in the same array shape.
  if (!q.q || /too many requests/i.test(q.q)) return null;

  return {
    text: plain_(q.q),
    author: plain_(q.a) || 'Unknown',
    source: 'ZenQuotes',
    url: 'https://zenquotes.io/'
  };
}

function quotableQuote_() {
  const json = fetchJson_('https://api.quotable.io/random?maxLength=180');
  if (!json || !json.content) return null;
  return {
    text: plain_(json.content),
    author: plain_(json.author) || 'Unknown',
    source: 'Quotable',
    url: 'https://quotable.io/'
  };
}

/** Deterministic per-day pick so a fallback day isn't a random reshuffle. */
function localQuote_() {
  const dayIndex = Math.floor(today_().getTime() / 86400000);
  const q = LOCAL_QUOTES[dayIndex % LOCAL_QUOTES.length];
  return { text: q.text, author: q.author, source: 'local', url: '' };
}
