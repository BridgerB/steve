<script lang="ts" module>
	export type Series = { name: string; values: (number | null)[]; color?: string; dashed?: boolean };
</script>

<script lang="ts">
	// Lines over a shared x-axis of labels (Denver days or merges), in inline SVG. A null value
	// is a gap. `log` draws the y-axis on a log scale (leg ticks span 20 to 100,000).

	let {
		labels,
		series,
		width = 720,
		height = 220,
		log = false,
		percent = false,
		yLabel = ''
	}: {
		labels: string[];
		series: Series[];
		width?: number;
		height?: number;
		log?: boolean;
		percent?: boolean;
		yLabel?: string;
	} = $props();

	const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#4d7c0f', '#be185d'];
	const pad = { l: 52, r: 12, t: 10, b: 46 };
	const w = $derived(width - pad.l - pad.r);
	const h = $derived(height - pad.t - pad.b);

	const values = $derived(
		series.flatMap((s) => s.values.filter((v): v is number => v != null && (!log || v > 0)))
	);
	const lo = $derived(percent ? 0 : log ? Math.max(1, Math.min(...values)) : 0);
	const hi = $derived(percent ? 1 : Math.max(lo * 10, ...values, 1));
	const f = (v: number) => (log ? Math.log10(v) : v);
	const yOf = (v: number) => pad.t + h - (h * (f(v) - f(lo))) / (f(hi) - f(lo) || 1);
	const xOf = (i: number) => pad.l + (labels.length > 1 ? (w * i) / (labels.length - 1) : w / 2);

	const ticks = $derived(
		percent
			? [0, 0.25, 0.5, 0.75, 1]
			: log
				? Array.from(
						{ length: Math.ceil(Math.log10(hi)) - Math.floor(Math.log10(lo)) + 1 },
						(_, i) => 10 ** (Math.floor(Math.log10(lo)) + i)
					).filter((t) => t >= lo && t <= hi)
				: [0, hi / 4, hi / 2, (3 * hi) / 4, hi]
	);
	const fmt = (v: number) =>
		percent ? `${Math.round(v * 100)}%` : v >= 1000 ? `${Math.round(v / 100) / 10}k` : `${Math.round(v * 10) / 10}`;
	// At most ~12 x labels, evenly picked.
	const every = $derived(Math.max(1, Math.ceil(labels.length / 12)));

	const paths = $derived(
		series.map((s, si) => ({
			...s,
			color: s.color ?? PALETTE[si % PALETTE.length],
			runs: s.values
				.reduce<{ x: number; y: number; v: number }[][]>(
					(acc, v, i) => {
						if (v == null || (log && v <= 0)) return [...acc, []];
						acc[acc.length - 1].push({ x: xOf(i), y: yOf(v), v });
						return acc;
					},
					[[]]
				)
				.filter((r) => r.length > 0)
		}))
	);
</script>

<figure>
	<svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label={yLabel}>
		{#each ticks as t (t)}
			<line x1={pad.l} x2={width - pad.r} y1={yOf(t)} y2={yOf(t)} class="grid" />
			<text x={pad.l - 6} y={yOf(t) + 4} text-anchor="end" class="axis">{fmt(t)}</text>
		{/each}
		{#each labels as l, i (i)}
			{#if i % every === 0 || i === labels.length - 1}
				<text
					x={xOf(i)}
					y={height - pad.b + 14}
					text-anchor="end"
					transform="rotate(-35 {xOf(i)} {height - pad.b + 14})"
					class="axis">{l}</text
				>
			{/if}
		{/each}
		{#each paths as p (p.name)}
			{#each p.runs as run, ri (ri)}
				<polyline
					points={run.map((q) => `${q.x},${q.y}`).join(' ')}
					fill="none"
					stroke={p.color}
					stroke-width="1.8"
					stroke-dasharray={p.dashed ? '5 3' : undefined}
				/>
				{#each run as q, qi (qi)}
					<circle cx={q.x} cy={q.y} r="2.2" fill={p.color}><title>{p.name}: {fmt(q.v)}</title></circle>
				{/each}
			{/each}
		{/each}
	</svg>
	<figcaption>
		{#each paths as p (p.name)}
			<span class="key"
				><svg width="18" height="8"
					><line
						x1="0"
						x2="18"
						y1="4"
						y2="4"
						stroke={p.color}
						stroke-width="2"
						stroke-dasharray={p.dashed ? '5 3' : undefined}
					/></svg
				>{p.name}</span
			>
		{/each}
	</figcaption>
</figure>

<style>
	figure {
		margin: 0;
	}
	.grid {
		stroke: #e5e5e5;
	}
	.axis {
		font-size: 10px;
		fill: #666;
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		font-size: 0.75rem;
		color: #444;
	}
	.key {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
</style>
