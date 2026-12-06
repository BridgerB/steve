import type { PageServerLoad } from './$types';
import { insight, type Insight, type RunRow } from '$lib/server/insight';
import {
	denverDay,
	keep,
	parseFilter,
	phaseOf,
	PHASES,
	quartiles,
	type LegRow
} from '$lib/tracker/road';

// Trends: the road over time or over merges to main (ruststeve brain/ruststeve/design/tracker.md).
// Main-branch commits by default; every series is the Road's fold per bucket.

// The legs worth a line: the early game's milestones and each later phase's door.
const KEY_LEGS = ['log', 'stone_pickaxe', 'iron_kit', 'nether', 'rods_7', 'pearls_12', 'portal_room', 'end', 'win'];
const MAX_MERGES = 40;
const TOP_KILLERS = 6;

type Bucketer = { labels: string[]; of: (r: { at?: string | null; commit: string }) => number | null };

// Denver days from the window's first day (or the first run) to today.
const byDay = (rows: { at?: string | null }[], now: Date): Bucketer => {
	const ats = rows.map((r) => r.at).filter((a): a is string => !!a);
	if (ats.length === 0) return { labels: [], of: () => null };
	const first = ats.reduce((a, b) => (a < b ? a : b));
	const labels: string[] = [];
	for (let t = new Date(first).getTime(); ; t += 86_400_000) {
		const d = denverDay(new Date(Math.min(t, now.getTime())).toISOString());
		if (labels.at(-1) !== d) labels.push(d);
		if (t >= now.getTime()) break;
	}
	const index = new Map(labels.map((l, i) => [l, i]));
	return { labels, of: (r) => (r.at ? (index.get(denverDay(r.at)) ?? null) : null) };
};

// The merges to main that brought in a raced commit, oldest first, labelled by PR.
const byMerge = (rows: { commit: string }[], store: Insight): Bucketer => {
	const used = new Set(rows.map((r) => store.mergeOf.get(r.commit)).filter(Boolean));
	const merges = store.merges.filter((m) => used.has(m.sha)).slice(0, MAX_MERGES).reverse();
	const index = new Map(merges.map((m, i) => [m.sha, i]));
	return {
		labels: merges.map((m) => (m.pr ? `#${m.pr}` : m.sha.slice(0, 7))),
		of: (r) => index.get(store.mergeOf.get(r.commit) ?? '') ?? null
	};
};

const bucketed = <T>(rows: T[], n: number, of: (r: T) => number | null): T[][] => {
	const out: T[][] = Array.from({ length: n }, () => []);
	for (const r of rows) {
		const i = of(r);
		if (i != null) out[i].push(r);
	}
	return out;
};

const conversion = (buckets: LegRow[][], stage: string) =>
	buckets.map((b) => {
		const legs = b.filter((r) => r.stage === stage);
		return legs.length ? legs.filter((r) => r.reached === 1).length / legs.length : null;
	});

const legMedian = (buckets: LegRow[][], stage: string) =>
	buckets.map((b) => {
		const t = b
			.filter((r) => r.stage === stage && r.reached === 1 && r.leg_ticks != null)
			.map((r) => r.leg_ticks as number)
			.sort((x, y) => x - y);
		return quartiles(t)?.[1] ?? null;
	});

const killerOf = (r: RunRow) => r.killer.split(' ').at(-1) || 'unknown';

export const load: PageServerLoad = async ({ url }) => {
	const f = parseFilter(url.searchParams, { main: true, window: '30d', races: 'all' });
	const x = url.searchParams.get('x') === 'merge' ? 'merge' : 'day';
	const now = new Date();
	try {
		const store = await insight();
		const inScope = keep(f, now);
		const legs = store.legs.filter(inScope);
		const runs = store.runs.filter(inScope);
		const bucket = x === 'merge' ? byMerge(runs, store) : byDay(runs, now);
		const n = bucket.labels.length;
		const legB = bucketed(legs, n, bucket.of);
		const runB = bucketed(runs, n, bucket.of);
		const keyLegs = KEY_LEGS.filter((s) => legs.some((r) => r.stage === s));

		const deaths = runs.filter((r) => r.ending === 'death');
		const killers = [...deaths.reduce((m, r) => m.set(killerOf(r), (m.get(killerOf(r)) ?? 0) + 1), new Map<string, number>())]
			.sort((a, b) => b[1] - a[1])
			.map(([k]) => k);
		const top = killers.slice(0, TOP_KILLERS);
		const causeOf = (r: RunRow) => (top.includes(killerOf(r)) ? killerOf(r) : 'other');
		const causes = killers.length > TOP_KILLERS ? [...top, 'other'] : top;

		// The scoreboard: the nightly like-for-like race, each night's share from spawn reaching a stage.
		const board = store.legs.filter(
			(r) => r.scoreboard && r.from_rank < 0 && (f.seed == null || r.seed === f.seed)
		);
		const nights = [...new Set(board.map((r) => r.race_run))].sort();
		const boardSeries = keyLegs.map((stage) => ({
			name: stage,
			dashed: true,
			values: nights.map((run) => {
				const rows = board.filter((r) => r.race_run === run);
				const all = new Set(rows.map((r) => r.bot)).size;
				const got = rows.filter((r) => r.stage === stage && r.reached === 1).length;
				return all ? got / all : null;
			})
		}));
		const nightLabel = (run: string) => {
			const at = board.find((r) => r.race_run === run)?.at;
			return at ? denverDay(at) : run;
		};

		return {
			ok: true as const,
			filter: f,
			x,
			seeds: [...new Set(store.legs.map((r) => r.seed))].filter(Boolean).sort(),
			labels: bucket.labels,
			runs: runs.length,
			conversion: keyLegs.map((s) => ({ name: s, values: conversion(legB, s) })),
			median: keyLegs.map((s) => ({ name: s, values: legMedian(legB, s) })),
			perDay: [{ name: 'runs', values: runB.map((b) => b.length) }],
			deaths: causes.map((c) => ({
				name: c,
				values: runB.map((b) => (b.length ? b.filter((r) => r.ending === 'death' && causeOf(r) === c).length / b.length : 0))
			})),
			phases: PHASES.map((p) => ({
				name: p,
				values: legB.map((b) => b.filter((r) => r.reached === 0 && phaseOf(r.stage) === p).length)
			})),
			scoreboard: { labels: nights.map(nightLabel), series: boardSeries }
		};
	} catch (e) {
		return { ok: false as const, filter: f, x, error: e instanceof Error ? e.message : String(e) };
	}
};
