export type Unit = 'c' | 'f';

export interface Place {
	id: string;
	name: string;
	country: string;
	admin1?: string;
	latitude: number;
	longitude: number;
}
export interface FavCity extends Place {
	addedAt: number;
	note: string;
}
export interface Toast {
	id: string;
	text: string;
	kind: 'info' | 'success' | 'warning' | 'danger';
	actionLabel?: string;
	action?: () => void;
}
export interface SkyTheme {
	accent: string;
	accent2: string;
	s1: string;
	s2: string;
	s3: string;
	glow: string;
	night: boolean;
}

const KEY = 'WeatherReport.state.v1';
const isBrowser = () => typeof window !== 'undefined';

export const app = $state({
	ready: false,
	unit: 'c' as Unit,
	favorites: [] as FavCity[],
	activeId: '',
	view: null as Place | null,
	route: '/',
	online: true,
	toasts: [] as Toast[],
	searchOpen: false,
	installable: false,
	clock: Date.now(),
	theme: {
		accent: '#38bdf8',
		accent2: '#ffb020',
		s1: '#0b1533',
		s2: '#1b3fd8',
		s3: '#38bdf8',
		glow: '#7dd3fc',
		night: true
	} as SkyTheme
});

// Нереактивный реестр колбэков — не создаёт циклов зависимостей.
export const hooks: { pickCity?: (p: Place) => void; refresh?: () => void } = {};

