// Работа с Open-Meteo: прогноз + геокодинг.
// Каждый успешный ответ сохраняется в localStorage — это второй, независимый
// от Service Worker уровень офлайна (работает даже в dev-режиме, где SW выключен).

export interface CurrentBlock {
	time: string;
	temperature_2m: number;
	apparent_temperature: number;
	relative_humidity_2m: number;
	is_day: number;
	precipitation: number;
	weather_code: number;
	cloud_cover: number;
	pressure_msl: number;
	wind_speed_10m: number;
	wind_direction_10m: number;
	wind_gusts_10m: number;
}
export interface HourlyBlock {
	time: string[];
	temperature_2m: number[];
	apparent_temperature: number[];
	precipitation_probability: number[];
	precipitation: number[];
	weather_code: number[];
	wind_speed_10m: number[];
	relative_humidity_2m: number[];
	uv_index: number[];
	visibility: number[];
}
export interface DailyBlock {
	time: string[];
	weather_code: number[];
	temperature_2m_max: number[];
	temperature_2m_min: number[];
	sunrise: string[];
	sunset: string[];
	uv_index_max: number[];
	precipitation_probability_max: number[];
	precipitation_sum: number[];
	wind_speed_10m_max: number[];
	daylight_duration: number[];
}
export interface Forecast {
	latitude: number;
	longitude: number;
	timezone: string;
	utc_offset_seconds: number;
	current: CurrentBlock;
	hourly: HourlyBlock;
	daily: DailyBlock;
}
export interface GeoPlace {
	id: number;
	name: string;
	latitude: number;
	longitude: number;
	country?: string;
	admin1?: string;
	population?: number;
	timezone?: string;
}

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const CACHE_PREFIX = 'WeatherReport.fc.';

export const CACHE_TTL = 1000 * 60 * 60 * 24;

function key(lat: number, lon: number, full: boolean) {
	return `${CACHE_PREFIX}${full ? 'f' : 'c'}:${lat.toFixed(3)},${lon.toFixed(3)}`;
}

export function writeCache<T>(lat: number, lon: number, full: boolean, data: T) {
	try {
		localStorage.setItem(key(lat, lon, full), JSON.stringify({ ts: Date.now(), data }));
	} catch {
		/* приватный режим / переполнение — молча пропускаем */
	}
}
export function readCache<T>(lat: number, lon: number, full: boolean): { ts: number; data: T } | null {
	try {
		const raw = localStorage.getItem(key(lat, lon, full));
		if (!raw) return null;
		const parsed = JSON.parse(raw) as { ts: number; data: T };
		if (Date.now() - parsed.ts > CACHE_TTL) return null;
		return parsed;
	} catch {
		return null;
	}
}
export function cacheCount(): number {
	try {
		return Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX)).length;
	} catch {
		return 0;
	}
}
export function clearCache() {
	try {
		Object.keys(localStorage)
			.filter((k) => k.startsWith(CACHE_PREFIX))
			.forEach((k) => localStorage.removeItem(k));
	} catch {
		/* noop */
	}
}

const CURRENT_FIELDS = [
	'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'is_day', 'precipitation',
	'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'
].join(',');

const HOURLY_FIELDS = [
	'temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation',
	'weather_code', 'wind_speed_10m', 'relative_humidity_2m', 'uv_index', 'visibility'
].join(',');

const DAILY_FIELDS = [
	'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset',
	'uv_index_max', 'precipitation_probability_max', 'precipitation_sum', 'wind_speed_10m_max', 'daylight_duration'
].join(',');

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
	const res = await fetch(url, { signal, headers: { accept: 'application/json' } });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return (await res.json()) as T;
}

export async function fetchForecast(lat: number, lon: number, signal?: AbortSignal): Promise<Forecast> {
	const url =
		`${FORECAST}?latitude=${lat}&longitude=${lon}` +
		`&current=${CURRENT_FIELDS}&hourly=${HOURLY_FIELDS}&daily=${DAILY_FIELDS}` +
		`&timezone=auto&forecast_days=7&wind_speed_unit=kmh`;
	const data = await getJSON<Forecast>(url, signal);
	writeCache(lat, lon, true, data);
	return data;
}

export interface Mini {
	temperature_2m: number;
	weather_code: number;
	is_day: number;
	wind_speed_10m: number;
	relative_humidity_2m: number;
	apparent_temperature: number;
	temperature_2m_max?: number;
	temperature_2m_min?: number;
}

export async function fetchMini(lat: number, lon: number, signal?: AbortSignal): Promise<Mini> {
	const url =
		`${FORECAST}?latitude=${lat}&longitude=${lon}` +
		`&current=temperature_2m,weather_code,is_day,wind_speed_10m,relative_humidity_2m,apparent_temperature` +
		`&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
	const raw = await getJSON<{ current: Mini; daily?: { temperature_2m_max: number[]; temperature_2m_min: number[] } }>(url, signal);
	const mini: Mini = {
		...raw.current,
		temperature_2m_max: raw.daily?.temperature_2m_max?.[0],
		temperature_2m_min: raw.daily?.temperature_2m_min?.[0]
	};
	writeCache(lat, lon, false, mini);
	return mini;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoPlace[]> {
	const q = query.trim();
	if (q.length < 2) return [];
	const url = `${GEO}?name=${encodeURIComponent(q)}&count=8&language=ru&format=json`;
	const raw = await getJSON<{ results?: GeoPlace[] }>(url, signal);
	return raw.results ?? [];
}