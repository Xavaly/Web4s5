<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import type { LayoutProps } from './$types';
	import { app, initApp, setUnit, closeToast, pushToast } from '#lib/store.svelte';
	import { cacheCount } from '#lib/api';
	import CitySearch from '#lib/components/CitySearch.svelte';

	let { children }: LayoutProps = $props();

	let progress = $state(0);
	let bip: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null = null;
	let refreshing = $state(false);
	let clockTimer: ReturnType<typeof setInterval> | undefined;

	const stars = Array.from({ length: 46 }, (_, i) => ({
		left: (i * 37.7) % 100,
		top: (i * 23.3) % 78,
		delay: (i % 9) * 0.42
	}));

	const timeStr = $derived(
		new Date(app.clock).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
	);

	onMount(() => {
		initApp();

		const onScroll = () => {
			const h = document.documentElement.scrollHeight - window.innerHeight;
			progress = h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0;
		};
		const onOnline = () => { app.online = true; pushToast('Соединение восстановлено', 'success'); };
		const onOffline = () => { app.online = false; pushToast('Офлайн-режим: показываем сохранённые данные', 'warning'); };
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); app.searchOpen = !app.searchOpen; }
		};
		const onBip = (e: Event) => { e.preventDefault(); bip = e as unknown as typeof bip; app.installable = true; };

		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('online', onOnline);
		window.addEventListener('offline', onOffline);
		window.addEventListener('keydown', onKey);
		window.addEventListener('beforeinstallprompt', onBip);
		onScroll();
		clockTimer = setInterval(() => (app.clock = Date.now()), 1000);

		return () => {
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('online', onOnline);
			window.removeEventListener('offline', onOffline);
			window.removeEventListener('keydown', onKey);
			window.removeEventListener('beforeinstallprompt', onBip);
			clearInterval(clockTimer);
		};
	});

	async function install() {
		if (!bip) { pushToast('Установка доступна из меню браузера («Установить приложение»)', 'info'); return; }
		await bip.prompt();
		const res = await bip.userChoice;
		if (res.outcome === 'accepted') { pushToast('WeatherReport установлен на устройство', 'success'); app.installable = false; }
		bip = null;
	}

	function reload() {
		refreshing = true;
		window.dispatchEvent(new CustomEvent('WeatherReport:refresh'));
		setTimeout(() => (refreshing = false), 900);
	}
</script>

<div
	class="sky"
	style:--accent={app.theme.accent}
	style:--accent-2={app.theme.accent2}
	style:--s1={app.theme.s1}
	style:--s2={app.theme.s2}
	style:--s3={app.theme.s3}
	style:--glow={app.theme.glow}
>
	<div class="sky-base"></div>
	<div class="blob blob-a"></div>
	<div class="blob blob-b"></div>
	<div class="blob blob-c"></div>
	<div class="stars" class:on={app.theme.night}>
		{#each stars as s}
			<i style:left="{s.left}%" style:top="{s.top}%" style:animation-delay="{s.delay}s"></i>
		{/each}
	</div>
</div>
<div class="grain"></div>
<div class="vignette"></div>

<div
	class="root"
	style:--accent={app.theme.accent}
	style:--accent-2={app.theme.accent2}
	style:--glow={app.theme.glow}
>
	<header class="nav">
		<a href="/" class="brand">
			<span class="brand-mark">
				<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#05070f" stroke-width="2.4" stroke-linecap="round">
					<circle cx="9" cy="9" r="3.4" fill="#05070f" stroke="none" />
					<path d="M6.5 18h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.4" />
				</svg>
			</span>
			<span>WeatherReport<small>PWA · Open-Meteo</small></span>
		</a>

		<nav class="nav-links">
			<a href="/" class="nav-link" class:on={app.route === '/'}>Обзор</a>
			<a href="/favorites" class="nav-link" class:on={app.route === '/favorites'}>
				Избранное · {app.favorites.length}
			</a>
		</nav>

		<span class="nav-spacer"></span>

		<button class="search-trigger" onclick={() => (app.searchOpen = true)} aria-label="Поиск города">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
			<span>Найти город</span><kbd>⌘K</kbd>
		</button>

		<div class="seg" role="group" aria-label="Единицы температуры">
			<button class:on={app.unit === 'c'} onclick={() => setUnit('c')}>°C</button>
			<button class:on={app.unit === 'f'} onclick={() => setUnit('f')}>°F</button>
		</div>

		<button class="icon-btn" class:spin={refreshing} onclick={reload} aria-label="Обновить данные" title="Обновить">
			<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.6 6" /><path d="M20 4v7h-7" /></svg>
		</button>

		<button class="icon-btn" onclick={install} aria-label="Установить приложение" title="Установить PWA">
			<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3v12" /><path d="m7.5 10.5 4.5 4.5 4.5-4.5" /><path d="M4 20h16" /></svg>
		</button>

		<span class="status-dot" class:off={!app.online} title={app.online ? 'Сеть доступна' : 'Офлайн'}>
			<i></i><span>{app.online ? 'онлайн' : 'офлайн'}</span>
		</span>

		<div class="nav-progress" style:width="{progress}%"></div>
	</header>

	<div class="shell">
		{@render children()}

		<footer class="foot">
			<span>WeatherReport · прогрессивное веб-приложение · SvelteKit + Svelte 5</span>
			<span class="tnum">{timeStr} · в кэше {cacheCount()} прогноз(ов) · данные <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></span>
		</footer>
	</div>
</div>

<CitySearch />

<div class="toasts" aria-live="polite">
	{#each app.toasts as t (t.id)}
		<div class="toast {t.kind}" transition:fly={{ x: 40, duration: 260 }}>
			<p>{t.text}</p>
			{#if t.actionLabel}
				<button onclick={() => { t.action?.(); closeToast(t.id); }}>{t.actionLabel}</button>
			{/if}
			<button class="x" onclick={() => closeToast(t.id)} aria-label="Закрыть">✕</button>
		</div>
	{/each}
</div>

<style>
	.root { position: relative; z-index: 1; }
</style>