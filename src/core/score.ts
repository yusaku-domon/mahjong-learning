import { countKinds, isEdge, isHonor, isSevenPairs, isThirteenOrphans, readings, type Counts, type Group } from './shape';

/** A set that lies open, or a closed kan. `kind` is the lowest tile. */
export type Called = Readonly<{ type: 'chi' | 'pon' | 'kan' | 'closed kan'; kind: number }>;
/** How a hand was won. Winds are kinds: 27 is east. */
export type Win = Readonly<{
  /** The kinds in the hand, with the winning tile and without the called sets. */
  kinds: readonly number[];
  called?: readonly Called[];
  tile: number;
  tsumo: boolean;
  seatWind: number;
  roundWind: number;
  riichi?: 'riichi' | 'double' | null;
  oneShot?: boolean;
  /** The winning tile was the last of the wall, or the discard after it. */
  last?: boolean;
  /** Won with the very first draw. */
  first?: boolean;
  /** Won with the tile that was drawn after a kan, or with the one that another player added to a triplet. */
  afterKan?: boolean;
  robbed?: boolean;
  dora?: readonly number[];
  ura?: readonly number[];
  /** How many red fives there are. */
  reds?: number;
}>;
/** `han` is 13 for a yakuman. */
export type Yaku = Readonly<{ name: string; reading: string; han: number }>;
export type Fu = Readonly<{ name: string; fu: number }>;
export type Score = Readonly<{
  yaku: readonly Yaku[];
  /** 0 for a yakuman. */
  han: number;
  fu: number;
  fuParts: readonly Fu[];
  /** How many yakuman at once; 0 for an ordinary hand. */
  yakuman: number;
  base: number;
  limit: string | null;
  groups: readonly Group[] | null;
}>;

const YAKUMAN = 13;
const y = (name: string, reading: string, han: number): Yaku => ({ name, reading, han });
const HONORS = [['東', 'トン'], ['南', 'ナン'], ['西', 'シャー'], ['北', 'ペー'], ['白', 'ハク'], ['發', 'ハツ'], ['中', 'チュン']] as const;
const suitOf = (kind: number) => Math.floor(kind / 9);
const GREEN = new Set([19, 20, 21, 23, 25, 32]);

const isClosed = ({ called = [] }: Win) => called.every(c => c.type === 'closed kan');
/** The called sets, as groups of the hand. */
const calledGroups = ({ called = [] }: Win): Group[] => called.map(({ type, kind }) =>
  ({ type: type === 'chi' ? 'run' : 'triplet', kind, open: type !== 'closed kan', kan: type.endsWith('kan') }));
