<script lang="ts">
	// Полноценный менеджер городов: поиск, фильтр, сортировка, drag-and-drop,
	// массовые операции, редактирование, drawer и отмена удаления.
	//
	// ЗДЕСЬ БЫЛА ПРИЧИНА 500-й ОШИБКИ:
	//   $effect(() => { favorites = getFavorites()...; favorites.forEach(...) })
	// Эффект писал и читал один и тот же $state → бесконечный перезапуск →
	// effect_update_depth_exceeded → HTTP 500.
	// Правильно: одноразовая загрузка в onMount + явные вызовы из обработчиков.
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import {
		app, initApp, setActive, removeFavorite, removeMany, renameCity, setNote,
		reorder, restoreSeed, pushToast, setTheme, type FavCity
	} from '#lib/store.svelte';
	import { fetchMini, readCache, type Mini } from '#lib/api';
	import {
		condInfo, makeSky, fmtTemp, windWord, humidWord, relTime, dayShort, dayNum
	} from '#lib/weather';
	import SkyIcon from '#lib/components/SkyIcon.svelte';

	type Sort = 'manual' | 'name' | 'warm' | 'cold' | 'added';

	let weather = $state<Record<string, Mini>>({});
	let stamps = $state<Record<string, number>>({});
	let staleIds = $state<string[]>([]);
	let loading = $state(true);
	let query = $state('');
	let sort = $state<Sort>('manual');
	let dense = $state(false);
	let selected = $state<string[]>([]);
	let dragId = $state('');
	let overId = $state('');
	let drawerId = $state('');
	let renameId = $state('');
	let renameVal = $state('');
	let noteDraft = $state('');
	let refreshing = $state(false);

	const drawer = $derived(app.favorites.find((c) => c.id === drawerId) ?? null);

	const visible = $derived.by(() => {
		const q = query.trim().toLowerCase();
		let list = app.favorites.filter(
			(c) => !q || c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q) || (c.admin1 ?? '').toLowerCase().includes(q)
		);
		const t = (c: FavCity) => weather[c.id]?.temperature_2m ?? -999;
		if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
		else if (sort === 'warm') list = [...list].sort((a, b) => t(b) - t(a));
		else if (sort === 'cold') list = [...list].sort((a, b) => t(a) - t(b));
		else if (sort === 'added') list = [...list].sort((a, b) => b.addedAt - a.addedAt);
		return list;
	});

	const stats = $derived.by(() => {
		const temps = app.favorites.map((c) => weather[c.id]?.temperature_2m).filter((v): v is number => typeof v === 'number');
		if (!temps.length) return { avg: null as number | null, warm: null as FavCity | null, cold: null as FavCity | null };
		const warmCity = app.favorites.reduce((best, c) => {
			const t = weather[c.id]?.temperature_2m;
			if (t === undefined) return best;
			return !best || t > (weather[best.id]?.temperature_2m ?? -999) ? c : best;
		}, null as FavCity | null);
		const coldCity = app.favorites.reduce((best, c) => {
			const t = weather[c.id]?.temperature_2m;
			if (t === undefined) return best;
			return !best || t < (weather[best.id]?.temperature_2m ?? 999) ? c : best;
		}, null as FavCity | null);
		return { avg: temps.reduce((a, b) => a + b, 0) / temps.length, warm: warmCity, cold: coldCity };
	});

	const allSelected = $derived(visible.length > 0 && visible.every((c) => selected.includes(c.id)));

	async function loadAll() {
		loading = true;
		const list = [...app.favorites];
		const stale: string[] = [];
		await Promise.allSettled(
			list.map(async (c) => {
				try {
					weather[c.id] = await fetchMini(c.latitude, c.longitude);
					stamps[c.id] = Date.now();
				} catch {
					const cached = readCache<Mini>(c.latitude, c.longitude, false);
					if (cached) { weather[c.id] = cached.data; stamps[c.id] = cached.ts; stale.push(c.id); }
				}
			})
		);
		staleIds = stale;
		loading = false;
		if (stale.length) pushToast(`Из кэша загружено: ${stale.length}`, 'info');
	}

	onMount(() => {
		initApp();
		app.route = '/favorites';
		setTheme(makeSky(2, false));
		void loadAll();

		const onRefresh = () => { refreshing = true; void loadAll().then(() => (refreshing = false)); };
		const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { drawerId = ''; renameId = ''; } };
		window.addEventListener('WeatherReport:refresh', onRefresh);
		window.addEventListener('keydown', onKey);
		return () => {
			window.removeEventListener('WeatherReport:refresh', onRefresh);
			window.removeEventListener('keydown', onKey);
		};
	});

	function open(c: FavCity) {
		setActive(c.id);
		void goto('/');
	}
	function toggleSel(id: string) {
		selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
	}
	function selectAll() {
		selected = allSelected ? [] : visible.map((c) => c.id);
	}
	function bulkDelete() {
		const ids = [...selected];
		selected = [];
		if (drawerId && ids.includes(drawerId)) drawerId = '';
		removeMany(ids);
	}
	function del(id: string) {
		if (drawerId === id) drawerId = '';
		selected = selected.filter((x) => x !== id);
		removeFavorite(id);
	}
	function startRename(c: FavCity) { renameId = c.id; renameVal = c.name; }
	function commitRename() {
		if (renameId) renameCity(renameId, renameVal);
		renameId = '';
	}
	function openDrawer(c: FavCity) { drawerId = c.id; noteDraft = c.note; }
	function saveNote() {
		if (drawer) { setNote(drawer.id, noteDraft); pushToast('Заметка сохранена', 'success'); }
	}

	function dragStart(id: string) { if (sort === 'manual') dragId = id; }
	function dragOver(e: DragEvent, id: string) {
		if (!dragId || sort !== 'manual') return;
		e.preventDefault();
		overId = id;
	}
	function drop(id: string) {
		if (dragId && dragId !== id) { reorder(dragId, id); pushToast('Порядок обновлён', 'success'); }
		dragId = ''; overId = '';
	}
