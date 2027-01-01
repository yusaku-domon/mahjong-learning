import { botThrow } from './bot';
import { claimant, discard, draw, newGame, pass, riichiChoices, ron, tsumo, tsumoScore, waitsWithout, seenBy, type Game, type Tile } from './game';
import { countKinds, shanten } from './shape';

export type Wait = Readonly<{ kind: number; left: number }>;
/** What happens when the chosen tile is thrown. */
export type Outlook = Readonly<{ away: number; waits: readonly Wait[]; furiten: boolean }>;
export type Saved = Readonly<{ seed: number; lesson: boolean; game: Game; history: readonly Game[] }>;

/** One hand at the table: whose move it is, what is chosen, and the way back. */
export class Practice {
  game: Game;
  selected: number | null = null;
  /** The next discard is to declare riichi. */
  declaring = false;
  private history: Game[] = [];

  constructor(readonly seed: number, readonly lesson: boolean) { this.game = newGame(seed, lesson); }
  static resume({ seed, lesson, game, history }: Saved): Practice {
    const practice = new Practice(seed, lesson);
    practice.game = game;
    practice.history = [...history];
    return practice;
  }
  get saved(): Saved { return { seed: this.seed, lesson: this.lesson, game: this.game, history: this.history }; }

  private get ownTurn(): boolean { return this.game.turn === 0 && this.game.phase === 'discard'; }
  get canTsumo(): boolean { return this.ownTurn && tsumoScore(this.game) !== null; }
  get canRon(): boolean { return claimant(this.game) === 0; }
  get inRiichi(): boolean { return this.game.players[0]!.riichi !== null; }
  /** After riichi there is nothing to choose, unless the drawn tile wins. */
  get canAct(): boolean { return this.ownTurn && (!this.inRiichi || this.canTsumo); }
  get riichiChoices(): readonly number[] { return this.ownTurn ? riichiChoices(this.game) : []; }
  get canUndo(): boolean { return this.history.length > 0 && !this.finished; }
  get finished(): boolean { return this.game.phase === 'finished'; }
  get chosen(): Tile | undefined { return this.game.players[0]!.hand.find(t => t.id === this.selected); }

  /** Whether a tile can be thrown now. */
  allows(id: number): boolean {
    if (!this.canAct || !this.game.players[0]!.hand.some(t => t.id === id)) return false;
    return this.inRiichi ? id === this.game.drawnId : !this.declaring || this.riichiChoices.includes(id);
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
    if (!this.canRon) return false;
    this.decide(pass(this.game));
    return true;
  }
  private decide(next: Game) {
    this.history.push(this.game);
    this.game = next;
    this.selected = null;
    this.declaring = false;
  }
  /** What the hand is like after a tile is thrown. */
  outlook(id: number): Outlook {
    const { hand, river } = this.game.players[0]!, { kind } = hand.find(t => t.id === id)!, counts = countKinds(hand.map(t => t.kind));
    counts[kind]!--;
    const waits = waitsWithout(hand, kind);
    return { away: shanten(counts), waits: this.count(waits), furiten: [kind, ...river.map(t => t.kind)].some(k => waits.includes(k)) };
  }
  /** How many of each kind the learner has not seen yet. */
  count(kinds: readonly number[]): Wait[] {
    const seen = seenBy(this.game, 0);
    return kinds.map(kind => ({ kind, left: 4 - seen[kind]! }));
  }
  /** One move of the others, or one that leaves no choice, up to the next choice of the learner. */
  advance(): boolean {
    const { game } = this;
    if (this.canAct || this.canRon || this.finished) return false;
    if (game.phase === 'claim') this.game = ron(game);
    else if (game.phase === 'draw') this.game = draw(game);
    else if (game.turn !== 0 && tsumoScore(game)) this.game = tsumo(game);
    else { const { id, riichi } = botThrow(game); this.game = discard(game, id, riichi); }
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
