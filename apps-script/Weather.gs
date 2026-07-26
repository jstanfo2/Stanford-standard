/**
 * Section 2 — Weather / commute.
 *
 * One Call already returns 8 days of `daily` and 48h of `hourly` in a single
 * request, so both the 7-day forecast and the commute-window conditions cost
 * no extra API calls — we just stop excluding `hourly` and surface days 1-7
 * instead of only current/today.
 *
 * One Call 3.0 requires the "One Call by Call" subscription. If the key isn't
 * subscribed (401/403), we fall back to the free /data/2.5/forecast 5-day/3-hour
 * endpoint and aggregate it into daily buckets — that yields 5-6 days rather
 * than 7, and the payload flags which source was used.
 */

function getWeather_() {
  return cached_('weather_payload', CONFIG.WEATHER.CACHE_SECONDS, function () {
    const key = prop_(PROP_KEYS.OPENWEATHER, true);
    const oneCall = owmOneCall_(key);
    if (oneCall) return oneCall;

    Logger.log('One Call unavailable; falling back to 5-day/3-hour forecast.');
    const fallback = owmForecastFallback_(key);
    return fallback || {
      location: CONFIG.WEATHER.LABEL, current: null, daily: [], hourly: [], source: 'unavailable'
    };
  });
}

/* ---------------------------------------------------------------- *
 * One Call 3.0 (preferred)
 * ---------------------------------------------------------------- */

function owmOneCall_(apiKey) {
  const url = 'https://api.openweathermap.org/data/3.0/onecall' +
    '?lat=' + CONFIG.WEATHER.LAT +
    '&lon=' + CONFIG.WEATHER.LON +
    '&units=' + CONFIG.WEATHER.UNITS +
    '&exclude=minutely' +
    '&appid=' + encodeURIComponent(apiKey);

  const json = fetchJson_(url);
  if (!json || !json.daily) return null;

  const days = json.daily.slice(0, CONFIG.WEATHER.DAYS).map(function (d, i) {
    const w = (d.weather && d.weather[0]) || {};
    const date = new Date(d.dt * 1000);
    return {
      date: fmtDate_(date, 'yyyy-MM-dd'),
      label: i === 0 ? 'Today' : fmtDate_(date, 'EEE'),
      day_long: fmtDate_(date, 'EEEE'),
      high: round_(d.temp && d.temp.max, 0),
      low: round_(d.temp && d.temp.min, 0),
      summary: d.summary || w.description || '',
      condition: w.main || '',
      icon: w.icon || '',
      emoji: weatherEmoji_(w.id, w.icon),
      pop: d.pop === undefined ? null : Math.round(d.pop * 100),
      wind: round_(d.wind_speed, 0),
      humidity: d.humidity === undefined ? null : d.humidity,
      sunrise: d.sunrise ? fmtDate_(new Date(d.sunrise * 1000), 'h:mm a') : '',
      sunset: d.sunset ? fmtDate_(new Date(d.sunset * 1000), 'h:mm a') : ''
    };
  });

  const hourly = (json.hourly || []).slice(0, 24).map(function (h) {
    const w = (h.weather && h.weather[0]) || {};
    const date = new Date(h.dt * 1000);
    return {
      ts: h.dt,
      hour: Number(fmtDate_(date, 'H')),
      date: fmtDate_(date, 'yyyy-MM-dd'),
      label: fmtDate_(date, 'h a'),
      temp: round_(h.temp, 0),
      feels_like: round_(h.feels_like, 0),
      summary: w.description || '',
      emoji: weatherEmoji_(w.id, w.icon),
      pop: h.pop === undefined ? null : Math.round(h.pop * 100),
      wind: round_(h.wind_speed, 0),
      visibility: h.visibility === undefined ? null : h.visibility
    };
  });

  const c = json.current || {};
  const cw = (c.weather && c.weather[0]) || {};

  return {
    location: CONFIG.WEATHER.LABEL,
    units: CONFIG.WEATHER.UNITS,
    unit_symbol: CONFIG.WEATHER.UNITS === 'metric' ? '°C' : '°F',
    current: {
      temp: round_(c.temp, 0),
      feels_like: round_(c.feels_like, 0),
      condition: cw.main || '',
      summary: cw.description || '',
      emoji: weatherEmoji_(cw.id, cw.icon),
      humidity: c.humidity === undefined ? null : c.humidity,
      wind: round_(c.wind_speed, 0)
    },
    alerts: (json.alerts || []).slice(0, 2).map(function (a) {
      return { event: a.event || '', sender: a.sender_name || '' };
    }),
    daily: days,
    hourly: hourly,
    source: 'onecall-3.0'
  };
}

/* ---------------------------------------------------------------- *
 * Free-tier fallback: 5-day / 3-hour forecast, bucketed by local day
 * ---------------------------------------------------------------- */

