<script lang="ts">
	// Stacked bars over x labels in inline SVG: each bar the parts of one x (deaths by cause a
	// run, stops by phase). `share` draws each bar as fractions of its own total.
	let {
		labels,
		parts,
		width = 720,
		height = 200,
		share = false
	}: {
		labels: string[];
		parts: { name: string; values: number[] }[];
		width?: number;
		height?: number;
		share?: boolean;
	} = $props();

	const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#4d7c0f', '#be185d', '#78716c'];
	const pad = { l: 44, r: 12, t: 8, b: 46 };
	const w = $derived(width - pad.l - pad.r);
	const h = $derived(height - pad.t - pad.b);
	const totals = $derived(labels.map((_, i) => parts.reduce((s, p) => s + (p.values[i] ?? 0), 0)));
	const top = $derived(share ? 1 : Math.max(1e-9, ...totals));
	const bw = $derived(labels.length ? (w / labels.length) * 0.8 : 0);
	const every = $derived(Math.max(1, Math.ceil(labels.length / 12)));
	const bars = $derived(
		labels.map((label, i) => {
			const total = totals[i] || 1;
			let y = pad.t + h;
			return {
				label,
				x: pad.l + (w * i) / labels.length + (w / labels.length - bw) / 2,
				segs: parts.map((p, pi) => {
					const v = (p.values[i] ?? 0) / (share ? total : 1);
					const sh = (h * v) / top;
					y -= sh;
					return { name: p.name, v: p.values[i] ?? 0, y, sh, color: PALETTE[pi % PALETTE.length] };
				})
			};
		})
	);
	const fmt = (v: number) => (share ? `${Math.round(v * 100)}%` : `${Math.round(v * 100) / 100}`);
</script>

<figure>
	<svg {width} {height} viewBox="0 0 {width} {height}" role="img">
		{#each [0, 0.5, 1] as t (t)}
			<line x1={pad.l} x2={width - pad.r} y1={pad.t + h - h * t} y2={pad.t + h - h * t} class="grid" />
			<text x={pad.l - 6} y={pad.t + h - h * t + 4} text-anchor="end" class="axis">{fmt(t * top)}</text>
		{/each}
		{#each bars as b, i (i)}
			{#each b.segs as s (s.name)}
				{#if s.sh > 0}
					<rect x={b.x} y={s.y} width={bw} height={s.sh} fill={s.color}
						><title>{b.label} {s.name}: {Math.round(s.v * 100) / 100}</title></rect
					>
				{/if}
			{/each}
			{#if i % every === 0 || i === bars.length - 1}
				<text
					x={b.x + bw / 2}
					y={height - pad.b + 14}
					text-anchor="end"
					transform="rotate(-35 {b.x + bw / 2} {height - pad.b + 14})"
					class="axis">{b.label}</text
				>
			{/if}
		{/each}
	</svg>
	<figcaption>
		{#each parts as p, pi (p.name)}
			<span class="key"><i style="background:{PALETTE[pi % PALETTE.length]}"></i>{p.name}</span>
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
	.key i {
		width: 10px;
		height: 10px;
		display: inline-block;
	}
</style>