function allKinds(win: Win): number[] {
  return [...win.kinds, ...calledGroups(win).flatMap(g => g.type === 'run' ? [g.kind, g.kind + 1, g.kind + 2] : Array<number>(g.kan ? 4 : 3).fill(g.kind))];
}
function luck(win: Win): Yaku[] {
  const found: Yaku[] = [];
  if (win.riichi === 'double') found.push(y('ダブル立直', 'ダブルリーチ', 2));
  else if (win.riichi) found.push(y('立直', 'リーチ', 1));
  if (win.riichi && win.oneShot) found.push(y('一発', 'イッパツ', 1));
  if (win.tsumo && isClosed(win)) found.push(y('門前清自摸和', 'メンゼンツモ', 1));
  if (win.afterKan) found.push(y('嶺上開花', 'リンシャンカイホウ', 1));
  if (win.robbed) found.push(y('槍槓', 'チャンカン', 1));
  if (win.last) found.push(win.tsumo ? y('海底摸月', 'ハイテイ', 1) : y('河底撈魚', 'ホウテイ', 1));
  return found;
}
/** Yaku that only depend on which tiles there are. */
function colors(c: Counts, closed: boolean): Yaku[] {
  const kinds = c.flatMap((n, k) => n ? [k] : []), found: Yaku[] = [];
  if (kinds.every(k => !isEdge(k))) found.push(y('断么九', 'タンヤオ', 1));
  if (kinds.every(isEdge)) found.push(y('混老頭', 'ホンロウトウ', 2));
  const suits = new Set(kinds.filter(k => !isHonor(k)).map(suitOf));
  if (suits.size === 1) found.push(kinds.some(isHonor) ? y('混一色', 'ホンイツ', closed ? 3 : 2) : y('清一色', 'チンイツ', closed ? 6 : 5));
  return found;
}
/** `c` counts all tiles, also those of the called sets. */
function yakumanOf(win: Win, c: Counts): Yaku[] {
  const found: Yaku[] = [], add = (name: string, reading: string) => found.push(y(name, reading, YAKUMAN));
  const kinds = c.flatMap((n, k) => n ? [k] : []), threes = kinds.filter(k => c[k]! >= 3);
  const own = countKinds(win.kinds), sets = readings(own), called = calledGroups(win), closed = isClosed(win);
  if (win.first) { if (win.seatWind === 27) add('天和', 'テンホウ'); else add('地和', 'チーホウ'); }
  if (isThirteenOrphans(own)) add('国士無双', 'コクシムソウ');
  // With ron the winning tile must be the pair, or one of the triplets is not closed.
  if (closed && sets.some(s => s.filter(g => g.type === 'triplet').length + called.length === 4) && (win.tsumo || own[win.tile] === 2)) add('四暗刻', 'スーアンコウ');
  if (called.filter(g => g.kan).length === 4) add('四槓子', 'スーカンツ');
  if ([31, 32, 33].every(k => threes.includes(k))) add('大三元', 'ダイサンゲン');
  const winds = [27, 28, 29, 30], windThrees = winds.filter(k => c[k]! >= 3).length;
  if (windThrees === 4) add('大四喜', 'ダイスーシー');
  else if (windThrees === 3 && winds.every(k => c[k]! >= 2)) add('小四喜', 'ショウスーシー');
  if (kinds.every(isHonor)) add('字一色', 'ツーイーソー');
  if (sets.length && kinds.every(k => GREEN.has(k))) add('緑一色', 'リューイーソー');
  if (kinds.every(k => isEdge(k) && !isHonor(k))) add('清老頭', 'チンロウトウ');
  const suit = suitOf(kinds[0]!) * 9;
  if (!called.length && kinds.every(k => !isHonor(k) && suitOf(k) * 9 === suit)
    && [3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, i) => c[suit + i]! >= n)) add('九蓮宝燈', 'チューレンポウトウ');
  return found;
}
/** Yaku of four sets and a pair. `ready` is the set that the winning tile finished. */
function setYaku(win: Win, groups: readonly Group[], ready: Group, twoSided: boolean): Yaku[] {
  const closed = isClosed(win), found: Yaku[] = [], runs = groups.filter(g => g.type === 'run'), threes = groups.filter(g => g.type === 'triplet');
  const pair = groups.find(g => g.type === 'pair')!, yakuhai = (k: number) => k >= 31 || k === win.seatWind || k === win.roundWind;
  if (closed && runs.length === 4 && !yakuhai(pair.kind) && twoSided) found.push(y('平和', 'ピンフ', 1));
  const same = new Map<number, number>();
  for (const r of runs) same.set(r.kind, (same.get(r.kind) ?? 0) + 1);
  const twins = [...same.values()].reduce((sum, n) => sum + Math.floor(n / 2), 0);
  if (!closed) { /* These two need a closed hand. */ } else if (twins === 2) found.push(y('二盃口', 'リャンペーコー', 3)); else if (twins === 1) found.push(y('一盃口', 'イーペーコー', 1));
  for (const { kind } of threes) {
    if (kind >= 31) { const [name, reading] = HONORS[kind - 27]!; found.push(y(`役牌 ${name}`, reading, 1)); }
    if (kind === win.seatWind) found.push(y(`自風 ${HONORS[kind - 27]![0]}`, 'ジカゼ', 1));
    if (kind === win.roundWind) found.push(y(`場風 ${HONORS[kind - 27]![0]}`, 'バカゼ', 1));
  }
  const inSuits = (type: Group['type'], rank: number) => [0, 9, 18].every(s => groups.some(g => g.type === type && g.kind === s + rank));
  const ranks = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  if (ranks.some(r => inSuits('run', r))) found.push(y('三色同順', 'サンショクドウジュン', closed ? 2 : 1));
  if (ranks.some(r => inSuits('triplet', r))) found.push(y('三色同刻', 'サンショクドウコウ', 2));
  if ([0, 9, 18].some(s => [0, 3, 6].every(r => same.has(s + r)))) found.push(y('一気通貫', 'イッキツウカン', closed ? 2 : 1));
  if (threes.length === 4) found.push(y('対々和', 'トイトイ', 2));
  if (threes.filter(g => !g.open && (win.tsumo || g !== ready)).length === 3) found.push(y('三暗刻', 'サンアンコウ', 2));
  if (groups.filter(g => g.kan).length === 3) found.push(y('三槓子', 'サンカンツ', 2));
  if (threes.filter(g => g.kind >= 31).length === 2 && pair.kind >= 31) found.push(y('小三元', 'ショウサンゲン', 2));
  const atEdge = (g: Group) => g.type === 'run' ? g.kind % 9 === 0 || g.kind % 9 === 6 : isEdge(g.kind);
  if (runs.length && groups.every(atEdge)) {
    found.push(groups.some(g => isHonor(g.kind)) ? y('混全帯么九', 'チャンタ', closed ? 2 : 1) : y('純全帯么九', 'ジュンチャン', closed ? 3 : 2));
  }
  return found;
}
function fuOf(win: Win, groups: readonly Group[], ready: Group, twoSided: boolean, pinfu: boolean): Fu[] {
  const parts: Fu[] = [{ name: '基本', fu: 20 }];
  const add = (name: string, fu: number) => { if (fu) parts.push({ name, fu }); };
  if (win.tsumo) { if (!pinfu) add('ツモ', 2); } else if (isClosed(win)) add('門前ロン', 10);
  if (pinfu) return parts;
  for (const g of groups) {
    if (g.type === 'triplet') {
      const open = g.open || (!win.tsumo && g === ready);
      add(`${isEdge(g.kind) ? '么九牌' : '中張牌'}の${open ? '明' : '暗'}${g.kan ? '槓' : '刻'}`, (open ? 2 : 4) * (isEdge(g.kind) ? 2 : 1) * (g.kan ? 4 : 1));
    }
    if (g.type === 'pair') {
      if (g.kind >= 31) add('役牌の雀頭', 2);
      if (g.kind === win.seatWind) add('自風の雀頭', 2);
      if (g.kind === win.roundWind) add('場風の雀頭', 2);
    }
  }
  if (ready.type === 'pair') add('単騎待ち', 2);
  else if (ready.type === 'run' && !twoSided) add(win.tile === ready.kind + 1 ? '嵌張待ち' : '辺張待ち', 2);
  // An open hand without any fu is counted as 30.
  if (parts.length === 1) add('鳴いた平和の形', 10);
  return parts;
}
/** The base points, and the name of the limit that was reached. */
export function basePoints(han: number, fu: number): { base: number; limit: string | null } {
  if (han >= 13) return { base: 8000, limit: '数え役満' };
  if (han >= 11) return { base: 6000, limit: '三倍満' };
  if (han >= 8) return { base: 4000, limit: '倍満' };
  if (han >= 6) return { base: 3000, limit: '跳満' };
  const base = fu * 2 ** (han + 2);
  return han >= 5 || base >= 2000 ? { base: 2000, limit: '満貫' } : { base, limit: null };
}
/** The dearest way to count a finished hand. `null` when it is not finished, or has no yaku. */
export function scoreOf(win: Win): Score | null {
  const own = countKinds(win.kinds), c = countKinds(allKinds(win)), called = calledGroups(win);
  const sets = readings(own).map(groups => [...groups, ...called]), pairs = isSevenPairs(own);
  if (!sets.length && !pairs && !isThirteenOrphans(own)) return null;
  const great = yakumanOf(win, c);
  if (great.length) {
    return { yaku: great, han: 0, fu: 0, fuParts: [], yakuman: great.length, base: 8000 * great.length, limit: '役満', groups: sets[0] ?? null };
  }
  const extra: Yaku[] = [], count = (kinds: readonly number[] = []) => kinds.reduce((sum, k) => sum + c[k]!, 0);
  const dora = count(win.dora), ura = win.riichi ? count(win.ura) : 0;
  if (dora) extra.push(y('ドラ', '', dora));
  if (win.reds) extra.push(y('赤ドラ', 'アカドラ', win.reds));
  if (ura) extra.push(y('裏ドラ', 'ウラドラ', ura));
  const common = [...luck(win), ...colors(c, isClosed(win))];
  let best: Score | null = null;
  const offer = (own: Yaku[], fuParts: Fu[], fu: number, groups: readonly Group[] | null) => {
    const yaku = [...common, ...own];
    if (!yaku.length) return;
    yaku.push(...extra);
    const han = yaku.reduce((sum, { han }) => sum + han, 0), { base, limit } = basePoints(han, fu);
    if (!best || base > best.base || (base === best.base && (han > best.han || (han === best.han && fu > best.fu)))) {
      best = { yaku, han, fu, fuParts, yakuman: 0, base, limit, groups };
    }
  };
  if (pairs) offer([y('七対子', 'チートイツ', 2)], [{ name: '七対子', fu: 25 }], 25, null);
  for (const groups of sets) {
    for (const ready of groups) {
      if (called.includes(ready)) continue;
      if (ready.type === 'run' ? win.tile < ready.kind || win.tile > ready.kind + 2 || isHonor(win.tile) : win.tile !== ready.kind) continue;
      // 1-2 waits for 3 only, and 8-9 for 7 only.
      const twoSided = ready.type === 'run'
        && ((win.tile === ready.kind && ready.kind % 9 !== 6) || (win.tile === ready.kind + 2 && ready.kind % 9 !== 0));
      const own = setYaku(win, groups, ready, twoSided), pinfu = own.some(({ name }) => name === '平和');
      const parts = fuOf(win, groups, ready, twoSided, pinfu);
      offer(own, parts, Math.ceil(parts.reduce((sum, { fu }) => sum + fu, 0) / 10) * 10, groups);
    }
  }
  return best;
}

