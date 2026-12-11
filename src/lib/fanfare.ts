import { LONG_WORD_BONUS, SQUARE_BONUS } from "../../shared/config";
import { cellKey, type Board } from "../../shared/engine/board";
import { runsAndLoners } from "../../shared/engine/runs";
import { scoreTurn, type Placement } from "../../shared/engine/score";
import { newSquareBlocks } from "../../shared/engine/squares";

/** A bonus to say over the board: what it paid, and the square it rises from. */
export interface Fanfare {
  cell: string;
  text: string;
}

/**
 * The bonuses a play earned, each placed on the board: a "+33" from the
 * middle of every 3×3 it closed, then a "+5" from the middle of every long
 * word it made or made longer.
 *
 * Built from the engine's own answers rather than a second set of rules:
 * which words count as long comes from `scoreTurn`, and where they lie from
 * `runsAndLoners`, which `scoreTurn` walks in the same order.
 */
export function fanfare(before: Board, after: Board, placements: readonly Placement[]): Fanfare[] {
  if (placements.length === 0) return [];

  const squares = newSquareBlocks(before, after, placements).map((block) => {
    const mid = Math.floor(block.k / 2);
    return { cell: cellKey(block.x + mid, block.y + mid), text: `+${SQUARE_BONUS}` };
  });

  const score = scoreTurn(after, placements, { before });
  const { runs, lone } = runsAndLoners(after, placements);
  const cellsOf = [...runs.map((run) => run.cells), ...lone.map((p) => [p])];
  const longWords = score.words.flatMap((word, i) => {
    const cells = cellsOf[i];
    if (!word.long || cells === undefined || cells.length === 0) return [];
    const middle = cells[Math.floor(cells.length / 2)];
    return [{ cell: cellKey(middle.x, middle.y), text: `+${LONG_WORD_BONUS}` }];
  });

  return [...squares, ...longWords];
}
