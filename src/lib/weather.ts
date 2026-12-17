// Единый словарь погоды: коды WMO → человекочитаемый текст + палитра неба.
// Палитра выводится из самого явления, поэтому интерфейс меняет цвет вместе с погодой.

export type Cond =
	| 'clear'
	| 'partly'
	| 'cloud'
	| 'fog'
	| 'drizzle'
	| 'rain'
	| 'freezing'
	| 'snow'
	| 'showers'
	| 'thunder';

export interface Sky {
	accent: string;
	accent2: string;
	s1: string;
	s2: string;
	s3: string;
	glow: string;
	night: boolean;
}

export interface CondInfo {
	label: string;
	cond: Cond;
	sky: Omit<Sky, 'night'>;
}

const P = {
	sun: { accent: '#ffb020', accent2: '#ff6a2d', s1: '#2b1a4d', s2: '#7a3a12', s3: '#ffb020', glow: '#ffcf6b' },
	partly: { accent: '#38bdf8', accent2: '#ffb020', s1: '#0b1533', s2: '#1b3fd8', s3: '#38bdf8', glow: '#7dd3fc' },
	cloud: { accent: '#8fa6d8', accent2: '#5b7bc4', s1: '#0a0f22', s2: '#26314f', s3: '#6b7fa8', glow: '#9db2dd' },
	fog: { accent: '#b9a7e8', accent2: '#7c8bb8', s1: '#0d0f1e', s2: '#33304d', s3: '#8f8ab0', glow: '#cabff0' },
	water: { accent: '#22e0ff', accent2: '#2f6bff', s1: '#04122b', s2: '#0f3f8f', s3: '#22e0ff', glow: '#67f0ff' },
	heavy: { accent: '#2f6bff', accent2: '#00b3d6', s1: '#030a1c', s2: '#122a6b', s3: '#2f6bff', glow: '#5b93ff' },
	ice: { accent: '#9dff4d', accent2: '#22e0ff', s1: '#04140f', s2: '#0d4a4f', s3: '#9dff4d', glow: '#c9ff8f' },
	snow: { accent: '#c9f0ff', accent2: '#7cc4ff', s1: '#0a1330', s2: '#2b4f86', s3: '#c9f0ff', glow: '#e6f7ff' },
	storm: { accent: '#ff2d9b', accent2: '#7c4dff', s1: '#12041c', s2: '#4a0f52', s3: '#ff2d9b', glow: '#ff7ac6' }
};

const TABLE: Record<number, CondInfo> = {
	0: { label: 'Ясно', cond: 'clear', sky: P.sun },
	1: { label: 'Малооблачно', cond: 'partly', sky: P.partly },
	2: { label: 'Переменная облачность', cond: 'partly', sky: P.partly },
	3: { label: 'Пасмурно', cond: 'cloud', sky: P.cloud },
	45: { label: 'Туман', cond: 'fog', sky: P.fog },
	48: { label: 'Изморозь', cond: 'fog', sky: P.fog },
	51: { label: 'Слабая морось', cond: 'drizzle', sky: P.water },
	53: { label: 'Морось', cond: 'drizzle', sky: P.water },
	55: { label: 'Сильная морось', cond: 'drizzle', sky: P.water },
	56: { label: 'Ледяная морось', cond: 'freezing', sky: P.ice },
	57: { label: 'Ледяная морось', cond: 'freezing', sky: P.ice },
	61: { label: 'Небольшой дождь', cond: 'rain', sky: P.water },
	63: { label: 'Дождь', cond: 'rain', sky: P.heavy },
	65: { label: 'Сильный дождь', cond: 'rain', sky: P.heavy },
	66: { label: 'Ледяной дождь', cond: 'freezing', sky: P.ice },
	67: { label: 'Ледяной дождь', cond: 'freezing', sky: P.ice },
	71: { label: 'Небольшой снег', cond: 'snow', sky: P.snow },
	73: { label: 'Снег', cond: 'snow', sky: P.snow },
	75: { label: 'Сильный снег', cond: 'snow', sky: P.snow },
	77: { label: 'Снежная крупа', cond: 'snow', sky: P.snow },
	80: { label: 'Кратковременный дождь', cond: 'showers', sky: P.water },
	81: { label: 'Ливень', cond: 'showers', sky: P.heavy },
	82: { label: 'Сильный ливень', cond: 'showers', sky: P.heavy },
	85: { label: 'Снежный заряд', cond: 'snow', sky: P.snow },
	86: { label: 'Сильный снежный заряд', cond: 'snow', sky: P.snow },
	95: { label: 'Гроза', cond: 'thunder', sky: P.storm },
	96: { label: 'Гроза с градом', cond: 'thunder', sky: P.storm },
	99: { label: 'Гроза с градом', cond: 'thunder', sky: P.storm }
};

const FALLBACK: CondInfo = { label: 'Нет данных', cond: 'cloud', sky: P.cloud };

export function condInfo(code: number | undefined | null): CondInfo {
	if (code === undefined || code === null) return FALLBACK;
	return TABLE[code] ?? FALLBACK;
}

