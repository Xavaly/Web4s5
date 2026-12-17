<script lang="ts">
	// Командная палитра поиска: debounce, клавиатура, geolocation, добавление в избранное.
	import { fly, fade } from 'svelte/transition';
	import { searchPlaces, type GeoPlace } from '#lib/api';
	import { app, addFavorite, isFavorite, setView, hooks, pushToast } from '#lib/store.svelte';

	let q = $state('');
	let results = $state<GeoPlace[]>([]);
	let busy = $state(false);
	let failed = $state(false);
	let cursor = $state(0);
	let input = $state<HTMLInputElement | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ctrl: AbortController | undefined;

	const RECENT: GeoPlace[] = [
		{ id: 1, name: 'Москва', latitude: 55.7558, longitude: 37.6173, country: 'Россия', admin1: 'Москва' },
		{ id: 2, name: 'Сочи', latitude: 43.5855, longitude: 39.7231, country: 'Россия', admin1: 'Краснодарский край' },
		{ id: 3, name: 'Владивосток', latitude: 43.1155, longitude: 131.8855, country: 'Россия', admin1: 'Приморский край' },
		{ id: 4, name: 'Екатеринбург', latitude: 56.8389, longitude: 60.6057, country: 'Россия', admin1: 'Свердловская обл.' },
		{ id: 5, name: 'Якутск', latitude: 62.0281, longitude: 129.7326, country: 'Россия', admin1: 'Саха' },
		{ id: 6, name: 'Калининград', latitude: 54.7104, longitude: 20.4522, country: 'Россия', admin1: 'Калининградская обл.' }
	];

	const shown = $derived(q.trim().length >= 2 ? results : RECENT);

	$effect(() => {
		if (app.searchOpen) {
			q = ''; results = []; cursor = 0; failed = false;
			queueMicrotask(() => input?.focus());
		}
	});

	function onInput() {
		clearTimeout(timer);
		ctrl?.abort();
		failed = false;
		const value = q;
		if (value.trim().length < 2) { results = []; busy = false; return; }
		busy = true;
		timer = setTimeout(async () => {
			ctrl = new AbortController();
			try {
				results = await searchPlaces(value, ctrl.signal);
				cursor = 0;
			} catch (e) {
				if ((e as Error).name !== 'AbortError') { results = []; failed = true; }
			} finally {
				busy = false;
			}
		}, 260);
	}

	function close() { app.searchOpen = false; }

	function pick(p: GeoPlace) {
		const place = {
			id: `geo-${p.id}`,
			name: p.name,
			country: p.country ?? '—',
			admin1: p.admin1,
			latitude: p.latitude,
			longitude: p.longitude
		};
		setView(place);
		hooks.pickCity?.(place);
		close();
	}

	function star(e: MouseEvent, p: GeoPlace) {
		e.stopPropagation();
		addFavorite({ id: `geo-${p.id}`, name: p.name, country: p.country ?? '—', admin1: p.admin1, latitude: p.latitude, longitude: p.longitude });
	}

	function geo() {
		if (!navigator.geolocation) { pushToast('Геолокация недоступна в этом браузере', 'warning'); return; }
		busy = true;
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				busy = false;
				pick({ id: -1, name: 'Моё местоположение', latitude: +pos.coords.latitude.toFixed(4), longitude: +pos.coords.longitude.toFixed(4), country: 'Текущая точка' });
			},
			() => { busy = false; pushToast('Доступ к геолокации не выдан', 'warning'); },
			{ timeout: 8000, enableHighAccuracy: false }
		);
	}

	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape') { e.preventDefault(); close(); }
		else if (e.key === 'ArrowDown') { e.preventDefault(); cursor = Math.min(cursor + 1, shown.length - 1); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); cursor = Math.max(cursor - 1, 0); }
		else if (e.key === 'Enter' && shown[cursor]) { e.preventDefault(); pick(shown[cursor]); }
	}
</script>

