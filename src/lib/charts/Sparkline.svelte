<script lang="ts">
	// A day-by-day share as a small inline-SVG line: one point a day with any runs, gaps left
	// open. `points` are [k, n] pairs; a day with n = 0 has no point.
	let {
		points,
		width = 112,
		height = 22,
		title = ''
	}: { points: [number, number][]; width?: number; height?: number; title?: string } = $props();

	const step = $derived(points.length > 1 ? width / (points.length - 1) : width);
	const y = (k: number, n: number) => height - 2 - ((height - 4) * k) / n;
	const segments = $derived(
		points
			.reduce<string[][]>(
				(acc, [k, n], i) => {
					if (n === 0) return [...acc, []];
					acc[acc.length - 1].push(`${(i * step).toFixed(1)},${y(k, n).toFixed(1)}`);
					return acc;
				},
				[[]]
			)
			.filter((s) => s.length > 0)
	);
	const dots = $derived(
		points.flatMap(([k, n], i) => (n === 0 ? [] : [{ x: i * step, y: y(k, n), k, n }]))
	);
</script>

<svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label={title}>
	<title>{title}</title>
	<line x1="0" x2={width} y1={height / 2} y2={height / 2} class="mid" />
	{#each segments as s, i (i)}
		<polyline points={s.join(' ')} class="line" />
	{/each}
	{#each dots as d, i (i)}
		<circle cx={d.x} cy={d.y} r="1.6" class="dot"><title>{d.k}/{d.n}</title></circle>
	{/each}
</svg>

<style>
	.mid {
		stroke: var(--grid, #e5e5e5);
		stroke-dasharray: 2 2;
	}
	.line {
		fill: none;
		stroke: var(--accent, #2563eb);
		stroke-width: 1.5;
	}
	.dot {
		fill: var(--accent, #2563eb);
	}
</style>
