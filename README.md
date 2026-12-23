# Kraftwerd

A turn-based word game where 2 to 4 players build words and squares on a shared board.

**Play it:** <https://kraftwerd.benapps.xyz>. Guests can play the computer without an account. Sign in with Google to play friends.

## How it plays

- Lay tiles from your rack to make words, across and down. Every run of letters on the board has to be a word, and every play has to connect to what is already there.
- Whoever lays the last tile of a filled 3×3 square takes its 33-point bonus, no matter who laid the rest.
- Squares marked ×2, ×3 and ×4 multiply every word through them, once, on the play that covers them. A word that covers two gets both, multiplied together.
- You can stack a tile on another to change its letter, up to two tiles a spot.
- When the bag is empty, everyone plays out their tiles.

The app has an interactive tutorial. The full rules, and why they are the way they are, are in [docs/design.md](docs/design.md).

## Tech stack

- **Frontend:** TypeScript, React, Vite, CSS Modules
- **Backend:** Convex for the database, server functions and live updates
- **Sign-in:** Better Auth with Google
- **Mobile:** the same React app in native iOS and Android projects, through Capacitor

| Folder | What is in it |
| --- | --- |
| `src/` | the React app |
| `convex/` | the backend: games, friends, computer players |
| `shared/` | game rules, scoring, dictionary and computer player, with tests |
| `ios/`, `android/` | the Capacitor projects |
| `docs/` | design, sign-in setup and deployment |

## Run it locally

You need Node 22.12 or newer and a free [Convex](https://convex.dev) account.

```sh
npm install
npm run dev
```

The first run sets up a Convex development backend. Its dictionary starts empty, and an empty dictionary rejects every play, so fill it once:

```sh
npm run build:dictionary
npm run seed:dictionary
```

Google sign-in needs its own credentials. See [docs/auth-setup.md](docs/auth-setup.md).

```sh
npm test             # the test suite
npm run typecheck    # types only
```

## License

[Apache 2.0](LICENSE.txt). Word list sources are credited in [shared/data/WORDLIST-ATTRIBUTION.md](shared/data/WORDLIST-ATTRIBUTION.md).
