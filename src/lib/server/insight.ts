// Read-only access to ruststeve's insight store (ruststeve schema/insight-v1.surql, the contract)
// as hal keeps it: the tracker loop (rs-agents/tracker-loop.sh) unpacks each new insight-latest
// store into its own directory and points the `current` symlink at it. Each new store is opened
// once and its legs, runs and merges read into memory; a page load only filters those, so it
// stays well under a second. This needs Node (the store is an embedded SurrealDB through a NAPI
// addon): on the Cloudflare build the import fails and the pages say so.

import type { LegRow } from '$lib/tracker/road';

// Node's own modules by a variable specifier too: the Cloudflare build must not resolve them.
type Fs = typeof import('node:fs/promises');
const fsModule = 'node:fs/promises';
const fs = (): Promise<Fs> => import(/* @vite-ignore */ fsModule);

const env = (k: string) => (typeof process === 'undefined' ? undefined : process.env[k]);
const ROOT = env('TRACKER_DIR') ?? '/storage/Developer/rs-tracker';
const STORE = env('INSIGHT_STORE') ?? `${ROOT}/insight/current`;

export type RunRow = {
	race_run: string;
	bot: string;
	commit: string;
	seed: string;
	at: string | null;
	on_main: boolean;
	real: boolean;
	scoreboard: boolean;
	ending: string;
	killer: string;
	stage_reached: string | null;
	from_rank: number;
};

export type Merge = { sha: string; at: string; pr: string | null; subject: string };

export type Running = { tag: string; lane: number; text: string; updated: string };

export type Insight = {
	path: string;
	opened: string;
	legs: LegRow[];
	runs: RunRow[];
	/** First-parent merges on origin/main, newest first. */
	merges: Merge[];
	/** A commit -> the first-parent commit of main that brought it in. */
	mergeOf: Map<string, string>;
};

let cache: { path: string; data: Promise<Insight> } | null = null;

// Rows from SurrealDB carry NONE as undefined; the fold wants plain values.
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : v == null ? null : Number(v));

const readMerges = async (): Promise<{ merges: Merge[]; mergeOf: Map<string, string> }> => {
	const { readFile } = await fs();
	const text = (f: string) => readFile(`${ROOT}/${f}`, 'utf8').catch(() => '');
	const merges = (await text('merges.tsv'))
		.split('\n')
		.filter(Boolean)
		.map((l) => {
			const [sha, at, subject = ''] = l.split('\t');
			const pr = /#(\d+)/.exec(subject)?.[1] ?? null;
			return { sha, at, pr, subject };
		});
	const mergeOf = new Map(
		(await text('commit-merge.tsv'))
			.split('\n')
			.filter(Boolean)
			.map((l) => l.split('\t') as [string, string])
	);
	return { merges, mergeOf };
};

const load = async (path: string): Promise<Insight> => {
	// A variable specifier, so the Cloudflare bundle does not try to bundle the native addon.
	const nodeEngine = '@surrealdb/node';
	const [{ createNodeEngines }, { Surreal }] = await Promise.all([
		import(/* @vite-ignore */ nodeEngine),
		import('surrealdb')
	]);
	const db = new Surreal({ engines: createNodeEngines() });
	try {
		await db.connect(`surrealkv://${path}?versioned=true`);
		await db.use({ namespace: 'ruststeve', database: 'insight' });
		const [legs] = await db
			.query(
				'SELECT race_run, bot, commit, seed, stage, from_rank, reached, tick, leg_ticks, ending, killer, doing, why, at, on_main, real, scoreboard FROM leg_try'
			)
			.collect<[Record<string, unknown>[]]>();
		const [runs] = await db
			.query(
				'SELECT race_run, bot, commit, seed, at, on_main, real, scoreboard, ending, killer, stage_reached, from_rank FROM run WHERE counted = true AND from_rank != NONE'
			)
			.collect<[Record<string, unknown>[]]>();
		return {
			path,
			opened: new Date().toISOString(),
			legs: legs.map((r) => ({
				race_run: str(r.race_run),
				bot: str(r.bot),
				commit: str(r.commit),
				seed: str(r.seed),
				stage: str(r.stage),
				from_rank: num(r.from_rank) ?? -1,
				reached: num(r.reached) ?? 0,
				tick: num(r.tick),
				leg_ticks: num(r.leg_ticks),
				ending: str(r.ending),
				killer: str(r.killer),
				doing: str(r.doing),
				why: str(r.why),
				at: typeof r.at === 'string' ? r.at : null,
				on_main: r.on_main === true,
				real: r.real === true,
				scoreboard: r.scoreboard === true
			})),
			runs: runs.map((r) => ({
				race_run: str(r.race_run),
				bot: str(r.bot),
				commit: str(r.commit),
				seed: str(r.seed),
				at: typeof r.at === 'string' ? r.at : null,
				on_main: r.on_main === true,
				real: r.real === true,
				scoreboard: r.scoreboard === true,
				ending: str(r.ending),
				killer: str(r.killer),
				stage_reached: typeof r.stage_reached === 'string' ? r.stage_reached : null,
				from_rank: num(r.from_rank) ?? -1
			})),
			...(await readMerges())
		};
	} finally {
		await db.close();
	}
};

/** The store as hal has it now; reopened only when the loop has swapped in a new one. */
export const insight = async (): Promise<Insight> => {
	const path = await (await fs()).realpath(STORE);
	if (cache?.path !== path) {
		const data = load(path);
		cache = { path, data };
		// A failed open is not kept: the next load tries again.
		data.catch(() => {
			if (cache?.data === data) cache = null;
		});
	}
	return cache.data;
};

/** The races running now, from the loop's progress strip (running.json). */
export const running = async (): Promise<Running[]> => {
	try {
		const { readFile } = await fs();
		return JSON.parse(await readFile(`${ROOT}/running.json`, 'utf8')) as Running[];
	} catch {
		return [];
	}
};
