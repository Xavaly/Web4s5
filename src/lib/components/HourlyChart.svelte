<script lang="ts">
	// SVG-график: кривая, область, столбцы осадков, курсор.
	// ВАЖНО: $derived.by(() => ...) возвращает ЗНАЧЕНИЕ (не функцию),
	// поэтому в шаблоне пишем {line}, {area}, {ticks} БЕЗ скобок.
	import { fmtTemp, hourOf, type Unit } from '#lib/weather';

	export interface Point {
		time: string;
		temp: number;
		feels: number;
		prob: number;
		precip: number;
		wind: number;
		hum: number;
		code: number;
	}
	export type Metric = 'temp' | 'precip' | 'wind' | 'hum';

	let {
		points,
		metric = 'temp',
		unit = 'c',
		nowIndex = -1
	}: { points: Point[]; metric?: Metric; unit?: Unit; nowIndex?: number } = $props();

	const W = 760, H = 230, PL = 44, PR = 18, PT = 26, PB = 34;
	let hover = $state(-1);
	let box = $state<HTMLDivElement | null>(null);

	const conf = $derived(
		metric === 'temp'
			? { key: 'temp' as const, label: 'Температура', suffix: unit === 'c' ? '°C' : '°F', a: '#ffb020', b: '#ff2d9b', c: '#22e0ff' }
			: metric === 'precip'
				? { key: 'prob' as const, label: 'Вероятность осадков', suffix: '%', a: '#22e0ff', b: '#2f6bff', c: '#7c4dff' }
				: metric === 'wind'
					? { key: 'wind' as const, label: 'Скорость ветра', suffix: 'км/ч', a: '#9dff4d', b: '#3ddc84', c: '#22e0ff' }
					: { key: 'hum' as const, label: 'Влажность', suffix: '%', a: '#38bdf8', b: '#7c4dff', c: '#ff2d9b' }
	);

	const vals = $derived(points.map((p) => (metric === 'temp' && unit === 'f' ? p.temp * 1.8 + 32 : p[conf.key])));
	const lo = $derived(vals.length ? Math.min(...vals) : 0);
	const hi = $derived(vals.length ? Math.max(...vals) : 1);
	const span = $derived(Math.max(hi - lo, metric === 'precip' || metric === 'hum' ? 20 : 4));
	const bottom = $derived(metric === 'precip' || metric === 'hum' ? 0 : lo - span * 0.18);
	const top = $derived(hi + span * 0.2);

	const x = (i: number) => PL + (i * (W - PL - PR)) / Math.max(points.length - 1, 1);
	const y = (v: number) => PT + (H - PT - PB) * (1 - (v - bottom) / Math.max(top - bottom, 0.001));

	const coords = $derived(vals.map((v, i) => [x(i), y(v)] as [number, number]));

	const line = $derived.by(() => {
		const p = coords;
		if (!p.length) return '';
		let d = `M ${p[0][0]} ${p[0][1]}`;
		for (let i = 0; i < p.length - 1; i++) {
			const [x0, y0] = p[i];
			const [x1, y1] = p[i + 1];
			const mx = (x0 + x1) / 2;
			d += ` C ${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
		}
		return d;
	});

	const area = $derived.by(() =>
		line ? `${line} L ${x(vals.length - 1)} ${H - PB} L ${PL} ${H - PB} Z` : ''
	);

	const ticks = $derived.by(() => {
		const out: { v: number; y: number }[] = [];
		for (let i = 0; i <= 3; i++) {
			const v = bottom + ((top - bottom) * i) / 3;
			out.push({ v, y: y(v) });
		}
		return out;
	});

	const minI = $derived(vals.indexOf(lo));
	const maxI = $derived(vals.indexOf(hi));
	const uid = Math.random().toString(36).slice(2, 8);

	function move(e: PointerEvent) {
		if (!box || !points.length) return;
		const r = box.getBoundingClientRect();
		const rel = ((e.clientX - r.left) / r.width) * W;
		const i = Math.round(((rel - PL) / (W - PL - PR)) * (points.length - 1));
		hover = Math.max(0, Math.min(points.length - 1, i));
	}
	function fmt(v: number) {
		return metric === 'temp' ? `${Math.round(v)}°` : `${Math.round(v)}${conf.suffix === '%' ? '%' : ''}`;
	}
</script>

<div class="chart-wrap">
	<div class="chart-head">
		<span class="eyebrow">{conf.label}</span>
		<div class="legend">
			<span><i style:background={conf.a}></i>{metric === 'precip' ? 'шанс' : 'значение'}</span>
			{#if metric === 'temp'}<span><i style:background="#22e0ff"></i>осадки, %</span>{/if}
			{#if nowIndex >= 0}<span><i style:background="var(--magenta)"></i>сейчас</span>{/if}
		</div>
	</div>

	<div
		class="chart-box"
		bind:this={box}
		onpointermove={move}
		onpointerleave={() => (hover = -1)}
		role="img"
		aria-label="График почасового прогноза"
	>
		<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" class="chart">
			<defs>
				<linearGradient id={`ln-${uid}`} x1="0" y1="0" x2="1" y2="0">
					<stop offset="0%" stop-color={conf.a} />
					<stop offset="52%" stop-color={conf.b} />
					<stop offset="100%" stop-color={conf.c} />
				</linearGradient>
				<linearGradient id={`ar-${uid}`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color={conf.b} stop-opacity="0.42" />
					<stop offset="100%" stop-color={conf.b} stop-opacity="0" />
				</linearGradient>
			</defs>

			{#each ticks as t}
				<line x1={PL} x2={W - PR} y1={t.y} y2={t.y} stroke="rgba(146,172,235,0.14)" stroke-dasharray="3 6" />
				<text x={PL - 9} y={t.y + 4} text-anchor="end" class="ax">{Math.round(t.v)}</text>
			{/each}

			{#if metric === 'temp'}
				{#each points as p, i}
					<rect
						x={x(i) - 5} y={H - PB - (p.prob / 100) * 54} width="10"
						height={Math.max((p.prob / 100) * 54, p.prob > 0 ? 2 : 0)}
						rx="3" fill="#22e0ff" opacity={0.16 + (p.prob / 100) * 0.5}
					/>
				{/each}
			{/if}

			{#if metric === 'precip'}
				{#each points as p, i}
					<rect x={x(i) - 7} y={y(p.prob)} width="14" height={Math.max(H - PB - y(p.prob), 1)} rx="4" fill={`url(#ln-${uid})`} opacity="0.85" />
				{/each}
			{:else}
				<path d={area} fill={`url(#ar-${uid})`} />
				<path d={line} fill="none" stroke={`url(#ln-${uid})`} stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke" />
			{/if}

			{#if nowIndex >= 0 && nowIndex < points.length}
				<line x1={x(nowIndex)} x2={x(nowIndex)} y1={PT - 8} y2={H - PB} stroke="var(--magenta)" stroke-width="1.5" stroke-dasharray="4 4" />
				<circle cx={x(nowIndex)} cy={PT - 10} r="3.5" fill="var(--magenta)" />
			{/if}

			{#if metric !== 'precip' && vals.length}
				<circle cx={x(maxI)} cy={y(hi)} r="4.5" fill={conf.a} stroke="#04060f" stroke-width="2" />
				<text x={x(maxI)} y={y(hi) - 12} text-anchor="middle" class="lbl">{fmt(hi)}</text>
				<circle cx={x(minI)} cy={y(lo)} r="4.5" fill={conf.c} stroke="#04060f" stroke-width="2" />
				<text x={x(minI)} y={y(lo) + 20} text-anchor="middle" class="lbl">{fmt(lo)}</text>
			{/if}

			{#each points as p, i}
				{#if i % 3 === 0}
					<text x={x(i)} y={H - 10} text-anchor="middle" class="ax">{hourOf(p.time)}</text>
				{/if}
			{/each}

			{#if hover >= 0 && hover < points.length}
				<line x1={x(hover)} x2={x(hover)} y1={PT - 6} y2={H - PB} stroke="var(--glow)" stroke-width="1.5" opacity="0.7" />
				<circle cx={x(hover)} cy={y(vals[hover])} r="6" fill="#fff" stroke={conf.b} stroke-width="3" />
			{/if}
		</svg>

		{#if hover >= 0 && hover < points.length}
			<div class="tip" style:left="{(x(hover) / W) * 100}%">
				<b class="tnum">{hourOf(points[hover].time)}</b>
				<span class="big tnum">{fmt(vals[hover])}{metric === 'wind' ? ' км/ч' : ''}</span>
				{#if metric === 'temp'}
					<span>ощущается {fmtTemp(points[hover].feels, unit)}</span>
					<span>осадки {points[hover].prob}%</span>
				{:else if metric === 'precip'}
					<span>{points[hover].precip.toFixed(1)} мм</span>
				{:else if metric === 'wind'}
					<span>порывы сильнее</span>
				{:else}
					<span>относительная</span>
				{/if}
			</div>
		{/if}
	</div>

	<div class="hours">
		{#each points as p, i}
			<button class="hour" class:on={i === nowIndex} onclick={() => (hover = i)} aria-label={`Показать ${hourOf(p.time)}`}>
				<span class="h tnum">{hourOf(p.time)}</span>
				<span class="v tnum">{fmt(vals[i])}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.chart-wrap { display: grid; gap: 12px; }
	.chart-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
	.legend { display: flex; gap: 14px; font-size: 11.5px; color: var(--muted); font-weight: 600; }
	.legend span { display: inline-flex; align-items: center; gap: 6px; }
	.legend i { width: 10px; height: 10px; border-radius: 3px; }
	.chart-box { position: relative; }
	.chart { width: 100%; height: clamp(190px, 26vw, 250px); display: block; touch-action: pan-y; }
	.ax { fill: #7f8fb8; font-size: 11px; font-weight: 600; font-family: var(--font); }
	.lbl { fill: #e9efff; font-size: 13px; font-weight: 800; font-family: var(--font); }
	.tip {
		position: absolute; top: 4px; transform: translateX(-50%); pointer-events: none;
		display: grid; gap: 1px; padding: 9px 12px; border-radius: 12px; min-width: 104px;
		background: rgba(6,10,26,0.96); border: 1px solid var(--line-strong); box-shadow: var(--shadow);
		font-size: 11.5px; color: var(--text-dim); text-align: center; z-index: 3;
	}
	.tip b { font-size: 11px; color: var(--muted); letter-spacing: 0.06em; }
	.tip .big { font-size: 19px; font-weight: 800; color: var(--text); }
	.hours { display: flex; gap: 6px; overflow-x: auto; padding: 4px 2px 10px; scroll-snap-type: x proximity; }
	.hour {
		flex: none; scroll-snap-align: center; display: grid; gap: 3px; place-items: center;
		min-width: 60px; padding: 9px 6px; border-radius: 12px; cursor: pointer;
		border: 1px solid var(--line); background: rgba(146,172,235,0.06); transition: all 160ms;
	}
	.hour:hover { border-color: var(--accent); transform: translateY(-2px); }
	.hour.on { border-color: var(--magenta); background: rgba(255,45,155,0.14); }
	.hour .h { font-size: 11px; color: var(--muted); font-weight: 700; }
	.hour .v { font-size: 14px; font-weight: 800; }
</style>