import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { hintResult } from "./hintResult";

export const gameStatus = v.union(
  v.literal("lobby"),
  v.literal("active"),
  v.literal("finished"),
);

export const placement = v.object({
  x: v.number(),
  y: v.number(),
  letter: v.string(),
  isBlank: v.boolean(),
});

/** One player's finished game, added up (shared/summary.ts). */
export const playerSummary = v.object({
  userId: v.id("users"),
  turns: v.number(),
  passes: v.number(),
  trades: v.number(),
  points: v.number(),
  tilesPlayed: v.number(),
  stacks: v.number(),
  squares: v.number(),
  /** Absent on games summed up before long words were counted. */
  longWords: v.optional(v.number()),
  bestPlay: v.union(
    v.null(),
    v.object({
      turnNumber: v.number(),
      words: v.array(v.string()),
      score: v.number(),
    }),
  ),
});

export default defineSchema({
  /**
   * App-level mirror of the Better Auth user, kept in sync by the triggers in
   * `auth.ts`. Game documents reference this row, not the component's, so the
   * game schema does not depend on the auth provider.
   */
  users: defineTable({
    /** The Better Auth user id, which is also the JWT subject. */
    authId: v.string(),
    email: v.optional(v.string()),
    /**
     * The name Google gave us. Private to its owner: other players see
     * `displayName`, so signing in with Google never tells a stranger who
     * you are.
     */
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    /**
     * The name this player chose to be shown as. Absent until they choose
     * one, and the auth triggers never write it, so signing in again cannot
     * put the Google name back.
     */
    displayName: v.optional(v.string()),
    /**
     * When the account was deleted. The row stays, emptied, so the finished
     * games it played still point at somebody; `authId` is changed so nothing
     * can sign in as it again.
     */
    deletedAt: v.optional(v.number()),
    /**
     * An account made to try the game before signing up for one. Stamped as
     * the row is created rather than asked of Better Auth on every read: it
     * cannot change for a given account -- making a real one makes a new row.
     */
    isGuest: v.optional(v.boolean()),
    /**
     * Lifetime stats. Optional because rows created before stats existed have
     * none, and an absent count reads the same as zero.
     */
    wins: v.optional(v.number()),
    gamesPlayed: v.optional(v.number()),
    /** Best final score in a single game. */
    bestGameScore: v.optional(v.number()),
    /** Best score from one turn. */
    bestTurnScore: v.optional(v.number()),
    /**
     * Which rules the numbers above were set under. When it falls behind, the
     * record is stale rather than wrong: it is shown as empty and cleared the
     * next time a game finishes.
     */
    statsVersion: v.optional(v.number()),
    /**
     * The newest rules version this player has been told about. Behind
     * RULES_VERSION, they get a note saying what changed. Absent on rows from
     * before it was tracked, which read as having seen version 9.
     */
    rulesSeen: v.optional(v.number()),
    /** Offered the tutorial, or opened it from the menu. Absent reads as not yet. */
    tutorialSeen: v.optional(v.boolean()),
  })
    .index("by_authId", ["authId"])
    .index("by_email", ["email"]),

  /**
   * A personal invite link. One row per user, replaced rather than added to,
   * so a reset really does retire the old address.
   */
  friendLinks: defineTable({
    userId: v.id("users"),
    /** The secret half of the URL. Anyone holding it can become a friend. */
    token: v.string(),
    /**
     * Stops working after this, so a forwarded link cannot be used forever.
     * Optional only for rows written before links ran out; absent counts as
     * expired, and sending a new link puts the row right.
     */
    expiresAt: v.optional(v.number()),
  })
    .index("by_token", ["token"])
    .index("by_user", ["userId"]),

  /**
   * What is left in a game's bag, as counts by letter.
   *
   * Its own table because it must never reach a player: `getGame` returns the
   * game document more or less whole, and the tiles nobody has drawn yet are
   * the one thing at the table that is secret from everybody.
   */
  bags: defineTable({
    gameId: v.id("games"),
    letters: v.record(v.string(), v.number()),
  }).index("by_game", ["gameId"]),

  games: defineTable({
    /**
     * No longer given to a player's game: the lobby tells games apart by who
     * they are against. Games made before that keep the name they were dealt,
     * and the bench writes its sweep tag here so a run can be read back.
     */
    name: v.optional(v.string()),
    status: gameStatus,
    boardSize: v.number(),
    /** Which hand-drawn layout this game is played on (shared/boards.ts). */
    layout: v.optional(v.string()),
    /**
     * Left over from the premium corners, which are gone. Kept optional so
     * games dealt while they existed still validate; nothing reads it.
     */
    premium: v.optional(
      v.array(v.object({ x: v.number(), y: v.number(), letter: v.string() })),
    ),
    /** Game ends once this many tiles are on the board (design.md §6). */
    endThreshold: v.number(),
    playerCount: v.number(),
    /** Seat whose turn it is; seats are 0..playerCount-1. */
    currentSeat: v.number(),
    /** Increments once per play, across all players. */
    turnNumber: v.number(),
    /** Denormalised: Convex has no count operator, and §6 reads this often. */
    tileCount: v.number(),
    /**
     * @deprecated No longer written (rules version 11): going out no longer
     * fixes a last turn (§6). Kept so rows that carry it still validate.
     *
     * The last turn of the game, set when a player goes out -- their turn plus
     * one more for everyone else. The game finishes after it, so the round
     * completes and every player has had an equal number of turns (§6).
     *
     * This described a `tileCount`/`endThreshold` trigger until 2026-09-05 and
     * nothing ever wrote it, so the field was always undefined and the game
     * really ended mid-round on whoever went out.
     */
    endsAfterTurn: v.optional(v.number()),
    /**
     * Turns in a row where nobody placed a tile. A full round of them, among
     * the players not yet out, ends the game (§6).
     */
    consecutivePasses: v.optional(v.number()),
    /**
     * The turn has nowhere to go: a game among friends is playable before
     * every seat is spoken for, so the rotation can come round to a seat
     * nobody is in. Set when that happens, cleared by whoever sits down and
     * takes the turn.
     *
     * A flag rather than something worked out from the seats, because after a
     * held turn `currentSeat` names an occupied seat -- the player who just
     * moved -- and nothing else in the row tells "held, waiting for somebody"
     * apart from "their turn came round again".
     */
    turnHeld: v.optional(v.boolean()),
    /**
     * Racks already dealt for seats nobody has taken yet, handed out in order
     * as they fill (`joinSeat`). Every seat is dealt when the game is made, so
     * a swap made before the table fills goes back into a bag the other
     * seats have already drawn from, as it would once they had sat down.
     * Absent on games made before this.
     */
    reservedRacks: v.optional(v.array(v.array(v.string()))),
    /** Set when the game finishes; ties give every leader a win. */
    winnerIds: v.optional(v.array(v.id("users"))),
    /**
     * When the game ended, for putting finished games in the order they
     * finished. Absent on games that ended before this was recorded, which
     * fall back to when they began -- the closest thing those rows have.
     */
    finishedAt: v.optional(v.number()),
    /** Players who quit. They forfeit and cannot win. */
    resignedBy: v.optional(v.array(v.id("users"))),
    /**
     * Who turned the invitation down, on a game cancelled by a decline.
     *
     * Kept because a game that simply vanished from the lobby reads as a bug
     * rather than as an answer. Whoever is left is told once, the next time
     * they open the app.
     */
    declinedBy: v.optional(v.id("users")),
    /**
     * Who has already been told. An array rather than a flag: a three-player
     * game has two people to tell, and they open the app at their own times.
     */
    declineSeenBy: v.optional(v.array(v.id("users"))),
    createdBy: v.id("users"),
    /**
     * Listed for anyone with an account to find and join.
     *
     * Optional because every game made before open games predates it, and an
     * absent flag reads as private -- which is what those games are.
     */
    isPublic: v.optional(v.boolean()),
    /**
     * The game made to play this table again.
     *
     * Kept so that the button means the same thing to everybody who presses
     * it: the second person to ask is sent to the rematch the first one made,
     * rather than to a rival table where they sit waiting on an answer from
     * somebody already sitting at the other one.
     */
    rematchId: v.optional(v.id("games")),
    /**
     * The game a run of rematches began with, on every rematch in it; absent
     * on the first game, whose own id is the series. Every game in the run
     * can find the newest one from this, so an old game opened to look back
     * at leads to the table being played now rather than one step along.
     */
    seriesId: v.optional(v.id("games")),
    /**
     * The rules in force when this game was created. Absent on games from
     * before it was recorded, which are older than the current rules by
     * definition and so count for nothing.
     */
    rulesVersion: v.optional(v.number()),
    /**
     * A practice game: the Hint button is offered, and nothing here counts
     * toward anybody's record. Set when the game is made and never changed;
     * absent reads as an ordinary game.
     */
    hints: v.optional(v.boolean()),
    /**
     * How the game went, a player at a time (`summarizeGame`): worked out
     * once, when it finishes, since nothing reads it before then. Absent on
     * games that finished before it was recorded.
     */
    summary: v.optional(v.array(playerSummary)),
  })
    .index("by_status", ["status"])
    // Public games still in their lobby, without reading every game ever
    // played to find them.
    .index("by_public_and_status", ["isPublic", "status"])
    .index("by_series", ["seriesId"]),

  /** One row per player per game: seat, score, and their private rack. */
  players: defineTable({
    gameId: v.id("games"),
    userId: v.id("users"),
    seat: v.number(),
    score: v.number(),
    letters: v.array(v.string()),
    /**
     * Blanks left for the whole game (design.md §5). Optional because rows
     * created before blanks became an allowance carry the old single-slot
     * boolean instead.
     */
    blanks: v.optional(v.number()),
    /** @deprecated the per-turn blank slot, kept so old rows still validate. */
    blank: v.boolean(),
    /** Whether this game's one free swap of the whole rack is spent. */
    swapped: v.optional(v.boolean()),
    /**
     * Set when a machine holds this seat, and how well it plays.
     *
     * A bot is a player like any other — its own users row, its own rack out
     * of the same bag, its own turn in the order — so scores, the ending and
     * the board need to know nothing about it. This is the only difference.
     */
    bot: v.optional(
      v.union(v.literal("easy"), v.literal("medium"), v.literal("hard")),
    ),
    /**
     * The name this seat plays under in a public game, where the people at
     * the table did not choose each other.
     *
     * Written for every human seat including the one that made the game, so
     * that no seat is the one without a disguise. Absent on a private game,
     * where nobody needs one, and absent on a machine's seat, which has no
     * identity to protect: a machine is its own name to everybody.
     */
    alias: v.optional(v.string()),
    /**
     * "invited" until the player accepts. Optional because rows created before
     * invitations existed are all seated players; absent reads as "joined".
     */
    status: v.optional(v.union(v.literal("invited"), v.literal("joined"))),
    /**
     * The game has finished and this player has not been told yet. Set on
     * every person at the table when it ends, cleared when they dismiss the
     * game-over notice. Absent on games that ended before the notice existed,
     * which is what keeps it from announcing a player's whole history at once.
     */
    resultPending: v.optional(v.boolean()),
  })
    .index("by_game", ["gameId"])
    .index("by_game_and_user", ["gameId", "userId"])
    .index("by_game_and_seat", ["gameId", "seat"])
    .index("by_user", ["userId"])
    .index("by_user_and_resultPending", ["userId", "resultPending"]),

  /**
   * A friendship, stored as a single row rather than one per direction.
   * `requesterId` sent it, `addresseeId` accepts or declines. Both ids are
   * indexed so either side can list their own.
   */
  friendships: defineTable({
    requesterId: v.id("users"),
    addresseeId: v.id("users"),
    status: v.union(v.literal("pending"), v.literal("accepted")),
  })
    .index("by_requester", ["requesterId"])
    .index("by_addressee", ["addresseeId"])
    .index("by_pair", ["requesterId", "addresseeId"]),

  /**
   * A friend request sent to an address that has never signed in. Claimed when
   * somebody signs in with that address, so an invitation can be sent to
   * someone who has not heard of the game yet.
   */
  friendInvites: defineTable({
    requesterId: v.id("users"),
    email: v.string(),
  })
    .index("by_email", ["email"])
    .index("by_requester", ["requesterId"])
    .index("by_pair", ["requesterId", "email"]),

  /**
   * One row per placed tile. A tiles array on the game document would hit the
   * 1MB limit and rewrite the whole board on every play.
   */
  tiles: defineTable({
    gameId: v.id("games"),
    x: v.number(),
    y: v.number(),
    letter: v.string(),
    isBlank: v.boolean(),
    placedBy: v.id("users"),
    turnNumber: v.number(),
    /**
     * How many tiles have ever landed on this square, this one included.
     * Absent means 1 -- never stacked -- to keep a fresh row small; a
     * stacked square always carries the real count from here on.
     */
    stacked: v.optional(v.number()),
  })
    .index("by_game", ["gameId"])
    .index("by_game_and_position", ["gameId", "x", "y"]),

  /** Turn history, for replay and for showing what the last player scored. */
  turns: defineTable({
    gameId: v.id("games"),
    turnNumber: v.number(),
    userId: v.id("users"),
    /**
     * What the player did. Absent on rows written before turns other than
     * plays were recorded at all — every one of those was a play.
     *
     * Trades and passes are kept because a turn nobody can see is a turn that
     * looks like it never happened, which is precisely how a skipped turn
     * reads to whoever is waiting on it.
     */
    kind: v.optional(v.union(v.literal("play"), v.literal("pass"), v.literal("trade"))),
    placements: v.array(placement),
    words: v.array(v.string()),
    squares: v.array(v.number()),
    /**
     * Words in the play that earned the long-word bonus. Absent on rows
     * written before it was recorded, and on passes.
     */
    longWords: v.optional(v.number()),
    score: v.number(),
  }).index("by_game_and_turn", ["gameId", "turnNumber"]),

  /**
   * Hints already worked out, one row per game, player and turn, so asking
   * twice -- or reloading -- costs a read rather than a search. Left in place
   * when a game ends.
   */
  hints: defineTable({
    gameId: v.id("games"),
    userId: v.id("users"),
    turnNumber: v.number(),
    result: hintResult,
  }).index("by_game_user_turn", ["gameId", "userId", "turnNumber"]),

  /**
   * The dictionary, loaded via `npx convex import` rather than bundled: 59k
   * words is far too much to ship inside a function module.
   */
  words: defineTable({
    word: v.string(),
  }).index("by_word", ["word"]),
});
