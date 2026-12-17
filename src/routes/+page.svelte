<script lang="ts">
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import {
		app, initApp, hooks, setView, addFavorite, removeFavorite,
		isFavorite, setTheme, type Place
	} from '#lib/store.svelte';
	import { fetchForecast, fetchMini, readCache, type Forecast, type Mini } from '#lib/api';
	import {
		condInfo, makeSky, fmtTemp, unitMark, windDir, windWord, hPaToMm, uvInfo,
		dewPoint, humidWord, visKm, cloudWord, dayShort, dayNum, dayLong, isToday,
		relTime, hoursLabel, type Unit
	} from '#lib/weather';
	import SkyIcon from '#lib/components/SkyIcon.svelte';
	import HourlyChart, { type Point, type Metric } from '#lib/components/HourlyChart.svelte';
	import SunArc from '#lib/components/SunArc.svelte';

	let fc = $state<Forecast | null>(null);
	let loading = $state(true);
	let error = $state('');
	let stale = $state(false);
	let updatedAt = $state(0);
	let dayIdx = $state(0);
	let metric = $state<Metric>('temp');
	let rail = $state<Record<string, Mini>>({});
	let ctrl: AbortController | undefined;

	const info = $derived(condInfo(fc?.current.weather_code));
	const isDay = $derived((fc?.current.is_day ?? 1) === 1);
	const uv = $derived(uvInfo(fc?.daily.uv_index_max[dayIdx]));
	const dew = $derived(dewPoint(fc?.current.temperature_2m, fc?.current.relative_humidity_2m));

		const hours = $derived.by<Point[]>(() => {
		if (!fc) return [];
		const date = fc.daily.time[dayIdx];
		const out: Point[] = [];
		fc.hourly.time.forEach((t, i) => {
			if (!t.startsWith(date)) return;
			out.push({
				time: t,
				temp: fc!.hourly.temperature_2m[i],
				feels: fc!.hourly.apparent_temperature[i],
				prob: fc!.hourly.precipitation_probability[i] ?? 0,
				precip: fc!.hourly.precipitation[i] ?? 0,
				wind: fc!.hourly.wind_speed_10m[i],
				hum: fc!.hourly.relative_humidity_2m[i],
				code: fc!.hourly.weather_code[i]
			});
		});
		return out;
	});

    const nowIdx = $derived.by(() => {
		if (!isToday(fc?.daily.time[dayIdx] ?? '')) return -1;
		const h = new Date().getHours();
		return hours.findIndex((p) => Number(p.time.slice(11, 13)) === h);
	});

	// глобальный индекс текущего часа в общем массиве hourly (для видимости)
	const nowGlobal = $derived.by(() => {
		if (!fc) return 0;
		const day = fc.daily.time[dayIdx];
		const h = new Date().getHours();
		const i = fc.hourly.time.findIndex((t) => t.startsWith(day) && Number(t.slice(11, 13)) === h);
		return i >= 0 ? i : 0;
	});

	const weekRange = $derived.by(() => {
		if (!fc) return { min: 0, max: 1 };
		return {
			min: Math.min(...fc.daily.temperature_2m_min),
			max: Math.max(...fc.daily.temperature_2m_max)
		};
	});

	async function load(place: Place) {
		ctrl?.abort();
		ctrl = new AbortController();
		loading = true;
		error = '';
		stale = false;
		try {
			const data = await fetchForecast(place.latitude, place.longitude, ctrl.signal);
			fc = data;
			updatedAt = Date.now();
			dayIdx = 0;
			setTheme(makeSky(data.current.weather_code, data.current.is_day === 1));
		} catch (e) {
			if ((e as Error).name === 'AbortError') return;
			const cached = readCache<Forecast>(place.latitude, place.longitude, true);
			if (cached) {
				fc = cached.data;
				updatedAt = cached.ts;
				stale = true;
				setTheme(makeSky(cached.data.current.weather_code, cached.data.current.is_day === 1));
			} else {
				error = 'Нет свежих данных и нет сохранённой копии. Подключитесь к сети и обновите.';
			}
		} finally {
			loading = false;
		}
	}

	async function loadRail() {
		const list = app.favorites.slice(0, 8);
		await Promise.allSettled(
			list.map(async (c) => {
				try {
					rail[c.id] = await fetchMini(c.latitude, c.longitude);
				} catch {
					const cached = readCache<Mini>(c.latitude, c.longitude, false);
					if (cached) rail[c.id] = cached.data;
				}
			})
		);
	}

	function pickCity(p: Place) {
		setView(p);
		void load(p);
		void loadRail();
	}

	onMount(() => {
		initApp();
		app.route = '/';
		hooks.pickCity = (p) => { void load(p); };

		const onRefresh = () => { if (app.view) { void load(app.view); void loadRail(); } };
		window.addEventListener('WeatherReport:refresh', onRefresh);

		if (app.view) void load(app.view);
		void loadRail();

		return () => {
			window.removeEventListener('WeatherReport:refresh', onRefresh);
			ctrl?.abort();
			hooks.pickCity = undefined;
		};
	});

	function toggleStar() {
		if (!app.view) return;
		if (isFavorite(app.view)) {
			const c = app.favorites.find((x) => x.id === app.view!.id);
			if (c) removeFavorite(c.id);
		} else {
			addFavorite(app.view);
		}
		void loadRail();
	}

	function barStyle(min: number, max: number) {
		const span = Math.max(weekRange.max - weekRange.min, 1);
		const left = ((min - weekRange.min) / span) * 100;
		const width = Math.max(((max - min) / span) * 100, 4);
		return `left:${left}%;width:${width}%`;
	}

	const METRICS: { id: Metric; label: string }[] = [
		{ id: 'temp', label: 'Температура' },
		{ id: 'precip', label: 'Осадки' },
		{ id: 'wind', label: 'Ветер' },
		{ id: 'hum', label: 'Влажность' }
	];
