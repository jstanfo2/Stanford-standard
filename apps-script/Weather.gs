/**
 * Weather — current conditions plus a 7-day forecast.
 *
 * One Call already returns 8 days of `daily` data in a single request, so the
 * 7-day forecast costs no extra API calls; we simply surface days 1-7 instead
 * of only current/today.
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
    return fallback || { location: CONFIG.WEATHER.LABEL, current: null, daily: [], source: 'unavailable' };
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
    '&exclude=minutely,hourly' +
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
    source: 'forecast-2.5'
  };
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
