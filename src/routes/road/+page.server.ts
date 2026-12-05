import type { PageServerLoad } from './$types';
import { insight, running } from '$lib/server/insight';
import {
	denverDay,
	frontier,
	keep,
	parseFilter,
	road,
	wall,
	type Filter,
	type LegRow
} from '$lib/tracker/road';

// The Road: the funnel and where it leaks (ruststeve brain/ruststeve/design/tracker.md). Every
// number is the fold `ingest query road` prints, over the same filter.

const SPARK_DAYS = 14;

// Leg conversion per Denver day over the last 14 days, per stage: [reached, entered] a day.
const sparks = (legs: LegRow[], f: Filter, now: Date) => {
	const days = Array.from({ length: SPARK_DAYS }, (_, i) =>
		denverDay(new Date(now.getTime() - (SPARK_DAYS - 1 - i) * 86_400_000).toISOString())
	);
	const index = new Map(days.map((d, i) => [d, i]));
	const inScope = keep({ ...f, window: 'all' }, now);
	const out: Record<string, [number, number][]> = {};
	for (const r of legs) {
		if (!r.at || !inScope(r)) continue;
		const i = index.get(denverDay(r.at));
		if (i == null) continue;
		const s = (out[r.stage] ??= days.map(() => [0, 0]));
		s[i][1] += 1;
		s[i][0] += r.reached;
	}
	return { days, byStage: out };
};

export const load: PageServerLoad = async ({ url }) => {
	const f = parseFilter(url.searchParams);
	const now = new Date();
	try {
		const store = await insight();
		const legs = store.legs.filter(keep(f, now));
		const rows = road(legs);
		const seeds = [...new Set(store.legs.map((r) => r.seed))].filter(Boolean).sort();
		const bySeed = url.searchParams.get('by') === 'seed';
		return {
			ok: true as const,
			filter: f,
			bySeed,
			seeds,
			opened: store.opened,
			runs: new Set(legs.map((r) => `${r.race_run}/${r.bot}`)).size,
			rows,
			wall: wall(rows),
			// Furthest ever from spawn, per seed: every real run, whatever the window.
			frontier: frontier(store.legs.filter((r) => r.real)),
			running: await running(),
			sparks: sparks(store.legs, f, now),
			perSeed: bySeed
				? seeds.map((seed) => ({
						seed,
						rows: road(legs.filter((r) => r.seed === seed))
					}))
				: []
		};
	} catch (e) {
		return {
			ok: false as const,
			filter: f,
			error: e instanceof Error ? e.message : String(e),
			running: await running()
		};
	}
};
