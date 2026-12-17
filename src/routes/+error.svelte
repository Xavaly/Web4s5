<script lang="ts">
	// Брендовая страница ошибки вместо стандартной «500 Internal Error».
	// Не зависит от $app-модулей и от алиасов — работает даже если стор не инициализирован.
	let offline = $state(false);

	$effect(() => {
		offline = typeof navigator !== 'undefined' && !navigator.onLine;
	});
</script>

<svelte:head>
	<title>Сбой — WeatherReport</title>
</svelte:head>

<div class="wrap">
	<div class="card">
		<div class="art" aria-hidden="true">🛰️</div>
		<p class="eyebrow">WeatherReport · PWA</p>
		<h1>Не удалось открыть экран</h1>
		<p class="lead">
			{#if offline}
				Устройство сейчас без сети. Приложение работает офлайн, но этот экран ещё ни разу не
				открывался, поэтому его копии нет в кэше.
			{:else}
				Что-то пошло не так при отрисовке. Данные избранных городов не потеряны — они хранятся
				на устройстве.
			{/if}
		</p>

		<div class="actions">
			<button class="btn primary" onclick={() => location.reload()}>↻ Повторить</button>
			<a class="btn" href="/">Обзор погоды</a>
			<a class="btn" href="/favorites">Избранные города</a>
		</div>

		<p class="hint">
			Если ошибка повторяется — откройте DevTools → Application → Storage → Clear site data
			и обновите страницу.
		</p>
	</div>
</div>

<style>
	.wrap {
		min-height: 70vh;
		display: grid;
		place-items: center;
		padding: 24px 16px;
		font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
		color: #e9efff;
	}
	.card {
		position: relative;
		width: min(620px, 100%);
		padding: clamp(24px, 4vw, 44px);
		border-radius: 28px;
		border: 1px solid rgba(146, 172, 235, 0.22);
		background:
			radial-gradient(120% 130% at 90% -10%, rgba(255, 45, 155, 0.22), transparent 58%),
			radial-gradient(100% 120% at 0% 110%, rgba(34, 224, 255, 0.18), transparent 60%),
			rgba(12, 18, 42, 0.86);
		box-shadow: 0 30px 70px -30px rgba(2, 6, 20, 0.95);
		text-align: center;
		display: grid;
		gap: 14px;
		justify-items: center;
		animation: rise 620ms cubic-bezier(0.16, 1, 0.3, 1) both;
	}
	@keyframes rise {
		from { opacity: 0; transform: translateY(22px) scale(0.985); }
		to { opacity: 1; transform: none; }
	}
	.art {
		font-size: 58px;
		filter: drop-shadow(0 12px 26px rgba(125, 211, 252, 0.55));
		animation: bob 4s ease-in-out infinite;
	}
	@keyframes bob {
		0%, 100% { transform: translateY(0); }
		50% { transform: translateY(-10px); }
	}
	.eyebrow {
		margin: 0;
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: #7f8fb8;
	}
	h1 {
		margin: 0;
		font-size: clamp(24px, 4vw, 36px);
		font-weight: 800;
		letter-spacing: -0.03em;
		line-height: 1.1;
	}
	.lead {
		margin: 0;
		max-width: 48ch;
		color: #a8b6da;
		font-size: 14.5px;
		line-height: 1.6;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		justify-content: center;
		margin-top: 6px;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 11px 18px;
		border-radius: 12px;
		border: 1px solid rgba(146, 172, 235, 0.3);
		background: rgba(22, 31, 66, 0.78);
		color: #e9efff;
		font: inherit;
		font-size: 14px;
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
		transition: transform 160ms, border-color 160ms, box-shadow 160ms;
	}
	.btn:hover {
		transform: translateY(-2px);
		border-color: #38bdf8;
	}
	.btn:active { transform: translateY(0) scale(0.98); }
	.primary {
		border-color: transparent;
		color: #05070f;
		background: linear-gradient(120deg, #38bdf8, #7dd3fc);
		box-shadow: 0 14px 32px -14px #7dd3fc;
	}
	.hint {
		margin: 4px 0 0;
		font-size: 11.5px;
		color: #7f8fb8;
		max-width: 52ch;
	}
	@media (prefers-reduced-motion: reduce) {
		.card, .art { animation: none; }
	}
</style>