{#if app.searchOpen}
	<div class="scrim" transition:fade={{ duration: 180 }} onclick={close} role="presentation"></div>
	<div class="panel" transition:fly={{ y: -22, duration: 260 }} role="dialog" aria-modal="true" aria-label="Поиск города" tabindex="-1" onkeydown={keys}>
		<div class="bar">
			<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
			<input bind:this={input} bind:value={q} oninput={onInput} placeholder="Город, регион или страна…" aria-label="Название города" />
			{#if busy}<span class="spin-dot"></span>{/if}
			<button class="esc" onclick={close}>Esc</button>
		</div>

		<div class="body">
			{#if q.trim().length < 2}
				<p class="hint">Популярные направления · введите минимум 2 символа</p>
			{/if}

			{#if failed}
				<div class="note warn">Поиск недоступен без сети. Выберите город из списка ниже или из избранного.</div>
			{/if}

			{#if q.trim().length >= 2 && !busy && !results.length && !failed}
				<div class="note">Ничего не найдено по запросу «{q}». Попробуйте другое написание.</div>
			{/if}

			<ul>
				{#each shown as p, i (p.id)}
					<li>
						<button class="row" class:on={i === cursor} onclick={() => pick(p)} onpointerenter={() => (cursor = i)}>
							<span class="pin">📍</span>
							<span class="txt">
								<b>{p.name}</b>
								<small>{[p.admin1, p.country].filter(Boolean).join(' · ')}</small>
							</span>
							<span class="coord tnum">{p.latitude.toFixed(2)}, {p.longitude.toFixed(2)}</span>
							<span
								class="star" class:active={isFavorite(p)} role="button" tabindex="0"
								onclick={(e) => star(e, p)}
								onkeydown={(e) => { if (e.key === 'Enter') star(e as unknown as MouseEvent, p); }}
								aria-label="В избранное"
							>{isFavorite(p) ? '★' : '☆'}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>

		<div class="foot">
			<button class="btn btn-sm btn-ghost" onclick={geo}>🛰 Моё местоположение</button>
			<span class="keys"><kbd>↑</kbd><kbd>↓</kbd> выбор · <kbd>Enter</kbd> открыть</span>
		</div>
	</div>
{/if}

<style>
	.panel {
		position: fixed; z-index: 80; top: calc(var(--nav-h) + 16px); left: 50%; transform: translateX(-50%);
		width: min(680px, calc(100vw - 24px)); max-height: min(70vh, 620px); display: flex; flex-direction: column;
		border-radius: var(--r-lg); border: 1px solid var(--line-strong); background: rgba(8,12,28,0.97);
		backdrop-filter: blur(22px); box-shadow: 0 40px 90px -30px #000; overflow: hidden;
	}
	.bar { display: flex; align-items: center; gap: 11px; padding: 15px 16px; border-bottom: 1px solid var(--line); color: var(--accent); }
	.bar input { flex: 1; border: 0; background: transparent; outline: none; font-size: 16.5px; font-weight: 600; color: var(--text); }
	.esc { border: 1px solid var(--line); background: transparent; border-radius: 8px; padding: 5px 9px; font-size: 11px; font-weight: 700; color: var(--muted); cursor: pointer; }
	.spin-dot { width: 15px; height: 15px; border-radius: 50%; border: 2px solid var(--line-strong); border-top-color: var(--accent); animation: sp 0.7s linear infinite; }
	@keyframes sp { to { transform: rotate(360deg); } }
	.body { overflow-y: auto; padding: 8px; flex: 1; }
	.hint { padding: 8px 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
	.note { margin: 6px 8px 10px; padding: 11px 13px; border-radius: 12px; background: rgba(146,172,235,0.08); border: 1px solid var(--line); font-size: 13px; color: var(--text-dim); }
	.note.warn { border-color: rgba(255,176,32,0.4); background: rgba(255,176,32,0.12); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
	.row {
		width: 100%; display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 13px;
		border: 1px solid transparent; background: transparent; cursor: pointer; text-align: left; transition: all 140ms;
	}
	.row.on { background: linear-gradient(100deg, rgba(56,189,248,0.18), rgba(255,176,32,0.1)); border-color: var(--line-strong); }
	.pin { font-size: 16px; }
	.txt { flex: 1; display: grid; gap: 1px; min-width: 0; }
	.txt b { font-size: 14.5px; }
	.txt small { font-size: 11.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.coord { font-size: 11px; color: var(--muted); }
	.star { font-size: 19px; color: var(--muted); padding: 2px 6px; border-radius: 8px; transition: transform 140ms, color 140ms; }
	.star:hover { transform: scale(1.22); color: var(--amber); }
	.star.active { color: var(--amber); }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 14px; border-top: 1px solid var(--line); }
	.keys { font-size: 11px; color: var(--muted); display: flex; align-items: center; gap: 5px; }
	@media (max-width: 620px) { .coord, .keys { display: none; } }
</style>
