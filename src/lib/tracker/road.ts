// The road's math, the same fold as ruststeve's `ingest query road` (crates/ingest/src/road.rs):
// the store's leg_try rows (one per counted run and leg it entered) folded into a funnel. Kept
// pure and in step with the Rust by hand, so the page's numbers equal the CLI's.

// world::Stage, ladder order (crates/world/src/stage.rs, Stage::ALL).
export const STAGES = [
	'in_world',
	'log',
	'table',
	'stone_pickaxe',
	'gear',
	'ready',
	'iron_kit',
	'nether',
	'fortress',
	'spawner',
	'rods_7',
	'endermen',
	'forest',
	'pearls_6',
	'pearls_9',
	'pearls_12',
	'overworld',
	'stronghold',
	'portal_room',
	'armed',
	'bow_armed',
	'end',
	'island',
	'crystals_5',
	'crystals_1',
	'crystals',
	'dragon_dead',
	'win'
] as const;
export type Stage = (typeof STAGES)[number];
export const rankOf = (s: string): number => STAGES.indexOf(s as Stage);

// The phase a stage's leg belongs to, for the stops-by-phase chart.
export const PHASES = ['overworld', 'nether', 'pearls', 'stronghold', 'end'] as const;
export type Phase = (typeof PHASES)[number];
export const phaseOf = (s: string): Phase => {
	const r = rankOf(s);
	if (r <= rankOf('iron_kit')) return 'overworld';
	if (r <= rankOf('rods_7')) return 'nether';
	if (r <= rankOf('pearls_12')) return 'pearls';
	if (r <= rankOf('portal_room')) return 'stronghold';
	return 'end';
};

export type LegRow = {
	race_run: string;
	bot: string;
	commit: string;
	seed: string;
	stage: string;
	from_rank: number;
	reached: number;
	tick?: number | null;
	leg_ticks?: number | null;
	ending: string;
	killer: string;
	doing: string;
	why: string;
	at?: string | null;
	on_main: boolean;
	real: boolean;
	scoreboard: boolean;
	/** A Phase B wide run (ingest 3); absent in older exports. */
	wide?: boolean;
	/** The race's goal (race, win, iron-kit, ...), when its inputs said. */
	goal?: string | null;
};

export type Stop = { name: string; n: number };

export type StageRow = {
	stage: Stage;
	spawnK: number;
	spawnN: number;
	entered: number;
	reached: number;
	/** Legs reached on the same tick as the stage before (road.rs same_tick): in conversion, not in the times. */
	sameTick: number;
	/** p25, median, p75 of the leg's ticks that took time. */
	leg: [number, number, number] | null;
	legFastest: number | null;
	cumMedian: number | null;
	cumFastest: number | null;
	stops: Stop[];
	/** Stops by ending ("death zombie", "cap", ...), most first. */
	signatures: { sig: string; n: number; run: string; bot: string }[];
};

const fromSpawn = (r: LegRow) => r.from_rank < 0;

// p25, median, p75 by nearest rank (results::quartiles): the smallest value with at least that
// share at or below it.
export const quartiles = (sorted: number[]): [number, number, number] | null => {
	const n = sorted.length;
	if (n === 0) return null;
	const at = (pct: number) => sorted[Math.max(Math.ceil((pct * n) / 100), 1) - 1];
	return [at(25), at(50), at(75)];
};

// A stop's short name: the ending, and the killer's last word for a death or the task otherwise.
export const stopName = (r: Pick<LegRow, 'ending' | 'killer' | 'doing'>): string => {
	const what =
		r.ending === 'death'
			? (r.killer.split(' ').at(-1) ?? r.killer)
			: (r.doing.split(':')[0] ?? '').trim();
	return what ? `${r.ending} ${what}` : r.ending;
};

const signature = (r: LegRow) =>
	[r.ending, r.killer, r.doing, r.why].map((s) => s.trim()).join(' | ');

