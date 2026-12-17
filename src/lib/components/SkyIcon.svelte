<script lang="ts">
	// Живая SVG-иконка явления: лучи вращаются, облака плывут, капли падают,
	// молния вспыхивает. Всё на CSS-анимациях — ноль зависимостей.
	import { condInfo } from '#lib/weather';

	let { code = 0, isDay = true, size = 96 }: { code?: number; isDay?: boolean; size?: number } = $props();
	const info = $derived(condInfo(code));
	const c = $derived(info.cond);
	const uid = Math.random().toString(36).slice(2, 8);
</script>

<svg viewBox="0 0 100 100" width={size} height={size} class="sky-icon" role="img" aria-label={info.label}>
	<defs>
		<radialGradient id={`sun-${uid}`} cx="50%" cy="50%">
			<stop offset="0%" stop-color="#fff3c4" />
			<stop offset="55%" stop-color="var(--amber)" />
			<stop offset="100%" stop-color="#ff6a2d" />
		</radialGradient>
		<linearGradient id={`cl-${uid}`} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0%" stop-color="#f3f7ff" />
			<stop offset="100%" stop-color="#a9bde6" />
		</linearGradient>
		<linearGradient id={`dr-${uid}`} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0%" stop-color="var(--cyan)" />
			<stop offset="100%" stop-color="var(--azure)" />
		</linearGradient>
		<filter id={`gl-${uid}`} x="-60%" y="-60%" width="220%" height="220%">
			<feGaussianBlur stdDeviation="4" result="b" />
			<feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
		</filter>
	</defs>

	{#if c === 'clear' || c === 'partly'}
		<g class="sun-wrap" filter={`url(#gl-${uid})`}>
			{#if isDay}
				<g class="rays">
					{#each Array(12) as _, i}
						<rect x="49" y="6" width="2" height="9" rx="1" fill="var(--amber)" opacity="0.85" transform={`rotate(${i * 30} 50 50)`} />
					{/each}
				</g>
				<circle cx={c === 'partly' ? 38 : 50} cy={c === 'partly' ? 36 : 46} r={c === 'partly' ? 15 : 19} fill={`url(#sun-${uid})`} class="pulse" />
			{:else}
				<path d="M62 26a24 24 0 1 0 18 34 20 20 0 0 1-18-34z" fill="#dbe7ff" class="pulse" />
				<circle cx="30" cy="24" r="1.6" fill="#fff" class="tw" />
				<circle cx="22" cy="40" r="1.1" fill="#fff" class="tw2" />
			{/if}
		</g>
	{/if}

	{#if c === 'partly' || c === 'cloud' || c === 'rain' || c === 'drizzle' || c === 'showers' || c === 'snow' || c === 'thunder' || c === 'freezing'}
		<g class="cloud-a">
			<path d="M30 62a13 13 0 0 1 2-25 18 18 0 0 1 34-4 12 12 0 0 1 3 29z" fill={`url(#cl-${uid})`} opacity={c === 'cloud' ? 0.96 : 0.92} />
		</g>
		{#if c === 'cloud'}
			<g class="cloud-b">
				<path d="M18 74a9 9 0 0 1 2-18 13 13 0 0 1 25-3 9 9 0 0 1 2 21z" fill="#8ea6d4" opacity="0.72" />
			</g>
		{/if}
	{/if}

	{#if c === 'fog'}
		{#each [0, 1, 2, 3] as i}
			<rect class="fog" x="16" y={38 + i * 11} width="68" height="5" rx="2.5" fill="#cabff0" opacity={0.75 - i * 0.12} style={`animation-delay:${i * 420}ms`} />
		{/each}
	{/if}

	{#if c === 'rain' || c === 'drizzle' || c === 'showers'}
		{#each [0, 1, 2, 3, 4] as i}
			<rect class="drop" x={28 + i * 11} y="66" width="2.6" height={c === 'drizzle' ? 7 : 12} rx="1.3" fill={`url(#dr-${uid})`} style={`animation-delay:${i * 170}ms`} />
		{/each}
	{/if}

	{#if c === 'snow'}
		{#each [0, 1, 2, 3, 4] as i}
			<circle class="flake" cx={28 + i * 11} cy="68" r="2.6" fill="#e6f7ff" style={`animation-delay:${i * 260}ms`} />
		{/each}
	{/if}

	{#if c === 'freezing'}
		{#each [0, 1, 2] as i}
			<path class="flake" d={`M${34 + i * 15} 66 l0 10 M${29 + i * 15} 71 l10 0`} stroke="var(--lime)" stroke-width="2.2" stroke-linecap="round" style={`animation-delay:${i * 300}ms`} />
		{/each}
	{/if}

	{#if c === 'thunder'}
		<path class="bolt" d="M52 60 L42 80 L50 80 L45 96 L64 74 L55 74 L61 60z" fill="var(--amber)" filter={`url(#gl-${uid})`} />
		{#each [0, 1, 2] as i}
			<rect class="drop" x={30 + i * 16} y="64" width="2.4" height="10" rx="1.2" fill="var(--magenta)" style={`animation-delay:${i * 220}ms`} />
		{/each}
	{/if}
</svg>

<style>
	.sky-icon { display: block; overflow: visible; }
	.rays { transform-origin: 50px 50px; animation: spin 26s linear infinite; }
	.pulse { animation: pulse 3.6s ease-in-out infinite; transform-origin: center; }
	.cloud-a { animation: sway 6s ease-in-out infinite; }
	.cloud-b { animation: sway 8.5s ease-in-out infinite reverse; }
	.drop { animation: fall 1.15s linear infinite; }
	.flake { animation: snowfall 2.6s linear infinite; }
	.fog { animation: fogmove 4.2s ease-in-out infinite; }
	.bolt { animation: flash 2.6s steps(1, end) infinite; }
	.tw { animation: tw 3s ease-in-out infinite; }
	.tw2 { animation: tw 3s ease-in-out infinite 1.2s; }

	@keyframes spin { to { transform: rotate(360deg); } }
	@keyframes pulse { 0%, 100% { opacity: 0.94; transform: scale(1); } 50% { opacity: 1; transform: scale(1.05); } }
	@keyframes sway { 0%, 100% { transform: translateX(-2px); } 50% { transform: translateX(3px); } }
	@keyframes fall { 0% { opacity: 0; transform: translateY(-4px); } 25% { opacity: 1; } 100% { opacity: 0; transform: translateY(22px); } }
	@keyframes snowfall { 0% { opacity: 0; transform: translate(0, -4px); } 30% { opacity: 1; } 100% { opacity: 0; transform: translate(-6px, 24px); } }
	@keyframes fogmove { 0%, 100% { transform: translateX(-6px); opacity: 0.5; } 50% { transform: translateX(6px); opacity: 0.9; } }
	@keyframes flash { 0%, 88%, 100% { opacity: 0.25; } 90%, 94% { opacity: 1; } 92% { opacity: 0.3; } }
	@keyframes tw { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
</style>