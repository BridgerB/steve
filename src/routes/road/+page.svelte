<script lang="ts">
	import Filters from '$lib/charts/Filters.svelte';
	import Sparkline from '$lib/charts/Sparkline.svelte';
	import { denverTime, mmss, pct, rankOf } from '$lib/tracker/road';

	let { data } = $props();

	const RELEASE = 'https://github.com/BridgerB/ruststeve/releases/tag/race-';
	const ticks = (t: number | null | undefined) => (t == null ? '-' : `${mmss(t)}`);
	const seedPct = (rows: { stage: string; reached: number; entered: number }[], stage: string) => {
		const r = rows.find((x) => x.stage === stage);
		return r ? `${pct(r.reached, r.entered)} (${r.reached}/${r.entered})` : '';
	};
</script>

<svelte:head><title>Road · ruststeve</title></svelte:head>

<main>
	<header>
		<h1>Road</h1>
		<nav class="pages"><a href="/road" class="on">Road</a> <a href="/trends">Trends</a></nav>
	</header>

	{#if !data.ok}
		<p class="error">The insight store did not open: {data.error}</p>
	{:else}
		<Filters
			filter={data.filter}
			seeds={data.seeds}
			extra={[
				{
					key: 'by',
					options: [
						['', 'all seeds pooled'],
						['seed', 'seed by seed']
					],
					value: data.bySeed ? 'seed' : ''
				}
			]}
		/>

		<section class="head">
			<div>
				<h2>Frontier</h2>
				<table class="small">
					<tbody>
						{#each data.frontier as f (f.seed)}
							<tr>
								<td>{f.seed}</td>
								<td><b>{f.stage}</b></td>
								<td>{denverTime(f.at)}</td>
								<td><a href="{RELEASE}{f.run}">race-{f.run}</a> {f.bot}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<div>
				<h2>Wall</h2>
				{#if data.wall}
					<p>
						The leg to <b>{data.wall.stage}</b>: {data.wall.stops} stops, under half get through.
					</p>
				{:else}
					<p>No leg under half.</p>
				{/if}
				<h2>Running now</h2>
				{#if data.running.length === 0}
					<p class="muted">No race running.</p>
				{:else}
					<ul class="running">
						{#each data.running as r (r.tag + r.lane)}
							<li>
								<a href="https://github.com/BridgerB/ruststeve/releases/tag/{r.tag}">{r.tag}</a> lane
								{r.lane} <span class="muted">({denverTime(r.updated)})</span>
								<pre>{r.text}</pre>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</section>

		<p class="muted">
			{data.runs} runs. Store opened {denverTime(data.opened)}. Times are game time (m:ss, 20 ticks
			a second). Leg: of the runs that held the stage before, the share that reached this one.
			Runs from a snapshot count only on the legs after their snapshot's stage.
		</p>

		{#if data.bySeed}
			<table>
				<thead>
					<tr>
						<th>stage</th>
						{#each data.perSeed as s (s.seed)}<th>{s.seed}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each data.rows as row (row.stage)}
						<tr>
							<td>{row.stage}</td>
							{#each data.perSeed as s (s.seed)}<td>{seedPct(s.rows, row.stage)}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<table>
				<thead>
					<tr>
						<th>stage</th>
						<th>from spawn</th>
						<th>leg</th>
						<th title="legs that took time; legs met on the same tick as the stage before are counted in 'same tick'">leg median</th>
						<th>p25–p75</th>
						<th>leg fastest</th>
						<th>from spawn median</th>
						<th>fastest</th>
						<th title="reached on the same tick as the stage before">same tick</th>
						<th>stops on this leg</th>
						<th>14 days</th>
					</tr>
				</thead>
				<tbody>
					{#each data.rows as row (row.stage)}
						<tr class:wall={data.wall?.stage === row.stage}>
							<td>{row.stage}</td>
							<td>
								<div class="bar" title="{row.spawnK}/{row.spawnN}">
									<i style="width:{row.spawnN ? (100 * row.spawnK) / row.spawnN : 0}%"></i>
								</div>
								{row.spawnK}/{row.spawnN}
							</td>
							<td><b>{pct(row.reached, row.entered)}</b> {row.reached}/{row.entered}</td>
							<td title="{row.leg?.[1] ?? '-'} ticks">{ticks(row.leg?.[1])}</td>
							<td>{row.leg ? `${mmss(row.leg[0])}–${mmss(row.leg[2])}` : '-'}</td>
							<td title="{row.legFastest ?? '-'} ticks">{ticks(row.legFastest)}</td>
							<td title="{row.cumMedian ?? '-'} ticks">{ticks(row.cumMedian)}</td>
							<td title="{row.cumFastest ?? '-'} ticks">{ticks(row.cumFastest)}</td>
							<td>{row.sameTick}</td>
							<td class="stops">
								{#if row.stops.length}
									{row.stops.map((s) => `${s.name} ×${s.n}`).join(', ')}
									<details>
										<summary>top signatures</summary>
										<ol>
											{#each row.signatures.slice(0, 3) as s (s.sig)}
												<li>
													×{s.n} <code>{s.sig}</code>
													<a href="{RELEASE}{s.run}">race-{s.run}</a>
													{s.bot}
												</li>
											{/each}
										</ol>
									</details>
								{/if}
							</td>
							<td>
								<Sparkline
									points={data.sparks.byStage[row.stage] ?? []}
									title="{row.stage}: leg conversion a day, {data.sparks.days[0]} to {data.sparks.days.at(
										-1
									)}"
								/>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
			{#if data.rows.length === 0}<p class="muted">No runs in this window.</p>{/if}
		{/if}
		<p class="muted small">Stages in ladder order (world::Stage), {rankOf('win') + 1} in all.</p>
	{/if}
</main>

<style>
	main {
		font-family: system-ui, sans-serif;
		padding: 1rem 1.5rem;
		max-width: 1500px;
		color: #111;
	}
	header {
		display: flex;
		align-items: baseline;
		gap: 1.5rem;
	}
	h1 {
		margin: 0;
	}
	h2 {
		font-size: 0.95rem;
		margin: 0.5rem 0 0.3rem;
	}
	.pages a {
		margin-right: 0.6rem;
		color: #555;
	}
	.pages a.on {
		font-weight: 700;
		color: #111;
	}
	.head {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 2rem;
	}
	table {
		border-collapse: collapse;
		font-size: 0.82rem;
		width: 100%;
	}
	th,
	td {
		text-align: left;
		padding: 3px 8px;
		border-bottom: 1px solid #eee;
		vertical-align: top;
	}
	th {
		font-weight: 600;
		background: #fafafa;
	}
	tr.wall td {
		background: #fff1f2;
	}
	.bar {
		width: 80px;
		height: 8px;
		background: #eee;
		display: inline-block;
		margin-right: 4px;
	}
	.bar i {
		display: block;
		height: 100%;
		background: #2563eb;
	}
	.stops {
		max-width: 420px;
	}
	.stops code {
		font-size: 0.72rem;
		word-break: break-word;
	}
	.muted {
		color: #666;
		font-size: 0.8rem;
	}
	.small {
		font-size: 0.75rem;
	}
	.error {
		color: #b91c1c;
	}
	.running {
		list-style: none;
		padding: 0;
		max-height: 260px;
		overflow: auto;
	}
	.running pre {
		font-size: 0.7rem;
		margin: 0.2rem 0 0.6rem;
		white-space: pre-wrap;
	}
</style>
