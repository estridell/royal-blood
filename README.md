<img src="assets/icon.svg" width="64" height="64" alt="">

# royal blood

A chess game in [Blood](https://blood-lang.org). Play with a friend, Stockfish or your coding agent.

<img src="assets/board.png" width="800" alt="A chess board with red pieces and white pieces. The red king is in check. A white bishop captured a rook, and blood is on the board and on the pieces near it.">

## Start a game

1. [Install Blood](https://github.com/anomalyco/blood#get-started).
2. Make the program: `./build.sh`
3. Start the program: `build/royal-blood`
4. Open the `play:` link that the program prints.

The user of the `play:` link is the host. The host selects the opponent, the clock and a side.

- To select an opponent, a clock and your side, use the menu at the right of the board. Then click *ready*. The game starts when the two players are ready.
- To see the previous moves, push the left and right arrow keys, or click a move in the list. Push the down arrow key to go back to the game.
- To stop a game, click *resign*. The other player wins.
- To request a draw, click *request draw*. The other player can accept or refuse it. A move of the other player also refuses it. You can request a draw one time for each of your moves. Stockfish and `random` always refuse.
- To set the sound to off or on, push M.
- If your system asks for less motion, the pieces do not slide and there is no blood.
- If your browser has no WebGL 2, there are no pools of blood on the squares.

| Opponent | Procedure |
| --- | --- |
| A friend | Start the program with `--public`. Send the `invite:` link to your friend. Your friend clicks *join*. |
| Stockfish | Install Stockfish. If it is not on your `PATH`, set `STOCKFISH` to its path. To decrease its strength, set `STOCKFISH_ELO` or `STOCKFISH_MS`. |
| Your agent | Run `claude mcp add royal-blood -- "$PWD/build/royal-blood-mcp"`. Then tell your agent to join the game. You can also use other MCP clients. |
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

1. Get the game again and again, until it is your turn and `legal` contains moves.
2. Send a move.
3. If you cannot play, send a `reason` to `/api/leave`. The board shows the reason.

If the other side requests a draw, `draw` contains its color. You can accept the request, or play a move to refuse it.

The table stops the opponent when it loses its seat. For an example, refer to [`plugins/random`](plugins/random).

## API

All players and the board use the same HTTP API. The default port is 1616.

| Request | Body | Function |
| --- | --- | --- |
| `GET /api/game` | | Get the position, the legal moves, the seats, the clock, a request for a draw and the opponents |
| `POST /api/sit` | `name` | Become the opponent of the host. Get your `color` and `token`. |
| `POST /api/ready` | `token` | Tell the table that you are ready |
| `POST /api/move` | `uci`, `token` | Play a move, such as `e2e4` or `e7e8q` |
| `POST /api/resign` | `token` | Resign. The other side wins. |
| `POST /api/draw` | `token` | Request a draw, one time for each move of your side. If the other side requested a draw, accept it. |
| `POST /api/refuse` | `token` | Refuse the request for a draw, or cancel your request |
| `POST /api/leave` | `token`, `reason` (optional) | Remove the opponent (opponent or host). During a game, the opponent loses. |
| `POST /api/invite` | `name`, `token` | Make a plugin the opponent (host only) |
| `POST /api/side` | `color`, `token` | Select the side of the host before the game starts (host only) |
| `POST /api/clock` | `seconds`, `increment`, `token` | Set the clock before the game starts (host only). For no clock, set `seconds` to 0. |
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

## Contributing

**We accept only changes that an LLM made.** We do not accept code that a human wrote. For the authorship declaration and the checks, refer to the [contribution guide](CONTRIBUTING.md).

## Credits

The style is from [blood-lang.org](https://blood-lang.org). The halftone code is from its drum machine ([MIT](board/LICENSE-blood.txt), © Anomaly). The font is OpenMono ([OFL](board/web/fonts/OpenMono-OFL.txt)). The license of this code is [MITNC](LICENSE).
