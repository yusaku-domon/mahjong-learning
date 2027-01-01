import { botCall, botEnds, botKan, botThrow, isSafe, rivalsOf, type Level } from './bot';
import { call, canEnd, canThrow, claim, discard, draw, endByNine, isClosed, kan, mostOf, newGame, ownKans, pass, riichiChoices, ron, tsumo, tsumoScore, waitsWithout, windsOf, withoutYaku, seenBy, type Call, type Claim, type Game, type Lesson, type OwnKan, type Setting, type Tile } from './game';
import { plans, prospect, type Prospect } from './plan';
import { countKinds, shanten } from './shape';

export type Wait = Readonly<{ kind: number; left: number }>;
/** What happens when the chosen tile is thrown. An open hand also needs a yaku: these are the ones it can go for.
 *  `bare` are the waits that give no win from a discard without riichi, as there is no yaku. */
export type Outlook = Readonly<{ away: number; waits: readonly Wait[]; furiten: boolean; yaku: readonly string[] | null; bare: readonly number[] }>;
export type Saved = Readonly<{ seed: number; lesson: Lesson; level: Level; game: Game; history: readonly Game[] }>;
/** What is best to do now, as a strong player who sees the same would. */
export type Advice = Readonly<{ do: 'win' } | { do: 'pass' } | { do: 'end' } | { do: 'throw'; id: number; riichi: boolean } | { do: 'call'; option: Call } | { do: 'kan'; option: OwnKan }>;

/** One hand at the table: whose move it is, what is chosen, and the way back. */
export class Practice {
  game: Game;
  selected: number | null = null;
  /** The next discard is to declare riichi. */
  declaring = false;
  /** Calls are not offered, only tiles to win with. */
  quiet = false;
  /** What goes by itself: winning, and throwing each drawn tile. */
  autoWin = false;
  autoThrow = false;
  private history: Game[] = [];

  constructor(readonly seed: number, readonly lesson: Lesson, setting: Partial<Setting> = {}, readonly level: Level = 'normal') { this.game = newGame(seed, lesson, setting); }
  static resume({ seed, lesson, level, game, history }: Saved): Practice {
    const practice = new Practice(seed, lesson, {}, level);
    practice.game = game;
    practice.history = [...history];
    return practice;
  }
  get saved(): Saved { return { seed: this.seed, lesson: this.lesson, level: this.level, game: this.game, history: this.history }; }

  private get ownTurn(): boolean { return this.game.turn === 0 && this.game.phase === 'discard'; }
  /** Nothing is asked, as the learner wants it to go by itself. */
  private get bySelf(): boolean {
    if (!this.ownTurn) return false;
    if (tsumoScore(this.game)) return this.autoWin;
    return this.autoThrow && this.game.drawnId !== null;
  }
  get canTsumo(): boolean { return this.ownTurn && tsumoScore(this.game) !== null; }
  /** What the learner is asked about the last discard. */
  get claim(): Claim | null { const asked = claim(this.game); return asked?.seat === 0 && (asked.ron ? !this.autoWin : !this.quiet) ? asked : null; }
  get canRon(): boolean { return this.claim?.ron ?? false; }
  get calls(): readonly Call[] { return this.quiet ? [] : this.claim?.calls ?? []; }
  get kans(): readonly OwnKan[] { return this.ownTurn && !this.quiet ? ownKans(this.game) : []; }
  get inRiichi(): boolean { return this.game.players[0]!.riichi !== null; }
  /** After riichi there is nothing to choose, unless the drawn tile wins or makes a kan. */
  get canAct(): boolean { return this.ownTurn && !this.bySelf && (!this.inRiichi || this.canTsumo || this.kans.length > 0); }
  get canEnd(): boolean { return this.canAct && canEnd(this.game); }
  get riichiChoices(): readonly number[] { return this.ownTurn ? riichiChoices(this.game) : []; }
  get canUndo(): boolean { return this.history.length > 0 && !this.finished; }
  get finished(): boolean { return this.game.phase === 'finished'; }
  get chosen(): Tile | undefined { return this.game.players[0]!.hand.find(t => t.id === this.selected); }