export function uid(): string {
	return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const SEED: Omit<FavCity, 'addedAt' | 'note'>[] = [
	{ id: 'msk', name: 'Москва', country: 'Россия', admin1: 'Москва', latitude: 55.7558, longitude: 37.6173 },
	{ id: 'spb', name: 'Санкт-Петербург', country: 'Россия', admin1: 'Ленинградская обл.', latitude: 59.9386, longitude: 30.3141 },
	{ id: 'sochi', name: 'Сочи', country: 'Россия', admin1: 'Краснодарский край', latitude: 43.5855, longitude: 39.7231 },
	{ id: 'murmansk', name: 'Мурманск', country: 'Россия', admin1: 'Мурманская обл.', latitude: 68.9707, longitude: 33.0749 },
	{ id: 'kzn', name: 'Казань', country: 'Россия', admin1: 'Татарстан', latitude: 55.7963, longitude: 49.1088 },
	{ id: 'rey', name: 'Рейкьявик', country: 'Исландия', admin1: 'Столичный регион', latitude: 64.1466, longitude: -21.9426 }
];

export function seedFavorites(): FavCity[] {
	const base = Date.now();
	return SEED.map((s, i) => ({ ...s, addedAt: base - i * 86_400_000, note: '' }));
}

export function initApp() {
	if (app.ready || !isBrowser()) return;
	app.online = navigator.onLine;
	try {
		const raw = localStorage.getItem(KEY);
		if (raw) {
			const s = JSON.parse(raw) as { unit?: Unit; favorites?: FavCity[]; activeId?: string };
			app.unit = s.unit === 'f' ? 'f' : 'c';
			app.favorites = Array.isArray(s.favorites) ? s.favorites : [];
			app.activeId = s.activeId ?? '';
		}
	} catch {
		/* повреждённое хранилище — начинаем с примеров */
	}
	if (!app.favorites.length) {
		app.favorites = seedFavorites();
		app.activeId = app.favorites[0].id;
		persist();
	}
	if (!app.favorites.some((c) => c.id === app.activeId)) app.activeId = app.favorites[0]?.id ?? '';
	app.view = activeCity() ?? app.favorites[0] ?? null;
	app.ready = true;
}

export function persist() {
	if (!isBrowser()) return;
	try {
		localStorage.setItem(KEY, JSON.stringify({ unit: app.unit, favorites: app.favorites, activeId: app.activeId }));
	} catch {
		/* noop */
	}
}

export function activeCity(): FavCity | undefined {
	return app.favorites.find((c) => c.id === app.activeId);
}

export function setUnit(u: Unit) {
	app.unit = u;
	persist();
}

export function setView(p: Place) {
	app.view = { ...p };
	if (app.favorites.some((c) => c.id === p.id)) {
		app.activeId = p.id;
		persist();
	}
}

export function setActive(id: string) {
	const c = app.favorites.find((x) => x.id === id);
	if (!c) return;
	app.activeId = id;
	app.view = { ...c };
	persist();
}

export function isFavorite(p: { latitude: number; longitude: number }): boolean {
	return app.favorites.some(
		(c) => Math.abs(c.latitude - p.latitude) < 0.05 && Math.abs(c.longitude - p.longitude) < 0.05
	);
}

export function addFavorite(p: Omit<Place, 'id'> & { id?: string }): FavCity | null {
	if (isFavorite(p)) {
		pushToast(`«${p.name}» уже в избранном`, 'info');
		return null;
	}
	const city: FavCity = {
		id: p.id && !app.favorites.some((c) => c.id === p.id) ? p.id : uid(),
		name: p.name,
		country: p.country || '—',
		admin1: p.admin1,
		latitude: p.latitude,
		longitude: p.longitude,
		addedAt: Date.now(),
		note: ''
	};
	app.favorites.push(city);
	if (!app.activeId) app.activeId = city.id;
	persist();
	pushToast(`«${city.name}» добавлен в избранное`, 'success');
	return city;
}

function snapshot(c: FavCity): FavCity {
	return JSON.parse(JSON.stringify(c)) as FavCity;
}

export function removeFavorite(id: string) {
	const idx = app.favorites.findIndex((c) => c.id === id);
	if (idx < 0) return;
	const saved = snapshot(app.favorites[idx]);
	app.favorites.splice(idx, 1);
	if (app.activeId === id) {
		app.activeId = app.favorites[0]?.id ?? '';
		app.view = app.favorites[0] ? { ...app.favorites[0] } : null;
	}
	persist();
	pushToast(`«${saved.name}» удалён`, 'warning', 'Вернуть', () => {
		app.favorites.splice(Math.min(idx, app.favorites.length), 0, saved);
		if (!app.activeId) app.activeId = saved.id;
		persist();
		pushToast(`«${saved.name}» восстановлен`, 'success');
	});
}

export function removeMany(ids: string[]) {
	const saved = ids
		.map((id) => ({ idx: app.favorites.findIndex((c) => c.id === id), city: app.favorites.find((c) => c.id === id) }))
		.filter((x) => x.idx >= 0 && x.city)
		.map((x) => ({ idx: x.idx, city: snapshot(x.city as FavCity) }))
		.sort((a, b) => a.idx - b.idx);
	if (!saved.length) return;
	app.favorites = app.favorites.filter((c) => !ids.includes(c.id));
	if (!app.favorites.some((c) => c.id === app.activeId)) {
		app.activeId = app.favorites[0]?.id ?? '';
		app.view = app.favorites[0] ? { ...app.favorites[0] } : null;
	}
	persist();
	pushToast(`Удалено городов: ${saved.length}`, 'warning', 'Вернуть все', () => {
		for (const s of saved) app.favorites.splice(Math.min(s.idx, app.favorites.length), 0, s.city);
		if (!app.activeId) app.activeId = app.favorites[0]?.id ?? '';
		persist();
		pushToast('Список восстановлен', 'success');
	});
}

export function renameCity(id: string, name: string) {
	const c = app.favorites.find((x) => x.id === id);
	if (!c) return;
	const clean = name.trim().slice(0, 48);
	if (!clean) return;
	c.name = clean;
	if (app.view?.id === id) app.view = { ...app.view, name: clean };
	persist();
	pushToast('Название обновлено', 'success');
}

export function setNote(id: string, note: string) {
	const c = app.favorites.find((x) => x.id === id);
	if (!c) return;
	c.note = note.slice(0, 400);
	persist();
}

export function reorder(fromId: string, toId: string) {
	const from = app.favorites.findIndex((c) => c.id === fromId);
	const to = app.favorites.findIndex((c) => c.id === toId);
	if (from < 0 || to < 0 || from === to) return;
	const [moved] = app.favorites.splice(from, 1);
	app.favorites.splice(to, 0, moved);
	persist();
}

export function restoreSeed() {
	const existing = new Set(app.favorites.map((c) => c.id));
	const add = seedFavorites().filter((c) => !existing.has(c.id));
	app.favorites.push(...add);
	if (!app.activeId) app.activeId = app.favorites[0]?.id ?? '';
	persist();
	pushToast(`Добавлено примеров: ${add.length}`, 'success');
}

let timers: Record<string, ReturnType<typeof setTimeout>> = {};
export function pushToast(text: string, kind: Toast['kind'] = 'info', actionLabel?: string, action?: () => void) {
	const id = uid();
	app.toasts.push({ id, text, kind, actionLabel, action });
	if (app.toasts.length > 4) app.toasts.shift();
	timers[id] = setTimeout(() => closeToast(id), action ? 8000 : 4200);
}
export function closeToast(id: string) {
	clearTimeout(timers[id]);
	delete timers[id];
	const i = app.toasts.findIndex((t) => t.id === id);
	if (i >= 0) app.toasts.splice(i, 1);
}

export function setTheme(t: SkyTheme) {
	app.theme = t;
}