/** The shape of a hand. `Counts` says how many of each of the 34 kinds there are.
 *  Sets that were called lie apart: only the tiles in the hand are counted, and there are three less for each of them. */
export type Counts = readonly number[];
/** `kind` is the lowest tile of a run. */
export type Group = Readonly<{ type: 'run' | 'triplet' | 'pair'; kind: number; open?: boolean; kan?: boolean }>;

export const isHonor = (kind: number) => kind >= 27;
/** Ones, nines and honors. */
export const isEdge = (kind: number) => isHonor(kind) || kind % 9 === 0 || kind % 9 === 8;
const EDGES = Array.from({ length: 34 }, (_, k) => k).filter(isEdge);

export function countKinds(kinds: Iterable<number>): number[] {
  const counts = Array<number>(34).fill(0);
  for (const k of kinds) counts[k]!++;
  return counts;
}
const startsRun = (c: Counts, k: number) => !isHonor(k) && k % 9 < 7 && c[k]! > 0 && c[k + 1]! > 0 && c[k + 2]! > 0;

export const isSevenPairs = (c: Counts) => c.filter(n => n === 2).length === 7;
export const isThirteenOrphans = (c: Counts) =>
  EDGES.every(k => c[k]! > 0) && EDGES.reduce((sum, k) => sum + c[k]!, 0) === 14;

/** Every way to read a hand as sets and a pair. */
export function readings(counts: Counts): Group[][] {
  const found: Group[][] = [], c = [...counts], sets: Group[] = [];
  const split = (from: number) => {
    let k = from;
    while (k < 34 && !c[k]) k++;
    if (k === 34) { found.push([...sets]); return; }
    if (c[k]! >= 3) {
      c[k]! -= 3; sets.push({ type: 'triplet', kind: k });
      split(k);
      sets.pop(); c[k]! += 3;
    }
    if (startsRun(c, k)) {
      c[k]!--; c[k + 1]!--; c[k + 2]!--; sets.push({ type: 'run', kind: k });
      split(k);
      sets.pop(); c[k]!++; c[k + 1]!++; c[k + 2]!++;
    }
  };
  for (let k = 0; k < 34; k++) {
    if (c[k]! < 2) continue;
    c[k]! -= 2; sets.push({ type: 'pair', kind: k });
    split(0);
    sets.pop(); c[k]! += 2;
  }
  return found;
}
/** Whether a hand is finished, with or without a yaku. */
export const isComplete = (c: Counts) => isSevenPairs(c) || isThirteenOrphans(c) || readings(c).length > 0;

/** For one suit, or for the honors: how many tiles are missing for `m` sets, without (0..4) and with (5..9) a pair.
 *  It goes from rank to rank and never plans more tiles of a kind than `most` allows. */
const suits = new Map<string, readonly number[]>();
function missingIn(c: Counts, most: Counts, honors: boolean): readonly number[] {
  const key = (honors ? 'h' : 's') + c.join('') + most.join('');
  const known = suits.get(key);
  if (known) return known;
  // A state is the sets and the pair so far, and the runs that began one rank and two ranks before.
  let states = Array<number>(250).fill(Infinity);
  states[0] = 0;
  c.forEach((held, rank) => {
    const next = Array<number>(250).fill(Infinity), mostRuns = honors || rank > 6 ? 0 : 4;
    states.forEach((cost, state) => {
      if (cost === Infinity) return;
      const made = Math.floor(state / 25), one = Math.floor(state / 5) % 5, two = state % 5;
      for (let pair = made < 5 ? 1 : 0; pair >= 0; pair--) {
        for (let triplet = 0; triplet < 2; triplet++) {
          for (let runs = 0; runs <= mostRuns; runs++) {
            const need = pair * 2 + triplet * 3 + runs + one + two;
            if (need > most[rank]! || made % 5 + triplet + runs > 4) break;
            const to = ((made + pair * 5 + triplet + runs) * 5 + runs) * 5 + one;
            next[to] = Math.min(next[to]!, cost + Math.max(0, need - held));
          }
        }
      }
    });
    states = next;
  });
  const missing = Array.from({ length: 10 }, (_, made) => states[made * 25]!);
  suits.set(key, missing);
  return missing;
}
const FOUR: Counts = Array<number>(34).fill(4);
/** How many tiles are missing until the hand is ready: 0 is ready, -1 is finished. Takes 13 or 14 tiles, or three less
 *  for each called set. `most` is how many tiles of a kind the hand can have: fewer than four if some lie in called sets. */
export function shanten(c: Counts, most: Counts = FOUR): number {
  const called = Math.floor((14 - c.reduce((a, b) => a + b, 0)) / 3);
  let all = missingIn(c.slice(27), most.slice(27), true);
  for (const from of [0, 9, 18]) {
    const parts = missingIn(c.slice(from, from + 9), most.slice(from, from + 9), false), sum = Array<number>(10).fill(Infinity);
    for (let i = 0; i < 10; i++) for (let j = 0; i % 5 + j < (i < 5 ? 10 : 5); j++) {
      if (i % 5 + j % 5 < 5) sum[i + j] = Math.min(sum[i + j]!, all[i]! + parts[j]!);
    }
    all = sum;
  }
  const sets = all[9 - called]! - 1;
  if (called) return sets;
  const kinds = c.filter(n => n > 0).length, pairs = c.filter(n => n > 1).length;
  const edges = EDGES.filter(k => c[k]! > 0).length, edgePair = EDGES.some(k => c[k]! > 1) ? 1 : 0;
  return Math.min(sets, 6 - pairs + Math.max(0, 7 - kinds), 13 - edges - edgePair);
}
/** The kinds that bring a hand that is to draw nearer to the end. A fifth tile of a kind does not exist. */
export function improving(c: Counts, most: Counts = FOUR): number[] {
  const now = shanten(c, most), more = [...c], found: number[] = [];
  for (let k = 0; k < 34; k++) {
    if (c[k]! >= most[k]!) continue;
    more[k]!++;
    if (shanten(more, most) < now) found.push(k);
    more[k]!--;
  }
  return found;
}
/** What a hand that is to draw waits for. It is ready when this is not empty. */
export const waits = (c: Counts, most: Counts = FOUR): number[] => shanten(c, most) === 0 ? improving(c, most) : [];