  /** Whether a tile can be thrown now. */
  allows(id: number): boolean {
    const tile = this.game.players[0]!.hand.find(t => t.id === id);
    return this.canAct && tile !== undefined && canThrow(this.game, tile) && (!this.declaring || this.riichiChoices.includes(id));
  }
  /** The first press chooses a tile, the second one says that it is to be thrown. */
  press(id: number): 'chosen' | 'throw' | 'ignored' {
    if (!this.allows(id)) return 'ignored';
    if (this.selected === id) return 'throw';
    this.selected = id;
    return 'chosen';
  }
  /** Turns the declaration on or off. With only one tile to throw, that one is chosen. */
  declare(on = !this.declaring): void {
    const choices = this.riichiChoices;
    this.declaring = on && choices.length > 0;
    if (!this.declaring) { this.selected = null; return; }
    if (this.selected === null || !choices.includes(this.selected)) this.selected = null;
    const kinds = new Set(choices.map(id => this.game.players[0]!.hand.find(t => t.id === id)!.kind));
    if (kinds.size === 1) this.selected = choices.includes(this.game.drawnId!) ? this.game.drawnId : choices[0]!;
  }
  throwChosen(): Tile | null {
    const tile = this.chosen;
    if (!tile || !this.allows(tile.id)) return null;
    this.decide(discard(this.game, tile.id, this.declaring));
    return tile;
  }
  win(): boolean {
    if (this.canTsumo) this.decide(tsumo(this.game)); else if (this.canRon) this.decide(ron(this.game)); else return false;
    // Others may win with the same tile.
    this.skip();
    return true;
  }
  pass(): boolean {
    if (!this.claim) return false;
    this.decide(pass(this.game));
    return true;
  }
  call(option: Call): void { this.decide(call(this.game, option)); }
  end(): boolean {
    if (!this.canEnd) return false;
    this.decide(endByNine(this.game));
    return true;
  }
  kan(option: OwnKan): void { this.decide(kan(this.game, option)); }
  /** How many tiles are missing until the hand is ready. */
  get away(): number { const player = this.game.players[0]!; return shanten(countKinds(player.hand.map(t => t.kind)), mostOf(player)); }
  /** What a call would lead to. */
  prospect(option: Call): Prospect | null { return prospect(call(this.game, option), 0); }
  private decide(next: Game) {
    this.history.push(this.game);
    this.game = next;
    this.selected = null;
    this.declaring = false;
  }
  /** What the hand is like after a tile is thrown. */
  outlook(id: number): Outlook {
    const player = this.game.players[0]!, { hand, melds } = player, { kind } = hand.find(t => t.id === id)!, counts = countKinds(hand.map(t => t.kind));
    counts[kind]!--;
    const waits = waitsWithout(player, kind), own = this.game.thrown.flatMap(t => t.seat === 0 ? [t.kind] : []), away = shanten(counts, mostOf(player));
    const yaku = isClosed(player) ? null : plans(counts, melds, mostOf(player), windsOf(this.game, 0)).filter(p => p.away <= away + 1).map(p => p.name);
    return { away, waits: this.count(waits), furiten: [kind, ...own].some(k => waits.includes(k)), yaku: yaku && [...new Set(yaku)], bare: waits.length ? withoutYaku(this.game, 0, hand.filter(t => t.id !== id)) : [] };
  }
  /** How many tiles that are left bring the hand nearer to ready, after one is thrown. */
  useful(id: number): number {
    const player = this.game.players[0]!, most = mostOf(player), counts = countKinds(player.hand.filter(t => t.id !== id).map(t => t.kind)), away = shanten(counts, most);
    return seenBy(this.game, 0).reduce((sum, known, kind) => known < 4 && counts[kind]! < most[kind]! && shanten(counts.map((n, k) => k === kind ? n + 1 : n), most) < away ? sum + 4 - known : sum, 0);
  }
  /** Whether a kind is safe against everyone who declared riichi. `null` if nobody has. */
  safe(kind: number): boolean | null { return rivalsOf(this.game, 0).length ? isSafe(this.game, 0, kind) : null; }
  /** How many of each kind the learner has not seen yet. */
  count(kinds: readonly number[]): Wait[] {
    const seen = seenBy(this.game, 0);
    return kinds.map(kind => ({ kind, left: 4 - seen[kind]! }));
  }
  /** One move of the others, or one that leaves no choice, up to the next choice of the learner. */
  advance(): boolean {
    const { game } = this;
    if (this.canAct || this.claim || this.finished) return false;
    if (game.phase === 'claim') {
      const asked = claim(game)!, option = asked.seat === 0 || asked.ron ? null : botCall(game, asked, this.level);
      this.game = asked.ron ? ron(game) : option ? call(game, option) : pass(game);
    }
    else if (game.phase === 'draw') this.game = draw(game);
    else if (tsumoScore(game)) this.game = tsumo(game);
    else if (game.turn === 0) this.game = discard(game, game.drawnId!);
    else if (botEnds(game)) this.game = endByNine(game);
    else {
      const option = botKan(game, this.level), { id, riichi } = option ? { id: 0, riichi: false } : botThrow(game, this.level);
      this.game = option ? kan(game, option) : discard(game, id, riichi);
    }
    return true;
  }
  private advised: { game: Game; quiet: boolean; advice: Advice | null } | null = null;
  /** What a strong player would do in the place of the learner. It only looks at what can be seen from there. */
  get advice(): Advice | null {
    const { game, quiet } = this;
    if (this.advised?.game !== game || this.advised.quiet !== quiet) this.advised = { game, quiet, advice: this.advise() };
    return this.advised.advice;
  }
  private advise(): Advice | null {
    const { game } = this, asked = this.claim;
    if (asked) {
      if (asked.ron) return { do: 'win' };
      const option = botCall(game, asked, 'hard');
      return option ? { do: 'call', option } : { do: 'pass' };
    }
    if (!this.canAct) return null;
    if (this.canTsumo) return { do: 'win' };
    if (botEnds(game)) return { do: 'end' };
    const option = game.drawnId === null || this.quiet ? null : botKan(game, 'hard');
    return option ? { do: 'kan', option } : { do: 'throw', ...botThrow(game, 'hard') };
  }
  skip(): void { while (this.advance()); }
  undo(): boolean {
    const before = this.canUndo && this.history.pop();
    if (!before) return false;
    this.game = before;
    this.selected = null;
    this.declaring = false;
    return true;
  }
}