function owmForecastFallback_(apiKey) {
  const base = 'https://api.openweathermap.org/data/2.5';
  const common = '?lat=' + CONFIG.WEATHER.LAT + '&lon=' + CONFIG.WEATHER.LON +
    '&units=' + CONFIG.WEATHER.UNITS + '&appid=' + encodeURIComponent(apiKey);

  const forecast = fetchJson_(base + '/forecast' + common);
  const now = fetchJson_(base + '/weather' + common);
  if (!forecast || !forecast.list) return null;

  const buckets = {};
  const order = [];
  const hourly = [];

  forecast.list.forEach(function (slot) {
    const date = new Date(slot.dt * 1000);
    const key = fmtDate_(date, 'yyyy-MM-dd');
    if (!buckets[key]) {
      buckets[key] = { date: date, highs: [], lows: [], pops: [], winds: [], weather: {} };
      order.push(key);
    }
    const b = buckets[key];
    b.highs.push(slot.main.temp_max);
    b.lows.push(slot.main.temp_min);
    if (slot.pop !== undefined) b.pops.push(slot.pop);
    if (slot.wind) b.winds.push(slot.wind.speed);

    // Weight midday slots when choosing the day's representative condition.
    const hour = Number(fmtDate_(date, 'H'));
    const weight = (hour >= 9 && hour <= 18) ? 2 : 1;
    const w = (slot.weather && slot.weather[0]) || {};
    const id = String(w.id || '');
    if (id) {
      b.weather[id] = b.weather[id] || { count: 0, w: w };
      b.weather[id].count += weight;
    }

    if (hourly.length < 16) {
      hourly.push({
        ts: slot.dt,
        hour: hour,
        date: key,
        label: fmtDate_(date, 'h a'),
        temp: round_(slot.main.temp, 0),
        feels_like: round_(slot.main.feels_like, 0),
        summary: w.description || '',
        emoji: weatherEmoji_(w.id, w.icon),
        pop: slot.pop === undefined ? null : Math.round(slot.pop * 100),
        wind: round_(slot.wind && slot.wind.speed, 0),
        visibility: slot.visibility === undefined ? null : slot.visibility
      });
    }
  });

  const days = order.slice(0, CONFIG.WEATHER.DAYS).map(function (key, i) {
    const b = buckets[key];
    let best = null;
    Object.keys(b.weather).forEach(function (id) {
      if (!best || b.weather[id].count > best.count) best = b.weather[id];
    });
    const w = (best && best.w) || {};

    return {
      date: key,
      label: i === 0 ? 'Today' : fmtDate_(b.date, 'EEE'),
      day_long: fmtDate_(b.date, 'EEEE'),
      high: round_(Math.max.apply(null, b.highs), 0),
      low: round_(Math.min.apply(null, b.lows), 0),
      summary: w.description || '',
      condition: w.main || '',
      icon: w.icon || '',
      emoji: weatherEmoji_(w.id, w.icon),
      pop: b.pops.length ? Math.round(Math.max.apply(null, b.pops) * 100) : null,
      wind: b.winds.length ? round_(Math.max.apply(null, b.winds), 0) : null,
      humidity: null,
      sunrise: '',
      sunset: ''
    };
  });

  const cw = (now && now.weather && now.weather[0]) || {};

  return {
    location: (now && now.name) || CONFIG.WEATHER.LABEL,
    units: CONFIG.WEATHER.UNITS,
    unit_symbol: CONFIG.WEATHER.UNITS === 'metric' ? '°C' : '°F',
    current: now ? {
      temp: round_(now.main.temp, 0),
      feels_like: round_(now.main.feels_like, 0),
      condition: cw.main || '',
      summary: cw.description || '',
      emoji: weatherEmoji_(cw.id, cw.icon),
      humidity: now.main.humidity,
      wind: round_(now.wind && now.wind.speed, 0)
    } : null,
    alerts: [],
    daily: days,
    hourly: hourly,
    source: 'forecast-2.5'
  };
}

/* ---------------------------------------------------------------- *
 * Commute
 * ---------------------------------------------------------------- */

/**
 * Commute outlook for the morning and evening windows: conditions drawn from
 * the hourly data we already fetched, plus drive time from the built-in Apps
 * Script Maps service when a route is configured.
 *
 * @return {{enabled: boolean, skipped: string, morning: Object, evening: Object}}
 */
function getCommute_(weather) {
  if (!CONFIG.COMMUTE.ENABLED) return { enabled: false, skipped: 'disabled' };

  const isWeekend = ['6', '7'].indexOf(fmtDate_(today_(), 'u')) !== -1;
  if (CONFIG.COMMUTE.WEEKDAYS_ONLY && isWeekend) {
    return { enabled: false, skipped: 'weekend' };
  }

  const hourly = (weather && weather.hourly) || [];
  return {
    enabled: true,
    skipped: '',
    morning: commuteLeg_('Morning', CONFIG.COMMUTE.DEPART_HOUR, hourly,
      CONFIG.COMMUTE.ORIGIN, CONFIG.COMMUTE.DESTINATION),
    evening: commuteLeg_('Evening', CONFIG.COMMUTE.RETURN_HOUR, hourly,
      CONFIG.COMMUTE.DESTINATION, CONFIG.COMMUTE.ORIGIN)
  };
}

