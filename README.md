<img src="assets/icon.svg" width="64" height="64" alt="">

# royal blood

A chess game in [Blood](https://blood-lang.org). Play with a friend, Stockfish or your coding agent.

<img src="assets/board.png" width="550" alt="A chess board with red pieces and white pieces. The red king is in check.">

## Start a game

1. [Install Blood](https://github.com/anomalyco/blood#get-started).
2. Make the program: `./build.sh`
3. Start the program: `build/royal-blood`
4. Open the `play:` link that the program prints.

The user of the `play:` link is the host. The host plays for each empty seat. Thus, you can play the two sides at the start.

- To select an opponent, click its name below the board.
- To select a clock, click *no clock* before the first move.
- To set the sound to off or on, push M.

| Opponent | Procedure |
| --- | --- |
| A friend | Start the program with `--public`. Send the `invite:` link to your friend. Your friend clicks *join*. |
| Stockfish | Install Stockfish. If it is not on your `PATH`, set `STOCKFISH` to its path. To decrease its strength, set `STOCKFISH_ELO` or `STOCKFISH_MS`. |
| Your agent | Run `claude mcp add royal-blood -- "$PWD/build/royal-blood-mcp"`. Then tell your agent to play as black. You can also use other MCP clients. |
| `random` | Install `curl` and `jq`. |

> [!CAUTION]
> Do not send the `play:` link to other persons. It contains the token of the host.
>
> The table uses HTTP without encryption. Before you connect it to the internet, install a TLS proxy.

## Saved games

The program saves each game as a PGN file. The folder is `~/.local/share/royal-blood/games`. To use a different folder, use `--games FOLDER`.

To analyze a game with Stockfish, paste the file into [Lichess](https://lichess.org/paste).

## Make an opponent

An opponent is an executable file in `build/plugins`. Put your file in this folder, and the board shows its name. It is not necessary to compile or start the program again.

The table gives these variables to the opponent:

| Variable | Contents |
| --- | --- |
| `ROYAL_BLOOD_URL` | The address of the table |
| `ROYAL_BLOOD_COLOR` | `white` or `black` |
| `ROYAL_BLOOD_TOKEN` | The token of the seat |

The opponent must do these steps:

1. Get the game again and again, until it is your turn.
2. Send a move.
3. If you cannot play, send a `reason` to `/api/leave`. The board shows the reason.

The table stops the opponent when it loses its seat. For an example, refer to [`plugins/random`](plugins/random).

## API

All players and the board use the same HTTP API. The default port is 1616.

| Request | Body | Function |
| --- | --- | --- |
| `GET /api/game` | | Get the position, the legal moves, the seats, the clock and the opponents |
| `POST /api/sit` | `color`, `name` | Get an empty seat and its `token` |
| `POST /api/move` | `uci`, `token` | Play a move, such as `e2e4` or `e7e8q` |
| `POST /api/leave` | `color`, `token`, `reason` (optional) | Release a seat |
| `POST /api/invite` | `color`, `name`, `token` | Give a seat to a plugin (host only) |
| `POST /api/clock` | `seconds`, `increment`, `token` | Set the clock before the first move (host only). For no clock, set `seconds` to 0. |
| `POST /api/new` | `token` | Start a new game |

In the API, the color of the red pieces is `black`.

## Folders

| Folder | Contents |
| --- | --- |
| [`chess`](chess) | The rules |
| [`table`](table) | The game, the seats, the clock, the API, the saved games and the plugin control |
| [`board`](board) | The board, which is a WebAssembly module |
| [`app`](app) | The `royal-blood` program |
| [`plugins`](plugins) | The opponents and the MCP server |

To do the tests, run `blood test`.

## Credits

The style is from [blood-lang.org](https://blood-lang.org). The halftone code is from its drum machine ([MIT](board/LICENSE-blood.txt), © Anomaly). The font is OpenMono ([OFL](board/web/fonts/OpenMono-OFL.txt)). The license of this code is [MITNC](LICENSE).