/** What each of the others pays: rounded up to hundreds. `dealerPays` is null when the dealer won. */
export function payments(base: number, dealerWon: boolean, tsumo: boolean) {
  const up = (n: number) => Math.ceil(n / 100) * 100;
  if (!tsumo) return { ron: up(base * (dealerWon ? 6 : 4)), dealer: 0, child: 0 };
  return { ron: 0, dealer: dealerWon ? 0 : up(base * 2), child: up(base * (dealerWon ? 2 : 1)) };
}
export type Bill = Readonly<{
  winner: number; dealer: number;
  /** Who threw the tile; `null` if it was drawn. */
  from: number | null;
  base: number; honba: number; deposit: number;
  /** Who gave away the set that made a yakuman certain pays for that one. */
  liable?: number | null;
}>;
/** What each seat gains or pays. */
export function settlement({ winner, dealer, from, base, honba, deposit, liable = null }: Bill): number[] {
  const changes = [0, 0, 0, 0], won = winner === dealer;
  const share = (base: number, honba: number) => {
    const pay = payments(base, won, from === null);
    for (let seat = 0; seat < 4; seat++) {
      if (seat === winner) continue;
      if (from === null) changes[seat]! -= (seat === dealer ? pay.dealer : pay.child) + honba * 100;
      else if (seat === from) changes[seat]! -= pay.ron + honba * 300;
    }
  };
  if (liable === null || liable === from) share(base, honba);
  else {
    if (base > 8000) share(base - 8000, 0);
    const { ron } = payments(8000, won, false);
    changes[liable]! -= (from === null ? ron : ron / 2) + honba * 300;
    if (from !== null) changes[from]! -= ron / 2;
  }
  changes[winner] = deposit - changes.reduce((a, b) => a + b, 0);
  return changes;
}