</script>

<svelte:head>
	<title>Избранные города — WeatherReport</title>
	<meta name="description" content="Управление сохранёнными городами: поиск, сортировка, заметки и офлайн-доступ." />
</svelte:head>

<div class="head enter">
	<div>
		<span class="eyebrow">Локальное хранилище · localStorage</span>
		<h1>Избранные города</h1>
		<p class="lead">Список живёт на устройстве и открывается без интернета. Перетаскивайте карточки, чтобы задать свой порядок.</p>
	</div>
	<div class="head-actions">
		<button class="btn" onclick={() => (app.searchOpen = true)}>＋ Добавить город</button>
		<button class="btn btn-primary" class:spin={refreshing} onclick={() => { refreshing = true; void loadAll().then(() => (refreshing = false)); }}>↻ Обновить всё</button>
	</div>
</div>

<div class="stats enter" style:--d="80ms">
	<div class="glass stat">
		<span>Городов</span><b class="num">{app.favorites.length}</b>
		<small>{staleIds.length ? `${staleIds.length} из кэша` : 'все данные свежые'}</small>
	</div>
	<div class="glass stat">
		<span>Средняя</span><b class="num">{stats.avg === null ? '—' : fmtTemp(stats.avg, app.unit)}</b>
		<small>по сохранённым точкам</small>
	</div>
	<div class="glass stat warm">
		<span>Теплее всего</span><b>{stats.warm?.name ?? '—'}</b>
		<small class="num">{stats.warm ? fmtTemp(weather[stats.warm.id]?.temperature_2m, app.unit) : '—'}</small>
	</div>
	<div class="glass stat cold">
		<span>Холоднее всего</span><b>{stats.cold?.name ?? '—'}</b>
		<small class="num">{stats.cold ? fmtTemp(weather[stats.cold.id]?.temperature_2m, app.unit) : '—'}</small>
	</div>
</div>

