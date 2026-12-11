import { describe, expect, test } from "vitest";
import { LONG_WORD_BONUS, SQUARE_BONUS } from "../../shared/config";
import { makeBoard, type TileSpec } from "../../shared/engine/board";
import { applyPlacements } from "../../shared/engine/legality";
import type { Placement } from "../../shared/engine/score";
import { fanfare } from "./fanfare";

const place = (specs: TileSpec[]): Placement[] =>
  specs.map(({ x, y, letter }) => ({ x, y, letter, isBlank: false }));

describe("fanfare", () => {
  test("a long word rises from its middle letter", () => {
    const before = makeBoard([]);
    const play = place([
      { x: 0, y: 0, letter: "R" },
      { x: 1, y: 0, letter: "I" },
      { x: 2, y: 0, letter: "S" },
      { x: 3, y: 0, letter: "E" },
      { x: 4, y: 0, letter: "N" },
    ]);
    expect(fanfare(before, applyPlacements(before, play), play)).toEqual([
      { cell: "2,0", text: `+${LONG_WORD_BONUS}` },
    ]);
  });

  test("a closed 3×3 rises from its middle square", () => {
    // Three rows of CAT, the bottom one laid this turn.
    const before = makeBoard([
      { x: 0, y: 0, letter: "C" },
      { x: 1, y: 0, letter: "A" },
      { x: 2, y: 0, letter: "T" },
      { x: 0, y: 1, letter: "A" },
      { x: 1, y: 1, letter: "R" },
      { x: 2, y: 1, letter: "E" },
    ]);
    const play = place([
      { x: 0, y: 2, letter: "T" },
      { x: 1, y: 2, letter: "E" },
      { x: 2, y: 2, letter: "N" },
    ]);
    expect(fanfare(before, applyPlacements(before, play), play)).toEqual([
      { cell: "1,1", text: `+${SQUARE_BONUS}` },
    ]);
  });

  test("a short word earns nothing to say", () => {
    const before = makeBoard([]);
    const play = place([
      { x: 0, y: 0, letter: "C" },
      { x: 1, y: 0, letter: "A" },
      { x: 2, y: 0, letter: "T" },
    ]);
    expect(fanfare(before, applyPlacements(before, play), play)).toEqual([]);
  });
});
