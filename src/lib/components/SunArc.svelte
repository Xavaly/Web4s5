<script lang="ts">
	// Дуга солнца: положение светила считается от реального времени восхода/захода.
	// span === null означает полярный режим или отсутствие данных — тогда дуга не рисуется.
	import { durLeft, hoursLabel, hourOf } from '#lib/weather';

	let {
		sunrise,
		sunset,
		daylight,
		now
	}: { sunrise?: string; sunset?: string; daylight?: number; now: number } = $props();

	const R = 78, CX = 100, CY = 96;

	const span = $derived.by(() => {
		if (!sunrise || !sunset) return null;
		const a = new Date(sunrise).getTime();
		const b = new Date(sunset).getTime();
		if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
		return { a, b };
	});

	const polar = $derived(span === null);
	const progress = $derived(span ? (now - span.a) / (span.b - span.a) : 0);
	const clamped = $derived(Math.max(0, Math.min(1, progress)));
	const angle = $derived(Math.PI * (1 - clamped));
	const px = $derived(CX + R * Math.cos(angle));
	const py = $derived(CY - R * Math.sin(angle));
	const arcLen = Math.PI * R;
</script>

<div class="sun">
	<div class="head">
		<span class="eyebrow">Солнце</span>
		<span class="chip">{hoursLabel(daylight)} света</span>
	</div>

	{#if polar}
		<div class="polar">
			<span>🌌</span>
			<p>Полярный режим: солнце не пересекает горизонт в эти сутки.</p>
		</div>
	{:else}
		<svg viewBox="0 0 200 116" class="arc">
			<defs>
				<linearGradient id="arcg" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0%" stop-color="#7c4dff" />
					<stop offset="35%" stop-color="#ffb020" />
					<stop offset="65%" stop-color="#ff6a2d" />
					<stop offset="100%" stop-color="#ff2d9b" />
				</linearGradient>
				<filter id="sglow" x="-80%" y="-80%" width="260%" height="260%">
					<feGaussianBlur stdDeviation="5" result="b" />
					<feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
				</filter>
			</defs>
			<path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} fill="none" stroke="rgba(146,172,235,0.18)" stroke-width="7" stroke-linecap="round" />
			<path
				d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
				fill="none" stroke="url(#arcg)" stroke-width="7" stroke-linecap="round"
				stroke-dasharray={arcLen} stroke-dashoffset={arcLen * (1 - clamped)}
			/>
			<line x1="10" x2="190" y1={CY} y2={CY} stroke="rgba(146,172,235,0.28)" stroke-dasharray="2 5" />
			<g filter="url(#sglow)">
				<circle cx={px} cy={py} r="9" fill="#fff3c4" />
				<circle cx={px} cy={py} r="15" fill="var(--amber)" opacity="0.28" />
			</g>
			<text x={CX - R} y={CY + 17} text-anchor="middle" class="t">{sunrise ? hourOf(sunrise) : '—'}</text>
			<text x={CX + R} y={CY + 17} text-anchor="middle" class="t">{sunset ? hourOf(sunset) : '—'}</text>
		</svg>

		<div class="row">
			<div><span>Восход</span><b class="tnum">{sunrise ? hourOf(sunrise) : '—'}</b></div>
			<div class="mid">
				{#if progress >= 0 && progress <= 1}
					<span>До заката</span><b>{sunset ? durLeft(sunset, now) : '—'}</b>
				{:else if progress < 0}
					<span>До восхода</span><b>{sunrise ? durLeft(sunrise, now) : '—'}</b>
				{:else}
					<span>Солнце село</span><b>ночь</b>
				{/if}
			</div>
			<div><span>Заход</span><b class="tnum">{sunset ? hourOf(sunset) : '—'}</b></div>
		</div>
	{/if}
</div>

<style>
	.sun { display: grid; gap: 12px; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.arc { width: 100%; height: auto; display: block; }
	.t { fill: #7f8fb8; font-size: 11px; font-weight: 700; font-family: var(--font); }
	.row { display: grid; grid-template-columns: 1fr 1.2fr 1fr; gap: 8px; text-align: center; }
	.row div { display: grid; gap: 2px; padding: 9px 6px; border-radius: 12px; background: rgba(146,172,235,0.07); border: 1px solid var(--line); }
	.row span { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); font-weight: 700; }
	.row b { font-size: 14px; }
	.mid { background: linear-gradient(140deg, rgba(255,176,32,0.16), rgba(255,45,155,0.12)) !important; border-color: rgba(255,176,32,0.32) !important; }
	.polar { display: grid; place-items: center; gap: 8px; padding: 22px; text-align: center; color: var(--text-dim); font-size: 13px; }
	.polar span { font-size: 38px; }
</style>