</script>

<svelte:head>
	<title>WeatherReport — прогноз погоды офлайн</title>
	<meta name="description" content="Прогрессивное веб-приложение погоды: почасовой прогноз, неделя, избранные города и работа без интернета." />
</svelte:head>

{#if loading && !fc}
	<div class="skel-grid">
		<div class="skeleton" style:height="330px"></div>
		<div class="skeleton" style:height="330px"></div>
		<div class="skeleton" style:height="260px"></div>
	</div>
{:else if error}
	<div class="glass pad enter">
		<div class="empty">
			<span class="empty-art">📡</span>
			<h3>Данные недоступны</h3>
			<p>{error}</p>
			<div class="row-btn">
				<button class="btn btn-primary" onclick={() => app.view && load(app.view)}>Повторить запрос</button>
				<button class="btn" onclick={() => goto('/favorites')}>Открыть избранное</button>
			</div>
		</div>
	</div>
{:else if fc}
	{@const cur = fc.current}
	{@const d = fc.daily}

	<div class="subnav enter">
		<a href="#now">Сейчас</a>
		<a href="#hours">Почасовой</a>
		<a href="#week">Неделя</a>
		<a href="#cities">Города</a>
		<span class="grow"></span>
		<span class="chip" class:accent={stale}>
			{stale ? '🗂 из кэша' : '🛰 свежие данные'} · {relTime(updatedAt)}
		</span>
	</div>

	<section id="now" class="hero">
		<div class="glass now enter" style:--d="60ms">
			<div class="now-bg" style:background={`radial-gradient(120% 130% at 88% -10%, ${info.sky.accent}44 0%, transparent 58%), radial-gradient(90% 110% at 6% 108%, ${info.sky.accent2}33 0%, transparent 60%)`}></div>
			<div class="now-in">
				<div class="now-top">
					<div>
						<span class="eyebrow">{isDay ? 'День' : 'Ночь'} · {fc.timezone}</span>
						<h1 class="city">{app.view?.name ?? '—'}</h1>
						<p class="region">{[app.view?.admin1, app.view?.country].filter(Boolean).join(' · ')}</p>
					</div>
					<button class="star-big" class:on={app.view ? isFavorite(app.view) : false} onclick={toggleStar} aria-label="В избранное">
						{app.view && isFavorite(app.view) ? '★' : '☆'}
					</button>
				</div>

				<div class="now-main">
					<SkyIcon code={cur.weather_code} {isDay} size={128} />
					<div class="temp-block">
						<div class="temp num">{fmtTemp(cur.temperature_2m, app.unit)}<sup>{unitMark(app.unit)}</sup></div>
						<p class="cond">{info.label}</p>
						<p class="feels">Ощущается как <b>{fmtTemp(cur.apparent_temperature, app.unit)}</b> · макс {fmtTemp(d.temperature_2m_max[0], app.unit)} / мин {fmtTemp(d.temperature_2m_min[0], app.unit)}</p>
					</div>
				</div>

				<div class="chips">
					<span class="chip accent">💨 <b>{Math.round(cur.wind_speed_10m)}</b> км/ч · {windDir(cur.wind_direction_10m)}</span>
					<span class="chip">💧 <b>{cur.relative_humidity_2m}%</b> · {humidWord(cur.relative_humidity_2m)}</span>
					<span class="chip">🌡 <b>{hPaToMm(cur.pressure_msl) ?? '—'}</b> мм рт. ст.</span>
					<span class="chip">☁ <b>{cur.cloud_cover}%</b> · {cloudWord(cur.cloud_cover)}</span>
					<span class="chip">🌧 <b>{cur.precipitation.toFixed(1)}</b> мм/ч</span>
				</div>
			</div>
		</div>

		<div class="side">
			<div class="glass pad enter" style:--d="140ms">
				<SunArc sunrise={d.sunrise[0]} sunset={d.sunset[0]} daylight={d.daylight_duration[0]} now={app.clock} />
			</div>

			<div class="glass pad metrics enter" style:--d="200ms">
				<span class="eyebrow">Детали</span>
				<div class="m-grid">
					<div class="m">
						<span>Ветер</span>
						<b class="num">{Math.round(cur.wind_speed_10m)}<small>км/ч</small></b>
						<div class="wind">
							<i style:transform={`rotate(${cur.wind_direction_10m}deg)`}>↑</i>
							<em>{windDir(cur.wind_direction_10m)} · {windWord(cur.wind_speed_10m)}</em>
						</div>
						<small class="sub">порывы до {Math.round(cur.wind_gusts_10m)} км/ч</small>
					</div>
					<div class="m">
						<span>Влажность</span>
						<b class="num">{cur.relative_humidity_2m}<small>%</small></b>
						<div class="track"><i style:width="{cur.relative_humidity_2m}%" style:background="linear-gradient(90deg,var(--cyan),var(--azure))"></i></div>
						<small class="sub">{humidWord(cur.relative_humidity_2m)}</small>
					</div>
					<div class="m">
						<span>УФ-индекс</span>
						<b class="num">{(d.uv_index_max[dayIdx] ?? 0).toFixed(1)}</b>
						<div class="track"><i style:width="{uv.pct}%" style:background={uv.tone}></i></div>
						<small class="sub" style:color={uv.tone}>{uv.label}</small>
					</div>
					<div class="m">
						<span>Точка росы</span>
						<b class="num">{dew === null ? '—' : fmtTemp(dew, app.unit)}</b>
						<div class="track"><i style:width="{Math.min(100, Math.max(0, ((dew ?? 0) + 20) * 2))}%" style:background="linear-gradient(90deg,var(--lime),var(--cyan))"></i></div>
						<small class="sub">конденсация при охлаждении</small>
					</div>
					<div class="m">
						<span>Видимость</span>
						<b class="num">{visKm(fc.hourly.visibility[nowGlobal])}</b>
						<div class="track"><i style:width="82%" style:background="linear-gradient(90deg,var(--violet),var(--magenta))"></i></div>
						<small class="sub">по данным модели</small>
					</div>
					<div class="m">
						<span>Световой день</span>
						<b class="num">{hoursLabel(d.daylight_duration[dayIdx]).replace(' мин', '')}</b>
						<div class="track"><i style:width="{Math.min(100, ((d.daylight_duration[dayIdx] ?? 0) / 86400) * 100 * 2)}%" style:background="linear-gradient(90deg,var(--amber),var(--magenta))"></i></div>
						<small class="sub">{dayLong(d.time[dayIdx])}</small>
					</div>
				</div>
			</div>
		</div>
	</section>

	<section id="hours" class="glass pad enter" style:--d="260ms">
		<div class="sec-head">
			<div>
				<span class="eyebrow">Почасовой прогноз</span>
				<h2>{isToday(d.time[dayIdx]) ? 'Сегодня' : dayLong(d.time[dayIdx])}, {dayNum(d.time[dayIdx])}</h2>
			</div>
			<div class="seg wrap">
				{#each METRICS as m}
					<button class:on={metric === m.id} onclick={() => (metric = m.id)}>{m.label}</button>
				{/each}
			</div>
		</div>
		<div class="divider" style:margin="16px 0"></div>
		{#key metric + dayIdx}
			<div in:fade={{ duration: 220 }}>
				<HourlyChart points={hours} {metric} unit={app.unit} nowIndex={nowIdx} />
			</div>
		{/key}
	</section>

	<section id="week" class="glass pad enter" style:--d="320ms">
		<div class="sec-head">
			<div>
				<span class="eyebrow">7 дней</span>
				<h2>Неделя вперёд</h2>
			</div>
			<span class="chip">Диапазон {fmtTemp(weekRange.min, app.unit)} … {fmtTemp(weekRange.max, app.unit)}</span>
		</div>
		<div class="divider" style:margin="16px 0"></div>

		<div class="week">
			{#each d.time as date, i (date)}
				{@const ci = condInfo(d.weather_code[i])}
				<button class="day" class:on={dayIdx === i} onclick={() => (dayIdx = i)} in:fly={{ y: 14, duration: 380, delay: i * 45 }}>
					<span class="dname">{isToday(date) ? 'Сегодня' : dayShort(date)}<small>{dayNum(date)}</small></span>
					<span class="dicon"><SkyIcon code={d.weather_code[i]} isDay={true} size={40} /></span>
					<span class="dcond">{ci.label}</span>
					<span class="dbar">
						<i style={barStyle(d.temperature_2m_min[i], d.temperature_2m_max[i])} style:background={`linear-gradient(90deg, ${ci.sky.accent2}, ${ci.sky.accent})`}></i>
					</span>
					<span class="dtemp num"><em>{fmtTemp(d.temperature_2m_min[i], app.unit)}</em><b>{fmtTemp(d.temperature_2m_max[i], app.unit)}</b></span>
					<span class="dmeta">💧{d.precipitation_probability_max[i] ?? 0}% · 💨{Math.round(d.wind_speed_10m_max[i])}</span>
				</button>
			{/each}
		</div>
	</section>

	<section id="cities" class="glass pad enter" style:--d="380ms">
		<div class="sec-head">
			<div>
				<span class="eyebrow">Быстрое переключение</span>
				<h2>Избранные города</h2>
			</div>
			<button class="btn btn-sm" onclick={() => goto('/favorites')}>Управлять →</button>
		</div>
		<div class="divider" style:margin="16px 0"></div>

		{#if !app.favorites.length}
			<div class="empty">
				<span class="empty-art">⭐</span>
				<h3>Список пуст</h3>
				<p>Добавьте города — они сохранятся на устройстве и будут доступны офлайн.</p>
				<button class="btn btn-primary" onclick={() => (app.searchOpen = true)}>Найти город</button>
			</div>
		{:else}
			<div class="rail">
				{#each app.favorites.slice(0, 8) as c, i (c.id)}
					{@const m = rail[c.id]}
					<button class="rcard" class:on={app.view?.id === c.id} onclick={() => pickCity(c)} in:fly={{ y: 16, duration: 360, delay: i * 40 }}>
						<span class="rname">{c.name}<small>{c.country}</small></span>
						{#if m}
							<SkyIcon code={m.weather_code} isDay={m.is_day === 1} size={38} />
							<span class="rtemp num">{fmtTemp(m.temperature_2m, app.unit)}</span>
						{:else}
							<span class="skeleton" style:width="38px" style:height="38px" style:border-radius="50%"></span>
							<span class="skeleton" style:width="46px" style:height="20px"></span>
						{/if}
					</button>
				{/each}
				<button class="rcard add" onclick={() => (app.searchOpen = true)}>
					<span class="plus">＋</span>
					<span class="rname">Добавить<small>поиск города</small></span>
				</button>
			</div>
		{/if}
	</section>
{/if}

<style>
	.skel-grid { display: grid; gap: 16px; grid-template-columns: 1.4fr 1fr; }
	.skel-grid > :last-child { grid-column: 1 / -1; }
	@media (max-width: 900px) { .skel-grid { grid-template-columns: 1fr; } }

	.subnav {
		position: sticky; top: calc(var(--nav-h) + 8px); z-index: 30;
		display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
		padding: 8px; margin-bottom: 18px; border-radius: 99px;
		border: 1px solid var(--line); background: rgba(6,10,26,0.82); backdrop-filter: blur(14px);
	}
	.subnav a { padding: 8px 14px; border-radius: 99px; font-size: 13px; font-weight: 700; color: var(--text-dim); transition: all 160ms; }
	.subnav a:hover { color: var(--text); background: rgba(146,172,235,0.12); }
	.subnav .grow { flex: 1; }

	.hero { display: grid; grid-template-columns: 1.25fr 1fr; gap: 16px; margin-bottom: 16px; }
	@media (max-width: 1040px) { .hero { grid-template-columns: 1fr; } }

	.now { border-radius: var(--r-xl); }
	.now-bg { position: absolute; inset: 0; transition: background 800ms ease; }
	.now-in { position: relative; padding: clamp(20px, 2.6vw, 32px); display: grid; gap: 20px; }
	.now-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
	.city { font-size: clamp(28px, 4vw, 44px); margin-top: 8px; }
	.region { color: var(--text-dim); font-size: 13.5px; margin-top: 4px; }
	.star-big { border: 0; background: transparent; font-size: 32px; line-height: 1; color: var(--muted); cursor: pointer; transition: transform 180ms, color 180ms; }
	.star-big:hover { transform: scale(1.18) rotate(8deg); color: var(--amber); }
	.star-big.on { color: var(--amber); filter: drop-shadow(0 4px 14px rgba(255,176,32,0.6)); }

	.now-main { display: flex; align-items: center; gap: clamp(12px, 2vw, 26px); flex-wrap: wrap; }
	.temp-block { min-width: 0; }
	.temp { font-size: clamp(62px, 10vw, 112px); font-weight: 800; line-height: 0.9; }
	.temp sup { font-size: 0.24em; font-weight: 700; vertical-align: super; color: var(--text-dim); margin-left: 4px; letter-spacing: 0; }
	.cond { font-size: clamp(17px, 2vw, 22px); font-weight: 700; margin-top: 8px; }
	.feels { color: var(--text-dim); font-size: 13.5px; margin-top: 5px; }
	.feels b { color: var(--text); }
	.chips { display: flex; flex-wrap: wrap; gap: 8px; }

	.side { display: grid; gap: 16px; align-content: start; }
	.metrics { display: grid; gap: 14px; }
	.m-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); gap: 10px; }
	.m { padding: 13px; border-radius: var(--r-md); background: rgba(146,172,235,0.07); border: 1px solid var(--line); display: grid; gap: 6px; }
	.m > span { font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
	.m b { font-size: 26px; font-weight: 800; }
	.m b small { font-size: 12px; font-weight: 700; color: var(--text-dim); margin-left: 3px; }
	.m .sub { font-size: 11px; color: var(--muted); }
	.track { height: 6px; border-radius: 99px; background: rgba(146,172,235,0.16); overflow: hidden; }
	.track i { display: block; height: 100%; border-radius: 99px; transition: width 600ms cubic-bezier(0.16,1,0.3,1); }
	.wind { display: flex; align-items: center; gap: 8px; }
	.wind i { font-style: normal; font-size: 17px; color: var(--accent); transition: transform 600ms cubic-bezier(0.16,1,0.3,1); }
	.wind em { font-style: normal; font-size: 11.5px; color: var(--text-dim); font-weight: 600; }

	.sec-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
	.sec-head h2 { font-size: clamp(20px, 2.4vw, 27px); margin-top: 8px; }
	.seg.wrap { flex-wrap: wrap; }
	#hours, #week, #cities { margin-bottom: 16px; }

	.week { display: grid; gap: 6px; }
	.day {
		display: grid; align-items: center; gap: 12px; text-align: left; width: 100%;
		grid-template-columns: 108px 44px minmax(90px, 1.1fr) minmax(90px, 2fr) 108px 128px;
		padding: 11px 13px; border-radius: var(--r-md); cursor: pointer;
		border: 1px solid transparent; background: rgba(146,172,235,0.05); transition: all 180ms;
	}
	.day:hover { background: rgba(146,172,235,0.12); border-color: var(--line-strong); transform: translateX(3px); }
	.day.on { border-color: var(--accent); background: linear-gradient(100deg, color-mix(in srgb, var(--accent) 18%, transparent), transparent); }
	.dname { display: grid; font-weight: 800; font-size: 14px; text-transform: capitalize; }
	.dname small { font-weight: 600; font-size: 11px; color: var(--muted); text-transform: none; }
	.dicon { display: grid; place-items: center; }
	.dcond { font-size: 12.5px; color: var(--text-dim); }
	.dbar { position: relative; height: 8px; border-radius: 99px; background: rgba(146,172,235,0.16); }
	.dbar i { position: absolute; top: 0; height: 100%; border-radius: 99px; box-shadow: 0 0 12px -2px currentColor; }
	.dtemp { display: flex; gap: 10px; justify-content: flex-end; font-size: 15px; }
	.dtemp em { font-style: normal; color: var(--muted); }
	.dtemp b { font-weight: 800; }
	.dmeta { font-size: 11.5px; color: var(--muted); text-align: right; }
	@media (max-width: 900px) {
		.day { grid-template-columns: 92px 36px 1fr 96px; row-gap: 8px; }
		.dcond, .dmeta { display: none; }
	}

	.rail { display: grid; grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); gap: 10px; }
	.rcard {
		display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 8px;
		padding: 14px; border-radius: var(--r-md); cursor: pointer; text-align: left;
		border: 1px solid var(--line); background: rgba(146,172,235,0.06); transition: all 180ms;
	}
	.rcard:hover { transform: translateY(-3px); border-color: var(--accent); background: rgba(146,172,235,0.12); }
	.rcard.on { border-color: var(--accent); background: linear-gradient(130deg, color-mix(in srgb, var(--accent) 20%, transparent), transparent); }
	.rname { display: grid; font-weight: 800; font-size: 14px; grid-column: 1 / -1; }
	.rname small { font-weight: 600; font-size: 11px; color: var(--muted); }
	.rtemp { font-size: 24px; font-weight: 800; }
	.rcard.add { place-items: center; grid-template-columns: 1fr; text-align: center; border-style: dashed; }
	.plus { font-size: 26px; color: var(--accent); }
	.row-btn { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
    	@media (max-width: 900px) {
		.hero { grid-template-columns: 1fr; }
		.skel-grid { grid-template-columns: 1fr; }
	}

	@media (max-width: 620px) {
		/* Поднавигация — одна прокручиваемая строка вместо переносов */
		.subnav {
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
			border-radius: 16px;
			padding: 6px;
			gap: 2px;
		}
		.subnav::-webkit-scrollbar { display: none; }
		.subnav a { flex: none; padding: 7px 12px; font-size: 12.5px; }
		.subnav .grow { flex: none; width: 4px; }
		.subnav .chip { flex: none; font-size: 11px; padding: 6px 10px; }

		/* Герой: иконка и температура в одну строку, без пустой дыры справа */
		.now-in { padding: 16px; gap: 14px; }
		.now-main { flex-wrap: nowrap; gap: 12px; }
		.now-main .sky-icon { width: 72px; height: 72px; flex: none; }
		.temp { font-size: clamp(52px, 15vw, 76px); }
		.cond { font-size: 16px; }
		.feels { font-size: 12.5px; }
		.chips { gap: 6px; }

		/* Неделя: ужимаем колонки, второстепенное скрываем */
		.day {
			grid-template-columns: 74px 30px 1fr 88px;
			gap: 8px;
			padding: 9px 10px;
		}
		.dcond,
		.dmeta { display: none; }
		.dname { font-size: 12.5px; }
		.dname small { font-size: 10px; }
		.dtemp { font-size: 13px; gap: 7px; }
		.dicon .sky-icon { width: 30px; height: 30px; }
		.rail { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
	}

	@media (max-width: 380px) {
		.now-main .sky-icon { width: 60px; height: 60px; }
		.temp { font-size: 48px; }
	}
</style>