const byCountThenName =
	<T extends { n: number }>(key: (t: T) => string) =>
	(a: T, b: T) =>
		b.n - a.n || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

const numAsc = (a: number, b: number) => a - b;

/** The funnel: a row per stage some run entered, in ladder order. */
export const road = (rows: LegRow[]): StageRow[] => {
	const spawnN = new Set(rows.filter(fromSpawn).map((r) => `${r.race_run}/${r.bot}`)).size;
	type Acc = {
		row: StageRow;
		leg: number[];
		cum: number[];
		stops: Map<string, number>;
		sigs: Map<string, { n: number; run: string; bot: string }>;
	};
	const by = new Map<Stage, Acc>();
	for (const r of rows) {
		if (rankOf(r.stage) < 0) continue;
		const stage = r.stage as Stage;
		const e: Acc = by.get(stage) ?? {
				row: {
					stage,
					spawnK: 0,
					spawnN,
					entered: 0,
					reached: 0,
					sameTick: 0,
					leg: null,
					legFastest: null,
					cumMedian: null,
					cumFastest: null,
					stops: [],
					signatures: []
				},
				leg: [],
				cum: [],
				stops: new Map(),
				sigs: new Map()
			};
		by.set(stage, e);
		e.row.entered += 1;
		if (r.reached === 1) {
			e.row.reached += 1;
			if (fromSpawn(r)) {
				e.row.spawnK += 1;
				if (r.tick != null) e.cum.push(r.tick);
			}
			// One item or step often meets several rungs on one tick (gear, ready, the iron kit):
			// counted, but a 0 would pull the leg's median to 0:00 (road.rs same_tick).
			if (r.leg_ticks === 0) e.row.sameTick += 1;
			else if (r.leg_ticks != null) e.leg.push(r.leg_ticks);
		} else {
			const name = stopName(r);
			e.stops.set(name, (e.stops.get(name) ?? 0) + 1);
			const sig = signature(r);
			const s = e.sigs.get(sig);
			// The case to read first: the lowest race run, then bot, with this signature.
			const first = !s || `${r.race_run}/${r.bot}` < `${s.run}/${s.bot}`;
			e.sigs.set(sig, {
				n: (s?.n ?? 0) + 1,
				run: first ? r.race_run : s.run,
				bot: first ? r.bot : s.bot
			});
		}
	}
	return [...by.values()]
		.map(({ row, leg, cum, stops, sigs }) => {
			leg.sort(numAsc);
			cum.sort(numAsc);
			return {
				...row,
				leg: quartiles(leg),
				legFastest: leg[0] ?? null,
				cumMedian: quartiles(cum)?.[1] ?? null,
				cumFastest: cum[0] ?? null,
				stops: [...stops]
					.map(([name, n]) => ({ name, n }))
					.sort(byCountThenName<Stop>((s) => s.name)),
				signatures: [...sigs]
					.map(([sig, v]) => ({ sig, ...v }))
					.sort(byCountThenName<{ sig: string; n: number; run: string; bot: string }>((s) => s.sig))
			};
		})
		.sort((a, b) => rankOf(a.stage) - rankOf(b.stage));
};

/** The furthest stage each seed's runs from spawn reached, and the run that first did. */
export const frontier = (rows: LegRow[]) => {
	const out = new Map<string, { stage: Stage; run: string; bot: string; at: string | null }>();
	for (const r of rows) {
		if (!fromSpawn(r) || r.reached !== 1 || rankOf(r.stage) < 0) continue;
		const b = out.get(r.seed);
		const better =
			!b ||
			rankOf(r.stage) > rankOf(b.stage) ||
			(r.stage === b.stage && r.race_run < b.run);
		if (better)
			out.set(r.seed, { stage: r.stage as Stage, run: r.race_run, bot: r.bot, at: r.at ?? null });
	}
	return [...out].map(([seed, v]) => ({ seed, ...v })).sort((a, b) => (a.seed < b.seed ? -1 : 1));
};