function commuteLeg_(label, hour, hourly, origin, destination) {
  const slots = hourly.filter(function (h) { return h.hour >= hour && h.hour <= hour + 1; })
    .slice(0, 2);

  const leg = {
    label: label,
    window: hour12_(hour) + '–' + hour12_(hour + 2),
    temp: null, feels_like: null, summary: '', emoji: '',
    pop: null, wind: null, visibility: null,
    alerts: [],
    drive: null
  };

  if (slots.length) {
    const first = slots[0];
    leg.temp = first.temp;
    leg.feels_like = first.feels_like;
    leg.summary = first.summary;
    leg.emoji = first.emoji;
    leg.pop = Math.max.apply(null, slots.map(function (s) { return s.pop === null ? 0 : s.pop; }));
    leg.wind = Math.max.apply(null, slots.map(function (s) { return s.wind === null ? 0 : s.wind; }));
    const vis = slots.map(function (s) { return s.visibility; }).filter(function (v) { return v !== null; });
    leg.visibility = vis.length ? Math.min.apply(null, vis) : null;

    const A = CONFIG.COMMUTE.ALERT;
    if (leg.pop >= A.POP_PCT) leg.alerts.push(leg.pop + '% chance of precipitation');
    if (leg.wind >= A.WIND) leg.alerts.push('wind ' + leg.wind);
    if (leg.visibility !== null && leg.visibility <= A.VISIBILITY_M) leg.alerts.push('low visibility');
    if (leg.temp !== null && leg.temp <= A.LOW_TEMP) leg.alerts.push('near freezing — watch for ice');
    if (leg.temp !== null && leg.temp >= A.HIGH_TEMP) leg.alerts.push('extreme heat');
  }

  leg.drive = driveTime_(origin, destination, hour);
  return leg;
}

/**
 * Drive time via the built-in Maps service — no extra API key. Returns null
 * when no route is configured or the lookup fails (quota, bad address).
 */
function driveTime_(origin, destination, hour) {
  if (!origin || !destination) return null;

  const cacheKey = 'commute_' + Utilities.base64EncodeWebSafe(origin + '|' + destination + '|' + hour);
  return cached_(cacheKey, 60 * 30, function () {
    try {
      const depart = today_();
      depart.setHours(hour, 0, 0, 0);
      // A departure in the past makes the traffic model meaningless.
      if (depart.getTime() < Date.now()) depart.setDate(depart.getDate() + 1);

      const res = Maps.newDirectionFinder()
        .setOrigin(origin)
        .setDestination(destination)
        .setMode(Maps.DirectionFinder.Mode.DRIVING)
        .setDepart(depart)
        .getDirections();

      const route = res && res.routes && res.routes[0];
      const legInfo = route && route.legs && route.legs[0];
      if (!legInfo) return null;

      const traffic = legInfo.duration_in_traffic;
      const base = legInfo.duration;

      return {
        duration_text: (traffic && traffic.text) || (base && base.text) || '',
        duration_min: Math.round(((traffic && traffic.value) || (base && base.value) || 0) / 60),
        free_flow_min: base ? Math.round(base.value / 60) : null,
        in_traffic: !!traffic,
        distance_text: (legInfo.distance && legInfo.distance.text) || '',
        summary: route.summary || ''
      };
    } catch (e) {
      Logger.log('drive time lookup failed: %s', e);
      return null;
    }
  });
}

function hour12_(h) {
  const hh = ((h % 24) + 24) % 24;
  const suffix = hh < 12 ? 'am' : 'pm';
  const display = hh % 12 === 0 ? 12 : hh % 12;
  return display + suffix;
}

/** OpenWeather condition id -> emoji, so the email renders without images. */
function weatherEmoji_(id, icon) {
  const n = Number(id);
  const night = String(icon || '').indexOf('n') !== -1;
  if (!isFinite(n)) return '🌡️';
  if (n >= 200 && n < 300) return '⛈️';
  if (n >= 300 && n < 400) return '🌦️';
  if (n >= 500 && n < 600) return n >= 502 ? '🌧️' : '🌦️';
  if (n >= 600 && n < 700) return '🌨️';
  if (n >= 700 && n < 800) return '🌫️';
  if (n === 800) return night ? '🌙' : '☀️';
  if (n === 801) return night ? '☁️' : '🌤️';
  if (n === 802) return '⛅';
  if (n > 802) return '☁️';
  return '🌡️';
}
