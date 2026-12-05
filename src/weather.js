// Open-Meteo weather, geocoding, and hemisphere-aware season resolver (zero API key)

export const VALID_WEATHER_CONDITIONS = ['clear', 'cloudy', 'rain', 'snow'];
export const VALID_SEASONS = ['spring', 'summer', 'autumn', 'winter'];

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57, // Drizzle & freezing drizzle
  61, 63, 65, 66, 67, // Rain & freezing rain
  80, 81, 82,         // Rain showers
  95, 96, 99,         // Thunderstorm
]);

const SNOW_CODES = new Set([
  71, 73, 75, 77, // Snow fall & snow grains
  85, 86,         // Snow showers
]);

const CLOUDY_CODES = new Set([
  2, 3,   // Partly cloudy, overcast
  45, 48, // Fog & depositing rime fog
]);

/**
 * Map a WMO weather interpretation code to Rumm Foco's 4 atmosphere conditions.
 * @param {number} wmoCode
 * @returns {'clear'|'cloudy'|'rain'|'snow'}
 */
export function mapWmoToCondition(wmoCode) {
  const code = Number(wmoCode);
  if (!Number.isFinite(code)) return 'clear';
  if (SNOW_CODES.has(code)) return 'snow';
  if (RAIN_CODES.has(code)) return 'rain';
  if (CLOUDY_CODES.has(code)) return 'cloudy';
  if (code === 0 || code === 1) return 'clear';
  if (code >= 50) return 'rain';
  return 'clear';
}

/**
 * Resolve astronomical season for a given date and latitude.
 * Southern Hemisphere (latitude < 0) inverts Northern seasons; defaults to Brazil (-23.5).
 * @param {Date|number|string} [dateInput]
 * @param {number} [latitude=-23.5]
 * @returns {'spring'|'summer'|'autumn'|'winter'}
 */
export function resolveSeason(dateInput = new Date(), latitude = -23.5) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const lat = Number.isFinite(Number(latitude)) ? Number(latitude) : -23.5;

  const md = (validDate.getMonth() + 1) * 100 + validDate.getDate();
  let northSeason;
  if (md >= 320 && md <= 620) {
    northSeason = 'spring';
  } else if (md >= 621 && md <= 922) {
    northSeason = 'summer';
  } else if (md >= 923 && md <= 1220) {
    northSeason = 'autumn';
  } else {
    northSeason = 'winter';
  }

  if (lat >= 0) return northSeason;

  const southernFlip = {
    spring: 'autumn',
    summer: 'winter',
    autumn: 'spring',
    winter: 'summer',
  };
  return southernFlip[northSeason];
}

async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Search cities using Open-Meteo Geocoding API (no API key required).
 * @param {string} query
 * @param {string} [lang='pt']
 * @returns {Promise<Array<{id:number,name:string,admin1:string,country:string,countryCode:string,latitude:number,longitude:number,label:string}>>}
 */
export async function searchCities(query, lang = 'pt') {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) return [];

  const language = String(lang || 'pt').toLowerCase().startsWith('en') ? 'en' : 'pt';
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=${language}&format=json`;
  const data = await fetchJsonWithTimeout(url);

  if (!data || !Array.isArray(data.results)) return [];

  return data.results
    .filter((item) => item && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)))
    .map((item) => {
      const parts = [item.name];
      if (item.admin1 && item.admin1 !== item.name) parts.push(item.admin1);
      if (item.country_code || item.country) parts.push(item.country_code || item.country);
      return {
        id: Number(item.id) || 0,
        name: String(item.name || ''),
        admin1: String(item.admin1 || ''),
        country: String(item.country || ''),
        countryCode: String(item.country_code || ''),
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        label: parts.join(', '),
      };
    });
}

/**
 * Fetch current weather condition and temperature from Open-Meteo Forecast API.
 * @param {number} latitude
 * @param {number} longitude
 * @returns {Promise<{condition:'clear'|'cloudy'|'rain'|'snow',wmoCode:number,temperatureC:number|null,isDay:boolean,fetchedAt:number}>}
 */
export async function fetchCurrentWeather(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('INVALID_COORDS');
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
  const data = await fetchJsonWithTimeout(url);

  if (!data || !data.current) {
    throw new Error('INVALID_WEATHER_PAYLOAD');
  }

  const wmoCode = Number(data.current.weather_code ?? 0);
  const rawTemp = Number(data.current.temperature_2m);
  return {
    condition: mapWmoToCondition(wmoCode),
    wmoCode: Number.isFinite(wmoCode) ? wmoCode : 0,
    temperatureC: Number.isFinite(rawTemp) ? Math.round(rawTemp) : null,
    isDay: data.current.is_day === undefined ? true : Boolean(data.current.is_day),
    fetchedAt: Date.now(),
  };
}
