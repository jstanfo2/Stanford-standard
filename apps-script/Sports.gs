/**
 * Sports section.
 *
 * Preserves the existing PGA TOUR top 10 and general headlines, and adds 1-2
 * team-specific headlines each for the Atlanta Braves (MLB), Tennessee
 * Volunteers (NCAA), and Tennessee Titans (NFL), pulled from ESPN filtered by
 * team id.
 */

const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports';

/**
 * @return {Array<Object>} [{key, label, league, headlines: [{title, url, published, description}]}]
 */
function getTeamHeadlines_() {
  return CONFIG.SPORTS.TEAMS.map(function (team) {
    let items = [];
    try {
      items = espnTeamNews_(team);
    } catch (e) {
      Logger.log('team headlines failed for %s: %s', team.label, e);
    }
    return {
      key: team.key,
      label: team.label,
      league: team.league,
      headlines: items.slice(0, CONFIG.SPORTS.HEADLINES_PER_TEAM)
    };
  });
}

/** General (non-team) league headlines, unchanged in spirit from before. */
function getGeneralSportsHeadlines_() {
  const out = [];
  CONFIG.SPORTS.GENERAL_FEEDS.forEach(function (feed) {
    const items = espnNews_(feed.sportPath, null);
    items.slice(0, CONFIG.SPORTS.GENERAL_HEADLINES).forEach(function (it) {
      out.push(Object.assign({ league: feed.label }, it));
    });
  });
  return out;
}

/* ---------------------------------------------------------------- *
 * ESPN
 * ---------------------------------------------------------------- */

function espnTeamNews_(team) {
  const teamId = espnTeamId_(team);
  let items = teamId ? espnNews_(team.sportPath, teamId) : [];

  // The team-scoped feed is usually already filtered, but it occasionally
  // returns league-wide wire copy. Prefer stories that actually name the team,
  // and only fall back to the unfiltered list if that leaves us with nothing.
  const named = items.filter(function (it) { return mentionsTeam_(it, team); });
  if (named.length) items = named;

  if (!items.length) {
    // Last resort: league feed filtered by name.
    items = espnNews_(team.sportPath, null).filter(function (it) {
      return mentionsTeam_(it, team);
    });
  }
  return items;
}

function espnNews_(sportPath, teamId) {
  const cacheKey = 'espn_news_' + sportPath.replace(/\W+/g, '_') + '_' + (teamId || 'all');
  return cached_(cacheKey, CONFIG.SPORTS.NEWS_CACHE_SECONDS, function () {
    let url = ESPN_SITE + '/' + sportPath + '/news?limit=20';
    if (teamId) url += '&team=' + encodeURIComponent(teamId);

    const json = fetchJson_(url);
    const articles = (json && json.articles) || [];

    return articles.map(function (a) {
      return {
        title: plain_(a.headline || a.title || ''),
        description: plain_(a.description || ''),
        url: espnLink_(a),
        published: a.published || a.lastModified || ''
      };
    }).filter(function (a) { return a.title && a.url; });
  }) || [];
}

function espnLink_(article) {
  const links = article.links || {};
  if (links.web && links.web.href) return links.web.href;
  if (links.mobile && links.mobile.href) return links.mobile.href;
  if (links.api && links.api.news && links.api.news.href) return links.api.news.href;
  return 'https://www.espn.com/';
}

function mentionsTeam_(item, team) {
  const hay = (item.title + ' ' + item.description).toLowerCase();
  return team.matchNames.some(function (n) { return hay.indexOf(n.toLowerCase()) !== -1; });
}

/**
 * Configured team id, verified against ESPN's /teams index. If the configured
 * id doesn't exist (renumbering, typo), look the team up by name and cache it.
 */
function espnTeamId_(team) {
  const cacheKey = 'espn_teamid_' + team.key;
  return cached_(cacheKey, 60 * 60 * 24 * 7, function () {
    const list = fetchJson_(ESPN_SITE + '/' + team.sportPath + '/teams?limit=1000');
    const groups = (list && list.sports && list.sports[0] &&
      list.sports[0].leagues && list.sports[0].leagues[0] &&
      list.sports[0].leagues[0].teams) || [];

    let byName = '';
    for (let i = 0; i < groups.length; i++) {
      const t = (groups[i] && groups[i].team) || {};
      if (String(t.id) === String(team.teamId)) return String(t.id);
      const label = String(t.displayName || t.name || '');
      if (!byName && team.matchNames.some(function (n) {
        return label.toLowerCase().indexOf(n.toLowerCase()) !== -1;
      })) {
        byName = String(t.id);
      }
    }

    if (byName) {
      Logger.log('ESPN id for %s resolved by name to %s (config had %s).',
        team.label, byName, team.teamId);
      return byName;
    }
    // The index call failed; trust the configured id rather than dropping the team.
    return String(team.teamId);
  }) || String(team.teamId);
}

/* ---------------------------------------------------------------- *
 * PGA — unchanged behaviour, kept here so the section is self-contained
 * ---------------------------------------------------------------- */

function getPgaTop10_() {
  return cached_('espn_pga_top10', 60 * 20, function () {
    const json = fetchJson_(ESPN_SITE + '/golf/pga/scoreboard');
    const events = (json && json.events) || [];
    if (!events.length) return [];

    const comp = (events[0].competitions && events[0].competitions[0]) || {};
    const players = comp.competitors || [];

    return players.slice(0, 10).map(function (p) {
      const athlete = p.athlete || {};
      return {
        pos: p.status && p.status.position ? (p.status.position.displayName || '') : (p.order || ''),
        player: athlete.displayName || athlete.shortName || '',
        score: p.score !== undefined ? String(p.score) : (p.statistics && p.statistics[0] ? p.statistics[0].displayValue : ''),
        thru: p.status ? (p.status.displayThru || p.status.thru || '') : ''
      };
    }).filter(function (r) { return r.player; });
  }) || [];
}