/** The wall: the leg below 50% conversion with the most stops. */
export const wall = (rows: StageRow[]) =>
	rows
		.filter((r) => r.entered > 0 && 2 * r.reached < r.entered)
		.map((r) => ({ stage: r.stage, stops: r.entered - r.reached }))
		.reduce<{ stage: Stage; stops: number } | null>(
			(best, w) =>
				!best || w.stops > best.stops || (w.stops === best.stops && rankOf(w.stage) < rankOf(best.stage))
					? w
					: best,
			null
		);

/** Game time: ticks as m:ss (20 ticks a second). */
export const mmss = (ticks: number | null | undefined): string => {
	if (ticks == null) return '-';
	const s = Math.floor(ticks / 20);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const pct = (k: number, n: number) => (n === 0 ? '-' : `${Math.round((100 * k) / n)}%`);

// The page's filters, from the URL.
export const WINDOWS = { '24h': 1, '7d': 7, '30d': 30, all: null } as const;
export type Window = keyof typeof WINDOWS;
// `race` holds the page to one race, to check it against `ingest query road --race`.
// `races`: `wide` is Phase B's view, the wide and scoreboard races (`ingest query road --wide`);
// `race` every race whose goal is the race or the win; `all` agents' races too.
export const RACES = ['wide', 'race', 'all'] as const;
export type Races = (typeof RACES)[number];
export type Filter = {
	window: Window;
	main: boolean;
	seed: string | null;
	real: boolean;
	race: string | null;
	races: Races;
};

export const parseFilter = (p: URLSearchParams, fallback: Partial<Filter> = {}): Filter => {
	const w = p.get('window');
	return {
		window: w && w in WINDOWS ? (w as Window) : (fallback.window ?? '7d'),
		main: p.has('main') ? p.get('main') !== 'all' : (fallback.main ?? false),
		seed: p.get('seed') || null,
		real: p.has('real') ? p.get('real') !== 'all' : (fallback.real ?? true),
		race: p.get('race') || null,
		races: RACES.find((r) => r === p.get('races')) ?? fallback.races ?? 'wide'
	};
};

// `at` is UTC RFC 3339 to the second (ingest), so a string compare is a time compare.
export const cutoff = (w: Window, now: Date): string | null => {
	const days = WINDOWS[w];
	return days == null ? null : new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 19) + 'Z';
};

export const keep =
	(f: Filter, now: Date) =>
	(r: {
		at?: string | null;
		on_main: boolean;
		seed: string;
		real: boolean;
		race_run: string;
		scoreboard?: boolean;
		wide?: boolean;
		goal?: string | null;
	}) => {
		const cut = cutoff(f.window, now);
		// One race asked for by id is shown whatever kind it is.
		const kind =
			f.race != null ||
			f.races === 'all' ||
			(f.races === 'wide' ? r.wide === true || r.scoreboard === true : r.goal === 'race' || r.goal === 'win');
		return (
			(cut == null || (r.at != null && r.at >= cut)) &&
			(!f.main || r.on_main) &&
			(f.seed == null || r.seed === f.seed) &&
			(!f.real || r.real) &&
			(f.race == null || r.race_run === f.race) &&
			kind
		);
	};

const dayFormat = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'America/Denver',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit'
});
// The day turns on the hour in Denver, so the UTC hour settles it: one format an hour, not a row.
const dayByHour = new Map<string, string>();

/** A Denver calendar day, YYYY-MM-DD, for a UTC time. */
export const denverDay = (at: string): string => {
	const hour = at.slice(0, 13);
	const known = dayByHour.get(hour);
	if (known) return known;
	const day = dayFormat.format(new Date(`${hour}:00:00Z`));
	dayByHour.set(hour, day);
	return day;
};

/** A UTC time in Denver, e.g. "Dec 4, 1:07 AM". */
export const denverTime = (at: string | null | undefined): string =>
	at
		? new Intl.DateTimeFormat('en-US', {
				timeZone: 'America/Denver',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit'
			}).format(new Date(at))
		: '-';
