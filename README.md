# WebGUI demo server

A Minecraft server that shows what [WebGUI](https://modrinth.com/mod/webgui) can do by putting it
to real use. A visitor arrives at the gate of Brightwater, a plains village, and walks a short
journey through it. Every window they meet on the way is a web page, and every page talks to one
web backend over a WebSocket, so what one player does shows up for everyone at once.

The whole server is two containers: Paper with the WebGUI plugin, and a small Node backend that
serves the pages and keeps the journey's state.

## The journey

| Step | What the player does | What it shows |
| --- | --- | --- |
| Gate | Reads "Welcome, *name*" under the arch, talks to Marlow the guide | A transparent screen in the world that greets each player by name; a GUI bound to a villager |
| Notice board | Signs the board in the square | A world screen shared by everyone, with live notes, players on the road and a feed; a GUI with a text field opened from a click on that screen |
| Market | Buys a spyglass from Tilda | Prices that rise with every sale for the whole server and cool down over time; the item is given by the plugin |
| Forge | Shows the spyglass to Brann | The page reads the hotbar from the game as it changes, and the server checks the real hand before the step counts |
| Observatory | Climbs to the peak | A live map on a world screen with every online player moving on it |
| Cliff | Takes the leap | A screen that says "jump" only to the player on that step; a custom death screen that knows the fall was the step |
| Square | Walks back from the gate | Title, toast and fireworks from the plugin, a place on the hall of fame on the back of the board |

On top of that, all the way: a HUD with the current step, coins, an arrow to the next stop and
a feed of what others do; toasts from the plugin; and a journal on F6 with the player's own
record and the fastest journeys.

The pages are in English, or in Russian for players whose game is set to Russian. The game's own
language setting decides, not the operating system's.

## How it fits together

```
 player's game (WebGUI mod)
   │  loads pages from PUBLIC_WEB_URL, each with a signed token in the address
   ▼
 web ───────────── WebSocket /live ────────────── every page the player has open
  │  serves the pages, verifies the tokens,
  │  keeps players, notes, prices and the feed in data/state.json
  │
  └── WebSocket /game (Bearer BRIDGE_SECRET) ──── minecraft: Paper + WebGUI + the demo plugin
                                                    builds the village's additions, places the
                                                    people and screens, reports positions and
                                                    arrivals, gives items, opens GUIs
```

- **Pages** (`web/pages`) are plain TypeScript with [@webgui/client](https://www.npmjs.com/package/@webgui/client),
  built with Vite. They prove who is looking with the token WebGUI puts in their URL.
- **The backend** (`web/server`) checks each token with the shared secret (HMAC-SHA256), so a
  page can't claim to be someone else. It never trusts a page with anything the game must
  confirm: the spyglass counts only once the plugin has looked at the player's hand.
- **The plugin** (`plugin`) is the game side. It builds the gate, board, stall, forge and
  observatory on the first start of a world (the world itself comes from seed `7777`), so the
  repository ships no world files.

## Run it

You need Docker with Compose.

```sh
cp .env.example .env
# fill in TOKEN_SECRET and BRIDGE_SECRET, for example with: openssl rand -base64 32
docker compose up -d --build
```

The first start downloads Paper and the plugins and generates the world. That takes a few minutes.
Then join `localhost` from a game with the WebGUI mod installed (Fabric or NeoForge, 1.20.1 or
later; older and newer clients get in through ViaVersion and ViaBackwards).

For testing with offline accounts, set `ONLINE_MODE=FALSE` in `.env`.

## Put it online

| Variable | What it is |
| --- | --- |
| `TOKEN_SECRET` | The secret the WebGUI plugin signs page tokens with and the backend checks them with |
| `BRIDGE_SECRET` | The secret the plugin uses to talk to the backend |
| `PUBLIC_WEB_URL` | Where players' games load the pages from, as the internet sees the `web` service |
| `ONLINE_MODE` | `TRUE` for a public server |
| `WEB_PORT`, `MC_PORT` | Host ports, `8080` and `25565` by default |
| `MEMORY`, `MAX_PLAYERS` | For the Minecraft server, `3G` and `50` by default |

- Players' games fetch the pages themselves, so `PUBLIC_WEB_URL` must be reachable from the
  internet, not only from the server. Behind a reverse proxy with HTTPS, set it to the `https://`
  address and pass WebSocket upgrades through for `/live`.
- `/game` is only for the Minecraft container. It is checked with `BRIDGE_SECRET`, but there is no
  reason to expose it: route only `/`, the page files and `/live` publicly if your proxy allows it.
- State lives in two volumes: `web-data` (the journey: players, notes, hall of fame) and
  `minecraft-data` (the world). `docker compose down -v` deletes both and starts the village
  afresh.

## Change the route

`minecraft/plugins/WebGUIDemo/config.yml` holds the stations, the people, the builds and the
screens, with coordinates in the seed's village. Heights are where feet stand on the untouched
terrain. The builds go up once per world, and from then on the ground under them is a roof. To
move one, change its spot and remove its id from `world/dimensions/minecraft/overworld/webgui-demo-built.txt`
(or start a fresh world).

## Develop

```sh
# pages and backend
cd web
npm ci
npm run typecheck
npm run build        # pages into dist/
npm start            # the backend on :8080, needs TOKEN_SECRET and BRIDGE_SECRET

# the plugin
cd plugin
./gradlew build      # build/libs/webgui-demo-*.jar
```

`docker compose up -d --build` rebuilds both images.

## License

MIT, see [LICENSE](LICENSE).
