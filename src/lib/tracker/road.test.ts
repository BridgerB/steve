import { describe, expect, it } from 'vitest';
import { cutoff, denverDay, keep, mmss, parseFilter, quartiles, road, stopName, wall, type LegRow } from './road';

// The same hand-built rows as ruststeve's crates/ingest/src/road.rs tests: the fold must agree.
const row = (bot: string, stage: string, from: number, reached: boolean, tick: number | null = null): LegRow => ({
	race_run: 'r',
	bot,
	commit: 'c',
	seed: 's',
	stage,
	from_rank: from,
	reached: reached ? 1 : 0,
	tick,
	leg_ticks: null,
	ending: 'cap',
	killer: '',
	doing: 'iron search: x',
	why: '',
	at: '2026-12-04T08:00:00Z',
	on_main: false,
	real: true,
	scoreboard: false
});

describe('road', () => {
	it('counts conversion, cap stops and spawn-only times', () => {
		const rows = [
			row('a', 'in_world', -1, true, 20),
			row('a', 'log', -1, true, 540),
			row('a', 'table', -1, false),
			row('b', 'in_world', -1, true, 20),
			row('b', 'log', -1, false),
			// A log snapshot (rank 1): only the leg to table, never from spawn.
			row('c', 'table', 1, true, 3000)
		];
		const r = road(rows);
		const get = (s: string) => r.find((x) => x.stage === s)!;
		expect([get('log').spawnK, get('log').spawnN]).toEqual([1, 2]);
		expect([get('log').reached, get('log').entered]).toEqual([1, 2]);
		expect(get('log').stops).toEqual([{ name: 'cap iron search', n: 1 }]);
		expect([get('table').spawnK, get('table').reached, get('table').entered]).toEqual([0, 1, 2]);
		expect(get('table').cumMedian).toBeNull();
		expect(get('in_world').cumMedian).toBe(20);
		expect(wall(r)).toBeNull();
	});

	it('finds the leakiest leg under half', () => {
		const rows = [0, 1, 2, 3].flatMap((i) => [row(`b${i}`, 'in_world', -1, true, 20), row(`b${i}`, 'log', -1, i === 0)]);
		expect(wall(road(rows))).toEqual({ stage: 'log', stops: 3 });
	});

	it('takes quartiles by nearest rank, as results::quartiles', () => {
		expect(quartiles([1, 2, 3, 4])).toEqual([1, 2, 3]);
		expect(quartiles([7])).toEqual([7, 7, 7]);
		expect(quartiles([])).toBeNull();
		expect(mmss(2060)).toBe('1:43');
		expect(stopName({ ending: 'death', killer: 'death.attack.mob zombie', doing: '' })).toBe('death zombie');
	});

	it('reads the filter from the URL and keeps rows by it', () => {
		const f = parseFilter(new URLSearchParams('window=24h&main=main&seed=s&races=all'));
		expect(f).toEqual({ window: '24h', main: true, seed: 's', real: true, race: null, races: 'all' });
		const now = new Date('2026-12-04T20:00:00Z');
		expect(cutoff('24h', now)).toBe('2026-12-03T20:00:00Z');
		const r = row('a', 'log', -1, true);
		expect(keep(f, now)(r)).toBe(false);
		expect(keep({ ...f, main: false }, now)(r)).toBe(true);
		expect(keep({ ...f, main: false, race: 'other' }, now)(r)).toBe(false);
		expect(denverDay('2026-12-05T06:30:00Z')).toBe('2026-12-04');
	});

	it('shows wide and scoreboard races by default, and a race asked for by id whatever it is', () => {
		const f = parseFilter(new URLSearchParams('window=all'));
		expect(f.races).toBe('wide');
		const now = new Date('2026-12-04T20:00:00Z');
		const agent = { ...row('a', 'nether', 4, false), goal: 'iron-kit' };
		const wide = { ...row('b', 'nether', -1, false), wide: true, goal: 'race' };
		const board = { ...row('c', 'nether', -1, false), scoreboard: true, goal: 'race' };
		expect([agent, wide, board].map(keep(f, now))).toEqual([false, true, true]);
		expect([agent, wide, board].map(keep({ ...f, races: 'race' }, now))).toEqual([false, true, true]);
		expect([agent, wide, board].map(keep({ ...f, races: 'all' }, now))).toEqual([true, true, true]);
		expect(keep({ ...f, race: 'r' }, now)(agent)).toBe(true);
	});

	it('keeps legs met on the same tick out of the leg times (road.rs same_tick)', () => {
		const rows = [
			{ ...row('a', 'iron_kit', 4, true, 9000), leg_ticks: 0 },
			{ ...row('b', 'iron_kit', 4, true, 9500), leg_ticks: 600 },
			row('c', 'iron_kit', 4, false)
		];
		const kit = road(rows)[0];
		expect([kit.reached, kit.entered, kit.sameTick]).toEqual([2, 3, 1]);
		expect(kit.leg).toEqual([600, 600, 600]);
		expect(kit.legFastest).toBe(600);
	});
});
