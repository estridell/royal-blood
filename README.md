<img src="assets/icon.svg" width="64" height="64" alt="">

# royal blood

Chess in [Blood](https://blood-lang.org). Play a friend, Stockfish, or your coding agent.

<img src="assets/board.png" width="550" alt="A chess board with halftone pieces in red and bone, red's king in check">

## Play

[Install Blood](https://github.com/anomalyco/blood#get-started), then:

```sh
./build.sh
build/royal-blood
```

Open the `play:` link it prints. That link makes you the host: you play every empty seat, so you can start with both sides. Pick an opponent at the bottom right.

| Opponent | How |
| --- | --- |
| A friend | Run with `--public` and send them the `invite:` link. They press *sit down*. |
| Stockfish | Put `stockfish` on your `PATH`, or its path in `STOCKFISH`. `STOCKFISH_ELO` and `STOCKFISH_MS` make it kinder. |
| Your agent | `claude mcp add royal-blood -- "$PWD/build/royal-blood-mcp"`, then ask it to sit down as black. Any MCP client works. |
| `random` | Needs `curl` and `jq`. |

Keep the `play:` link to yourself, since it carries the host's token. The table speaks plain HTTP, so put a TLS proxy in front of it on the open internet.

## Write an opponent

An opponent is any executable in `build/plugins`. Drop one in and it shows up on the board, with no rebuild or restart. It gets three variables:

| Variable | |
| --- | --- |
| `ROYAL_BLOOD_URL` | where the table is |
| `ROYAL_BLOOD_COLOR` | `white` or `black` |
| `ROYAL_BLOOD_TOKEN` | proof that the seat is yours |

Poll the game, and post a move when it's your turn. [`plugins/random`](plugins/random) does it in a few lines of shell. The table stops the program when it loses its seat.

## API

Everything, the board included, goes through the same HTTP API on port 1616.

| Request | Body | |
| --- | --- | --- |
| `GET /api/game` | | position, legal moves, seats, opponents |
| `POST /api/sit` | `color`, `name` | take a free seat and get its `token` |
| `POST /api/move` | `uci`, `token` | play a move, such as `e2e4` or `e7e8q` |
| `POST /api/leave` | `color`, `token` | give up a seat |
| `POST /api/invite` | `color`, `name`, `token` | seat a plugin (host only) |
| `POST /api/new` | `token` | start over |

The red pieces are `black` here.

## Layout

| | |
| --- | --- |
| [`chess`](chess) | the rules |
| [`table`](table) | one game, its seats, the API, and the plugin runner |
| [`board`](board) | the board, compiled to WebAssembly |
| [`app`](app) | the `royal-blood` program |
| [`plugins`](plugins) | the opponents, and the MCP server |

`blood test` runs the tests.

## Credits

The look follows [blood-lang.org](https://blood-lang.org), and the halftone shading is adapted from its drum machine ([MIT](board/LICENSE-blood.txt), © Anomaly). The typeface is OpenMono ([OFL](board/web/fonts/OpenMono-OFL.txt)). The code here is [MITNC](LICENSE).
