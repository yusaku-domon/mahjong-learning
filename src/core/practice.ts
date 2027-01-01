import { botCall, botKan, botThrow } from './bot';
import { call, canThrow, claim, discard, draw, isClosed, kan, mostOf, newGame, ownKans, pass, riichiChoices, ron, tsumo, tsumoScore, waitsWithout, withoutYaku, seenBy, type Call, type Claim, type Game, type Lesson, type OwnKan, type Tile } from './game';
import { plans, prospect, type Prospect } from './plan';
import { countKinds, shanten } from './shape';

export type Wait = Readonly<{ kind: number; left: number }>;
/** What happens when the chosen tile is thrown. An open hand also needs a yaku: these are the ones it can go for.
 *  `bare` are the waits that give no win from a discard without riichi, as there is no yaku. */
export type Outlook = Readonly<{ away: number; waits: readonly Wait[]; furiten: boolean; yaku: readonly string[] | null; bare: readonly number[] }>;
export type Saved = Readonly<{ seed: number; lesson: Lesson; game: Game; history: readonly Game[] }>;

/** One hand at the table: whose move it is, what is chosen, and the way back. */
export class Practice {
  game: Game;
  selected: number | null = null;
  /** The next discard is to declare riichi. */
  declaring = false;
  /** Calls are not offered, only tiles to win with. */
  quiet = false;
  private history: Game[] = [];

  constructor(readonly seed: number, readonly lesson: Lesson) { this.game = newGame(seed, lesson); }
  static resume({ seed, lesson, game, history }: Saved): Practice {
    const practice = new Practice(seed, lesson);
    practice.game = game;
    practice.history = [...history];
    return practice;
  }
  get saved(): Saved { return { seed: this.seed, lesson: this.lesson, game: this.game, history: this.history }; }

  private get ownTurn(): boolean { return this.game.turn === 0 && this.game.phase === 'discard'; }
  get canTsumo(): boolean { return this.ownTurn && tsumoScore(this.game) !== null; }
  /** What the learner is asked about the last discard. */
  get claim(): Claim | null { const asked = claim(this.game); return asked?.seat === 0 && (asked.ron || !this.quiet) ? asked : null; }
  get canRon(): boolean { return this.claim?.ron ?? false; }
  get calls(): readonly Call[] { return this.quiet ? [] : this.claim?.calls ?? []; }
  get kans(): readonly OwnKan[] { return this.ownTurn && !this.quiet ? ownKans(this.game) : []; }
  get inRiichi(): boolean { return this.game.players[0]!.riichi !== null; }
  /** After riichi there is nothing to choose, unless the drawn tile wins or makes a kan. */
  get canAct(): boolean { return this.ownTurn && (!this.inRiichi || this.canTsumo || this.kans.length > 0); }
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
    return true;
  }
  pass(): boolean {
    if (!this.claim) return false;
    this.decide(pass(this.game));
    return true;
  }
  call(option: Call): void { this.decide(call(this.game, option)); }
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
    const yaku = isClosed(player) ? null : plans(counts, melds, mostOf(player), 0).filter(p => p.away <= away + 1).map(p => p.name);
    return { away, waits: this.count(waits), furiten: [kind, ...own].some(k => waits.includes(k)), yaku: yaku && [...new Set(yaku)], bare: waits.length ? withoutYaku(this.game, 0, hand.filter(t => t.id !== id)) : [] };
  }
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
      const asked = claim(game)!, option = asked.seat === 0 || asked.ron ? null : botCall(game, asked);
      this.game = asked.ron ? ron(game) : option ? call(game, option) : pass(game);
    }
    else if (game.phase === 'draw') this.game = draw(game);
    else if (game.turn !== 0 && tsumoScore(game)) this.game = tsumo(game);
    else {
      const option = game.turn === 0 ? null : botKan(game), { id, riichi } = option ? { id: 0, riichi: false } : botThrow(game);
      this.game = option ? kan(game, option) : discard(game, id, riichi);
    }
    return true;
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