<div class="glass toolbar enter" style:--d="140ms">
	<div class="tb-row">
		<div class="search">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
			<input bind:value={query} placeholder="Фильтр по названию, региону, стране…" aria-label="Фильтр городов" />
			{#if query}<button class="clear" onclick={() => (query = '')} aria-label="Сбросить">✕</button>{/if}
		</div>

		<select class="field sortsel" bind:value={sort} aria-label="Сортировка">
			<option value="manual">Порядок: вручную</option>
			<option value="name">По названию</option>
			<option value="warm">Сначала тёплые</option>
			<option value="cold">Сначала холодные</option>
			<option value="added">Сначала новые</option>
		</select>

		<div class="seg">
			<button class:on={!dense} onclick={() => (dense = false)}>Плитка</button>
			<button class:on={dense} onclick={() => (dense = true)}>Список</button>
		</div>
	</div>

	<div class="tb-row bottom">
		<label class="check">
			<input type="checkbox" checked={allSelected} onchange={selectAll} />
			<span>Выбрать все ({visible.length})</span>
		</label>
		{#if selected.length}
			<span class="chip accent" transition:fade={{ duration: 160 }}>Выбрано: {selected.length}</span>
			<button class="btn btn-sm btn-danger" onclick={bulkDelete}>🗑 Удалить выбранные</button>
			<button class="btn btn-sm btn-ghost" onclick={() => (selected = [])}>Снять выделение</button>
		{/if}
		<span class="grow"></span>
		{#if sort !== 'manual'}<span class="hint">Перетаскивание доступно в режиме «вручную»</span>{/if}
	</div>
</div>

{#if loading && !Object.keys(weather).length}
	<div class="grid" class:dense>
		{#each Array(6) as _}
			<div class="skeleton" style:height={dense ? '86px' : '214px'}></div>
		{/each}
	</div>
{:else if !app.favorites.length}
	<div class="glass enter" style:--d="180ms">
		<div class="empty">
			<span class="empty-art">🗺️</span>
			<h3>Пока ни одного города</h3>
			<p>Добавьте точки через поиск или восстановите стартовый набор — шесть городов с разным климатом.</p>
			<div class="row-btn">
				<button class="btn btn-primary" onclick={() => (app.searchOpen = true)}>Найти город</button>
				<button class="btn" onclick={restoreSeed}>Восстановить примеры</button>
			</div>
		</div>
	</div>
{:else if !visible.length}
	<div class="glass enter">
		<div class="empty">
			<span class="empty-art">🔍</span>
			<h3>Ничего не найдено</h3>
			<p>По фильтру «{query}» нет совпадений. Сбросьте фильтр или добавьте новый город.</p>
			<button class="btn" onclick={() => (query = '')}>Сбросить фильтр</button>
		</div>
	</div>
{:else}
	<div class="grid" class:dense>
		{#each visible as c, i (c.id)}
			{@const m = weather[c.id]}
			{@const ci = condInfo(m?.weather_code)}
			<article
				class="glass card" class:dense class:sel={selected.includes(c.id)} class:over={overId === c.id} class:dragging={dragId === c.id}
				draggable={sort === 'manual'}
				ondragstart={() => dragStart(c.id)}
				ondragover={(e) => dragOver(e, c.id)}
				ondragleave={() => (overId = '')}
				ondrop={() => drop(c.id)}
				ondragend={() => { dragId = ''; overId = ''; }}
				in:fly={{ y: 18, duration: 380, delay: Math.min(i * 40, 320) }}
			>
				<div class="tint" style:background={`radial-gradient(120% 120% at 100% 0%, ${ci.sky.accent}33 0%, transparent 60%)`}></div>

				<div class="c-top">
					<label class="check small"> 
						<input type="checkbox" checked={selected.includes(c.id)} onchange={() => toggleSel(c.id)} aria-label={`Выбрать ${c.name}`} />
					</label>
					{#if sort === 'manual'}<span class="grip" title="Перетащите">⠿</span>{/if}
					{#if app.activeId === c.id}<span class="badge">активный</span>{/if}
					{#if staleIds.includes(c.id)}<span class="badge cache">кэш</span>{/if}
					<span class="grow"></span>
					<button class="mini-btn" onclick={() => startRename(c)} aria-label="Переименовать">✎</button>
					<button class="mini-btn danger" onclick={() => del(c.id)} aria-label="Удалить">🗑</button>
				</div>

				{#if renameId === c.id}
					<div class="rename">
						<input class="field" bind:value={renameVal} onkeydown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') renameId = ''; }} aria-label="Новое название" />
						<button class="btn btn-sm btn-primary" onclick={commitRename}>OK</button>
					</div>
				{:else}
					<button class="c-name" onclick={() => openDrawer(c)}>
						<b>{c.name}</b>
						<small>{[c.admin1, c.country].filter(Boolean).join(' · ')}</small>
					</button>
				{/if}

				{#if m}
					<div class="c-main">
						<SkyIcon code={m.weather_code} isDay={m.is_day === 1} size={dense ? 40 : 62} />
						<div class="c-temp num">{fmtTemp(m.temperature_2m, app.unit)}</div>
						<div class="c-cond">
							<span>{ci.label}</span>
							<small>ощущается {fmtTemp(m.apparent_temperature, app.unit)}</small>
						</div>
					</div>
					{#if !dense}
						<div class="c-meta">
							<span class="chip">💨 <b>{Math.round(m.wind_speed_10m)}</b> км/ч</span>
							<span class="chip">💧 <b>{m.relative_humidity_2m}%</b></span>
							{#if m.temperature_2m_max !== undefined}
								<span class="chip">↕ <b>{fmtTemp(m.temperature_2m_min, app.unit)}…{fmtTemp(m.temperature_2m_max, app.unit)}</b></span>
							{/if}
						</div>
						{#if c.note}<p class="note">📝 {c.note}</p>{/if}
					{/if}
				{:else}
					<div class="c-skel">
						<span class="skeleton" style:width="56px" style:height="56px" style:border-radius="50%"></span>
						<span class="skeleton" style:width="86px" style:height="34px"></span>
					</div>
					<p class="offline-note">Нет данных для этой точки — откройте её при подключении к сети.</p>
				{/if}

				<div class="c-foot">
					<button class="btn btn-sm btn-primary" onclick={() => open(c)}>Открыть прогноз</button>
					<button class="btn btn-sm btn-ghost" onclick={() => openDrawer(c)}>Детали</button>
					<span class="grow"></span>
					<span class="stamp">{stamps[c.id] ? relTime(stamps[c.id]) : '—'}</span>
				</div>
			</article>
		{/each}
	</div>
{/if}

{#if drawer}
	{@const dm = weather[drawer.id]}
	{@const dci = condInfo(dm?.weather_code)}
	<div class="scrim" transition:fade={{ duration: 180 }} onclick={() => (drawerId = '')} role="presentation"></div>
	<div class="drawer" transition:fly={{ x: 420, duration: 320 }} role="dialog" aria-modal="true" aria-label={`Детали: ${drawer.name}`}>
		<div class="d-hero" style:background={`linear-gradient(150deg, ${dci.sky.accent}44, ${dci.sky.accent2}22)`}>
			<button class="close" onclick={() => (drawerId = '')} aria-label="Закрыть">✕</button>
			<span class="eyebrow">{drawer.country}</span>
			<h2>{drawer.name}</h2>
			<p class="coords tnum">{drawer.latitude.toFixed(4)}, {drawer.longitude.toFixed(4)}</p>
			{#if dm}
				<div class="d-now">
					<SkyIcon code={dm.weather_code} isDay={dm.is_day === 1} size={84} />
					<div>
						<div class="d-temp num">{fmtTemp(dm.temperature_2m, app.unit)}</div>
						<p>{dci.label}</p>
					</div>
				</div>
			{/if}
		</div>

		<div class="d-body">
			{#if dm}
				<div class="d-grid">
					<div><span>Ощущается</span><b class="num">{fmtTemp(dm.apparent_temperature, app.unit)}</b></div>
					<div><span>Ветер</span><b class="num">{Math.round(dm.wind_speed_10m)} км/ч</b><small>{windWord(dm.wind_speed_10m)}</small></div>
					<div><span>Влажность</span><b class="num">{dm.relative_humidity_2m}%</b><small>{humidWord(dm.relative_humidity_2m)}</small></div>
					<div><span>Максимум</span><b class="num">{fmtTemp(dm.temperature_2m_max, app.unit)}</b></div>
					<div><span>Минимум</span><b class="num">{fmtTemp(dm.temperature_2m_min, app.unit)}</b></div>
					<div><span>Добавлен</span><b>{dayNum(new Date(drawer.addedAt).toISOString().slice(0, 10))}</b><small>{dayShort(new Date(drawer.addedAt).toISOString().slice(0, 10))}</small></div>
				</div>
			{:else}
				<div class="note-block">Прогноз для этой точки ещё не загружался. Подключитесь к сети и нажмите «Обновить всё».</div>
			{/if}

			<label class="lbl" for="note">Личная заметка</label>
			<textarea id="note" class="field" bind:value={noteDraft} placeholder="Например: брать зонт, здесь часто ливни после обеда"></textarea>
			<div class="d-actions">
				<button class="btn btn-primary" onclick={saveNote}>Сохранить заметку</button>
				<button class="btn" onclick={() => open(drawer)}>Открыть прогноз</button>
				<button class="btn btn-danger" onclick={() => del(drawer.id)}>Удалить город</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; flex-wrap: wrap; margin-bottom: 18px; }
	.head h1 { font-size: clamp(28px, 4.4vw, 46px); margin-top: 10px; }
	.lead { color: var(--text-dim); font-size: 14px; margin-top: 8px; max-width: 62ch; }
	.head-actions { display: flex; gap: 10px; flex-wrap: wrap; }
	.spin { opacity: 0.7; }

	.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(178px, 1fr)); gap: 12px; margin-bottom: 14px; }
	.stat { padding: 16px 18px; display: grid; gap: 4px; border-radius: var(--r-md); }
	.stat > span { font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
	.stat b { font-size: 28px; font-weight: 800; }
	.stat small { font-size: 11.5px; color: var(--text-dim); }
	.stat.warm { background: linear-gradient(150deg, rgba(255,176,32,0.18), var(--surface)); border-color: rgba(255,176,32,0.3); }
	.stat.cold { background: linear-gradient(150deg, rgba(34,224,255,0.16), var(--surface)); border-color: rgba(34,224,255,0.28); }

	.toolbar { padding: 14px; border-radius: var(--r-lg); margin-bottom: 16px; display: grid; gap: 12px; }
	.tb-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
	.tb-row.bottom { padding-top: 12px; border-top: 1px solid var(--line); }
	.search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 10px; padding: 0 12px; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: rgba(4,6,15,0.5); color: var(--accent); }
	.search:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 16%, transparent); }
	.search input { flex: 1; border: 0; background: transparent; outline: none; color: var(--text); font-size: 14px; }
	.clear { border: 0; background: transparent; color: var(--muted); cursor: pointer; font-size: 14px; }
	.sortsel { width: auto; min-width: 190px; height: 44px; }
	.grow { flex: 1; }
	.hint { font-size: 11.5px; color: var(--muted); }

	.check { display: inline-flex; align-items: center; gap: 9px; font-size: 13px; font-weight: 600; color: var(--text-dim); cursor: pointer; }
	.check input { width: 17px; height: 17px; accent-color: var(--accent); cursor: pointer; }
	.check.small input { width: 16px; height: 16px; }

	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(288px, 1fr)); gap: 12px; }
	.grid.dense { grid-template-columns: 1fr; }

	.card { padding: 15px; border-radius: var(--r-lg); display: grid; gap: 12px; transition: transform 200ms, border-color 200ms, box-shadow 200ms; }
	.card:hover { transform: translateY(-4px); border-color: var(--line-strong); }
	.card.sel { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent), var(--shadow); }
	.card.over { border-color: var(--amber); transform: scale(1.015); }
	.card.dragging { opacity: 0.45; }
	.card.dense { grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; }
	.card.dense .c-top { grid-column: 1; }
	.card.dense .c-name { grid-column: 2; }
	.card.dense .c-main { grid-column: 3; display: flex; gap: 12px; }
	.card.dense .c-foot { grid-column: 1 / -1; }
	.tint { position: absolute; inset: 0; pointer-events: none; }

	.c-top { position: relative; display: flex; align-items: center; gap: 8px; }
	.grip { cursor: grab; color: var(--muted); font-size: 15px; }
	.badge { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; padding: 4px 8px; border-radius: 99px; background: linear-gradient(120deg, var(--accent), var(--glow)); color: #05070f; }
	.badge.cache { background: rgba(255,176,32,0.22); color: var(--warning); }
	.mini-btn { width: 30px; height: 30px; border-radius: 9px; border: 1px solid var(--line); background: transparent; cursor: pointer; font-size: 13px; transition: all 160ms; }
	.mini-btn:hover { border-color: var(--accent); background: rgba(146,172,235,0.12); }
	.mini-btn.danger:hover { border-color: var(--danger); background: rgba(255,77,94,0.16); }

	.c-name { position: relative; display: grid; gap: 2px; text-align: left; border: 0; background: transparent; cursor: pointer; padding: 0; }
	.c-name b { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
	.c-name small { font-size: 11.5px; color: var(--muted); }
	.c-name:hover b { color: var(--accent); }
	.rename { position: relative; display: flex; gap: 8px; }

	.c-main { position: relative; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
	.c-temp { font-size: 40px; font-weight: 800; line-height: 1; }
	.c-cond { display: grid; gap: 2px; }
	.c-cond span { font-size: 13.5px; font-weight: 700; }
	.c-cond small { font-size: 11.5px; color: var(--muted); }
	.c-meta { position: relative; display: flex; gap: 7px; flex-wrap: wrap; }
	.note { position: relative; font-size: 12px; color: var(--text-dim); padding: 9px 11px; border-radius: 11px; background: rgba(146,172,235,0.08); border: 1px solid var(--line); }
	.c-skel { display: flex; align-items: center; gap: 14px; }
	.offline-note { font-size: 12px; color: var(--warning); }
	.c-foot { position: relative; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 11px; border-top: 1px solid var(--line); }
	.stamp { font-size: 11px; color: var(--muted); }

	.drawer {
		position: fixed; top: 0; right: 0; bottom: 0; z-index: 80; width: min(440px, 100vw);
		display: flex; flex-direction: column; overflow-y: auto;
		background: rgba(7,11,26,0.98); border-left: 1px solid var(--line-strong); backdrop-filter: blur(20px);
		box-shadow: -30px 0 80px -30px #000;
	}
	.d-hero { position: relative; padding: 26px 22px; display: grid; gap: 6px; border-bottom: 1px solid var(--line); }
	.d-hero h2 { font-size: 30px; margin-top: 8px; }
	.coords { font-size: 11.5px; color: var(--text-dim); }
	.close { position: absolute; top: 16px; right: 16px; width: 34px; height: 34px; border-radius: 10px; border: 1px solid var(--line); background: rgba(4,6,15,0.5); cursor: pointer; }
	.d-now { display: flex; align-items: center; gap: 16px; margin-top: 14px; }
	.d-temp { font-size: 52px; font-weight: 800; line-height: 1; }
	.d-body { padding: 20px 22px 32px; display: grid; gap: 14px; align-content: start; }
	.d-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
	.d-grid div { padding: 12px; border-radius: 13px; background: rgba(146,172,235,0.07); border: 1px solid var(--line); display: grid; gap: 2px; }
	.d-grid span { font-size: 10.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
	.d-grid b { font-size: 19px; font-weight: 800; }
	.d-grid small { font-size: 11px; color: var(--text-dim); }
	.lbl { font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
	.d-actions { display: grid; gap: 8px; }
	.note-block { padding: 14px; border-radius: 13px; background: rgba(255,176,32,0.12); border: 1px solid rgba(255,176,32,0.34); font-size: 13px; color: var(--text-dim); }
	.row-btn { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
</style>