// Read-only access to ruststeve's insight store through its dashboard export (ruststeve
// crates/ingest/src/export.rs): the ingest job writes the legs and runs these pages read, from the
// store it has just uploaded, as dashboard.json.zst beside it on insight-latest. hal's tracker loop
// (rs-agents/tracker-loop.sh) downloads only that (a few MB, not the 2.2 GB store) and renames it
// into place as dashboard.json. Each new file is read once into memory; a page load only filters
// those, so it stays well under a second. The store stays the truth; this file is a view of it.

import type { LegRow } from '$lib/tracker/road';

// Node's own modules by a variable specifier too: the Cloudflare build must not resolve them.
type Fs = typeof import('node:fs/promises');
const fsModule = 'node:fs/promises';
const fs = (): Promise<Fs> => import(/* @vite-ignore */ fsModule);

const env = (k: string) => (typeof process === 'undefined' ? undefined : process.env[k]);
const ROOT = env('TRACKER_DIR') ?? '/storage/Developer/rs-tracker';
const EXPORT = env('INSIGHT_EXPORT') ?? `${ROOT}/dashboard.json`;
/** The export versions this reader knows (export.rs VERSION). */
const VERSION = 1;

export type RunRow = {
	race_run: string;
	bot: string;
	commit: string;
	seed: string;
	at: string | null;
	on_main: boolean;
	real: boolean;
	scoreboard: boolean;
	wide: boolean;
	ending: string;
	killer: string;
	stage_reached: string | null;
	from_rank: number;
};

export type Merge = { sha: string; at: string; pr: string | null; subject: string };

export type Running = { tag: string; lane: number; text: string; updated: string };

export type Insight = {
	path: string;
	/** The store the export was made from (the ingest run and its time). */
	store: string;
	opened: string;
	legs: LegRow[];
	runs: RunRow[];
	/** First-parent merges on origin/main, newest first. */
	merges: Merge[];
	/** A commit -> the first-parent commit of main that brought it in. */
	mergeOf: Map<string, string>;
};

let cache: { path: string; data: Promise<Insight> } | null = null;

// The export carries NONE as null; the fold wants plain values.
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

type Columns = { fields: string[]; rows: unknown[][] };
type Export = { version: number; store: string; legs: Columns; runs: Columns };

// A columnar table back into one record a row.
const records = (t: Columns): Record<string, unknown>[] =>
	t.rows.map((row) => Object.fromEntries(t.fields.map((f, i) => [f, row[i]])));

const load = async (path: string, key: string): Promise<Insight> => {
	const e = JSON.parse(await (await fs()).readFile(path, 'utf8')) as Export;
	if (e.version !== VERSION) throw new Error(`${path}: export version ${e.version}, this reader knows ${VERSION}`);
	return {
		path: key,
		store: e.store,
		opened: new Date().toISOString(),
		legs: records(e.legs).map((r) => ({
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
			scoreboard: r.scoreboard === true,
			wide: r.wide === true,
			goal: typeof r.goal === 'string' ? r.goal : null
		})),
		runs: records(e.runs).map((r) => ({
			race_run: str(r.race_run),
			bot: str(r.bot),
			commit: str(r.commit),
			seed: str(r.seed),
			at: typeof r.at === 'string' ? r.at : null,
			on_main: r.on_main === true,
			real: r.real === true,
			scoreboard: r.scoreboard === true,
			wide: r.wide === true,
			ending: str(r.ending),
			killer: str(r.killer),
			stage_reached: typeof r.stage_reached === 'string' ? r.stage_reached : null,
			from_rank: num(r.from_rank) ?? -1
		})),
		...(await readMerges())
	};
};

/** The export as hal has it now; read again only when the loop has renamed a new one in. */
export const insight = async (): Promise<Insight> => {
	// The loop renames each new file into place: a new inode and mtime name a new export.
	const st = await (await fs()).stat(EXPORT);
	const key = `${st.ino}-${st.mtimeMs}`;
	if (cache?.path !== key) {
		const data = load(EXPORT, key);
		cache = { path: key, data };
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
