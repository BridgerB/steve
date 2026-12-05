<script lang="ts">
	import Filters from '$lib/charts/Filters.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import StackedBars from '$lib/charts/StackedBars.svelte';

	let { data } = $props();
	const xName = $derived(data.x === 'merge' ? 'merge to main' : 'Denver day');
</script>

<svelte:head><title>Trends · ruststeve</title></svelte:head>

<main>
	<header>
		<h1>Trends</h1>
		<nav class="pages"><a href="/road">Road</a> <a href="/trends" class="on">Trends</a></nav>
	</header>

	{#if !data.ok}
		<p class="error">The insight store did not open: {data.error}</p>
	{:else}
		<Filters
			filter={data.filter}
			seeds={data.seeds}
			extra={[
				{
					key: 'x',
					options: [
						['day', 'by day'],
						['merge', 'by merge']
					],
					value: data.x
				}
			]}
		/>
		<p class="muted">{data.runs} runs, x: {xName}. A merge counts the runs of the commits it brought in.</p>

		{#if data.labels.length === 0}
			<p class="muted">No runs in this window.</p>
		{:else}
			<section>
				<h2>Leg conversion</h2>
				<LineChart labels={data.labels} series={data.conversion} percent yLabel="leg conversion" />
			</section>
			<section>
				<h2>Leg median (game ticks, log scale)</h2>
				<LineChart labels={data.labels} series={data.median} log yLabel="leg median ticks" />
			</section>
			<section class="pair">
				<div>
					<h2>Runs</h2>
					<StackedBars labels={data.labels} parts={data.perDay} width={520} />
				</div>
				<div>
					<h2>Deaths per run, by cause</h2>
					<StackedBars labels={data.labels} parts={data.deaths} width={520} />
				</div>
			</section>
			<section>
				<h2>Stops by phase (share)</h2>
				<StackedBars labels={data.labels} parts={data.phases} share />
			</section>
		{/if}
		<section>
			<h2>Scoreboard: the nightly race from spawn (share of bots reaching each stage)</h2>
			{#if data.scoreboard.labels.length === 0}
				<p class="muted">No scoreboard race yet: the first runs at 1:07 AM Denver.</p>
			{:else}
				<LineChart labels={data.scoreboard.labels} series={data.scoreboard.series} percent />
			{/if}
		</section>
	{/if}
</main>

<style>
	main {
		font-family: system-ui, sans-serif;
		padding: 1rem 1.5rem;
		max-width: 1200px;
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
		margin: 1.2rem 0 0.3rem;
	}
	.pages a {
		margin-right: 0.6rem;
		color: #555;
	}
	.pages a.on {
		font-weight: 700;
		color: #111;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1.5rem;
	}
	.muted {
		color: #666;
		font-size: 0.8rem;
	}
	.error {
		color: #b91c1c;
	}
</style>