export function makeSky(code: number | undefined | null, isDay: boolean): Sky {
	const info = condInfo(code);
	return { ...info.sky, night: !isDay };
}

export const DEFAULT_SKY: Sky = { ...P.partly, night: true };

// ── Форматирование и метеовычисления ────────────────────────────────────────
export type Unit = 'c' | 'f';

export function toUnit(c: number, unit: Unit): number {
	return unit === 'c' ? c : c * 1.8 + 32;
}
export function fmtTemp(c: number | undefined | null, unit: Unit, sign = false): string {
	if (c === undefined || c === null || Number.isNaN(c)) return '—';
	const v = Math.round(toUnit(c, unit));
	return `${sign && v > 0 ? '+' : ''}${v}°`;
}
export function unitMark(unit: Unit): string {
	return unit === 'c' ? '°C' : '°F';
}

const DIRS = ['С', 'ССВ', 'СВ', 'ВСВ', 'В', 'ВЮВ', 'ЮВ', 'ЮЮВ', 'Ю', 'ЮЮЗ', 'ЮЗ', 'ЗЮЗ', 'З', 'ЗСЗ', 'СЗ', 'ССЗ'];
export function windDir(deg: number | undefined): string {
	if (deg === undefined) return '—';
	return DIRS[Math.round(deg / 22.5) % 16];
}
export function windWord(kmh: number | undefined): string {
	const v = kmh ?? 0;
	if (v < 2) return 'Штиль';
	if (v < 12) return 'Слабый';
	if (v < 25) return 'Умеренный';
	if (v < 40) return 'Свежий';
	if (v < 60) return 'Сильный';
	if (v < 80) return 'Крепкий';
	return 'Штормовой';
}
export function hPaToMm(hpa: number | undefined): number | null {
	return hpa === undefined ? null : Math.round(hpa * 0.750062);
}
export function uvInfo(uv: number | undefined): { label: string; tone: string; pct: number } {
	const v = uv ?? 0;
	if (v < 3) return { label: 'Низкий', tone: 'var(--success)', pct: Math.min(100, (v / 11) * 100) };
	if (v < 6) return { label: 'Умеренный', tone: 'var(--warning)', pct: (v / 11) * 100 };
	if (v < 8) return { label: 'Высокий', tone: '#ff8a3d', pct: (v / 11) * 100 };
	if (v < 11) return { label: 'Очень высокий', tone: 'var(--danger)', pct: (v / 11) * 100 };
	return { label: 'Экстремальный', tone: 'var(--magenta)', pct: 100 };
}
// Точка росы по формуле Магнуса — считается на клиенте из T и влажности.
export function dewPoint(t: number | undefined, rh: number | undefined): number | null {
	if (t === undefined || rh === undefined) return null;
	const a = 17.27, b = 237.7;
	const g = (a * t) / (b + t) + Math.log(Math.max(rh, 1) / 100);
	return (b * g) / (a - g);
}
export function humidWord(rh: number | undefined): string {
	const v = rh ?? 0;
	if (v < 30) return 'Очень сухо';
	if (v < 45) return 'Сухо';
	if (v < 65) return 'Комфортно';
	if (v < 80) return 'Влажно';
	return 'Очень влажно';
}
export function visKm(m: number | undefined): string {
	if (m === undefined) return '—';
	return m >= 10000 ? '10+ км' : `${(m / 1000).toFixed(1)} км`;
}
export function cloudWord(p: number | undefined): string {
	const v = p ?? 0;
	if (v < 10) return 'Чистое небо';
	if (v < 40) return 'Мало облаков';
	if (v < 70) return 'Облачно';
	return 'Сплошная облачность';
}

const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WDS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

export function dayShort(iso: string): string {
	const d = new Date(iso + 'T00:00:00');
	return WDS[d.getDay()];
}
export function dayLong(iso: string): string {
	const d = new Date(iso + 'T00:00:00');
	return WD[d.getDay()];
}
export function dayNum(iso: string): string {
	const d = new Date(iso + 'T00:00:00');
	return `${d.getDate()} ${MON[d.getMonth()]}`;
}
export function hourOf(iso: string): string {
	return iso.slice(11, 16);
}
export function isToday(iso: string): boolean {
	const d = new Date();
	const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	return iso.slice(0, 10) === local;
}
export function relTime(ts: number): string {
	const s = Math.round((Date.now() - ts) / 1000);
	if (s < 45) return 'только что';
	if (s < 90) return 'минуту назад';
	const m = Math.round(s / 60);
	if (m < 60) return `${m} мин назад`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h} ч назад`;
	return `${Math.round(h / 24)} дн назад`;
}
export function durLeft(target: string, now: number): string {
	const diff = new Date(target).getTime() - now;
	if (diff <= 0) return '—';
	const m = Math.floor(diff / 60000);
	return `${Math.floor(m / 60)} ч ${m % 60} мин`;
}
export function hoursLabel(sec: number | undefined): string {
	if (!sec) return '—';
	const h = Math.floor(sec / 3600);
	const m = Math.round((sec % 3600) / 60);
	return `${h} ч ${String(m).padStart(2, '0')} мин`;
}