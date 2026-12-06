<script lang="ts">
	// The pages' filters as links: every choice is a URL param, so a view is a link.
	import { page } from '$app/state';
	import type { Filter } from '$lib/tracker/road';

	let {
		filter,
		seeds,
		extra = []
	}: {
		filter: Filter;
		seeds: string[];
		extra?: { key: string; options: [string, string][]; value: string }[];
	} = $props();

	const href = (key: string, value: string | null) => {
		const p = new URLSearchParams(page.url.searchParams);
		if (value == null) p.delete(key);
		else p.set(key, value);
		return `?${p}`;
	};
	const groups = $derived([
		{
			key: 'window',
			options: [
				['24h', '24h'],
				['7d', '7d'],
				['30d', '30d'],
				['all', 'all']
			] as [string, string][],
			value: filter.window
		},
		{
			key: 'main',
			options: [
				['main', 'main'],
				['all', 'main and branches']
			] as [string, string][],
			value: filter.main ? 'main' : 'all'
		},
		{
			key: 'real',
			options: [
				['real', 'real only'],
				['all', 'every start']
			] as [string, string][],
			value: filter.real ? 'real' : 'all'
		},
		{
			key: 'races',
			options: [
				['wide', 'wide and scoreboard races'],
				['race', 'goal race or win'],
				['all', 'every race']
			] as [string, string][],
			value: filter.races
		},
		{
			key: 'seed',
			options: [['', 'every seed'] as [string, string], ...seeds.map((s) => [s, s] as [string, string])],
			value: filter.seed ?? ''
		},
		...extra
	]);
</script>

<nav class="filters">
	{#each groups as g (g.key)}
		<span class="group">
			{#each g.options as [value, label] (value)}
				<a href={href(g.key, value === '' ? null : value)} class:on={g.value === value}>{label}</a>
			{/each}
		</span>
	{/each}
</nav>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.2rem;
		font-size: 0.8rem;
		margin: 0.5rem 0 1rem;
	}
	.group {
		display: inline-flex;
		gap: 0.15rem;
		border: 1px solid #ddd;
		border-radius: 4px;
		padding: 2px;
	}
	a {
		padding: 1px 6px;
		border-radius: 3px;
		color: #333;
		text-decoration: none;
	}
	a.on {
		background: #1f2937;
		color: #fff;
	}
</style>
