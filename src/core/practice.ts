import { botDiscard, discard, draw, newGame, type Game, type Tile } from './game';

/** One practice at the table: whose move it is, what is chosen, and the way back. */
export class Practice {
  game: Game;
  selected: number | null = null;
  private history: Game[] = [];

  constructor(seed: number, lesson: boolean) { this.game = newGame(seed, lesson); }

  get canAct(): boolean { return this.game.turn === 0 && this.game.phase === 'discard'; }
  get canUndo(): boolean { return this.history.length > 0; }
  get finished(): boolean { return this.game.phase === 'finished'; }
  get chosen(): Tile | undefined { return this.game.players[0]!.hand.find(t => t.id === this.selected); }

  /** The first press chooses a tile, the second one says that it is to be thrown. */
  press(id: number): 'chosen' | 'throw' | 'ignored' {
    if (!this.canAct || !this.game.players[0]!.hand.some(t => t.id === id)) return 'ignored';
    if (this.selected === id) return 'throw';
    this.selected = id;
    return 'chosen';
  }
  throwChosen(): Tile | null {
    const tile = this.chosen;
    if (!this.canAct || !tile) return null;
    this.history.push(this.game);
    this.game = discard(this.game, tile.id);
    this.selected = null;
    return tile;
  }
  /** One draw or one discard, up to the next choice of the learner. */
  advance(): boolean {
    if (this.canAct || this.finished) return false;
    this.game = this.game.phase === 'draw' ? draw(this.game) : discard(this.game, botDiscard(this.game));
    return true;
  }
  skip(): void { while (this.advance()); }
  undo(): boolean {
    const before = this.history.pop();
    if (!before) return false;
    this.game = before;
    this.selected = null;
    return true;
  }
}
