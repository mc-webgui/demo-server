# WebGUI demo server

A Minecraft server that shows what [WebGUI](https://modrinth.com/mod/webgui) can do by putting it
to real use. A visitor steps off an airship onto Brightwater, a village on an island in the sky,
and sets off on a journey through three worlds: the village, a neon city in the rain and a station
in orbit. Every window they meet on the way is a web page, and every page talks to one web
backend over a WebSocket, so what one player does shows up for everyone at once.

It runs at **`play.webgui.space`**: join with the WebGUI mod 2.8.0 or newer and a licensed Java
Edition account. More on the [demo server](https://webgui.space/guide/demo-server.html) page of
the WebGUI docs.

The whole server is two containers: Paper with the WebGUI plugin, and a small Node backend that
serves the pages and keeps the journey's state.

## The journey

### Act I: Brightwater

| Step | What the player does | What it shows |
| --- | --- | --- |
| Gate | Reads "Welcome, *name*" under the arch, talks to Marlow the guide | A transparent screen in the world that greets each player by name; a GUI bound to a villager |
| Notice board | Signs the board in the square | A world screen shared by everyone, with live notes, players on the road and a feed; a GUI with a text field opened from a click on that screen |
| Market | Buys a spyglass from Tilda | Prices that rise with every sale for the whole server and cool down over time; the item is given by the plugin |
| Forge | Shows the spyglass to Brann | The page reads the hotbar from the game as it changes, and the server checks the real hand before the step counts |
| Observatory | Climbs the hill at the island's east end | A live map on a world screen with every online player moving on it |
| Rift | Steps off the island's edge into a tear in the sky | An animated transparent screen as big as a house; the HUD tears, glitches and boots up into the next world |

### Act II: the neon district

A city the plugin generates, at night, in the rain. Its sky, fog and music come from a data pack.

| Step | What the player does | What it shows |
| --- | --- | --- |
| Noodle bar | Talks to Juno, the fixer | People with a player's body (mannequins) in skins and clothes, each opening their own page |
| Exchange | Changes village coins into credits and buys a decryptor | A rate that moves every few seconds, the same for everyone, on a kiosk screen and in the exchange window |
| Lift gate | Cracks the gate with the decryptor | A puzzle the backend makes and checks; the plugin confirms the decryptor is really in the player's pocket; the gate's screen flashes "access denied" at anyone turned away |
| Lift | Rides the space elevator | A cinematic HUD: letterbox, countdown, live altitude and speed from the player's position, a white-out at the top |

### Act III: Halcyon station

| Step | What the player does | What it shows |
| --- | --- | --- |
| Hub | Talks to Iris, the station's mind | A hologram on a transparent screen, a conversation in its own interface |
| Observation deck | Sends a message home | A planet below that is a web page; the message lands on Brightwater's notice board for everyone |
| Cryo bay | Lies down in the open pod | Frost, a slowing heartbeat and closing eyes on the HUD, then waking at home |
| Square | Walks back to the board | Title, toast and fireworks from the plugin, a place on the hall of fame on the back of the board |

On top of that, all the way: a HUD that dresses itself for each world, with the current step,
the money of that world, an arrow to the next stop and a feed of what others do; toasts from the
plugin; and the server's main menu on F6, with the player's own record, the fastest journeys and
a way to start the journey over from the gate for anyone stuck on the way. The HUD and the guide
say where it is.

### After the journey: the arcade

Once the journey is done, every crossing stays open, and each world has a game for players to
play together (the district has two). Its big screen in the world shows the match to anyone
passing, with the best players between matches; a click on it opens the game in a window, where
the player takes a seat and plays. The backend runs the match, so the window and the screen show
the same thing.

| World | Game | How it plays |
| --- | --- | --- |
| Brightwater | Sheepdog Trials, at the trial ground by the forge | 2 to 4 players; your dog runs where you point, and the most sheep in your pen after 90 seconds wins |
| Neon district | Neon Hockey, at the arcade on the square's west side | 2 players; air hockey with the mouse, first to 7 goals |
| Neon district | Neon Drift, at the arcade on the square's east side | 2 to 4 players; a top-down street race, three laps, with drifts that charge a boost |
| Halcyon | Orbit Trails, in the rec room off the spine | 2 to 4 players; light trails steered with WASD or the arrows, first to 3 rounds |

Wins go on each game's board, and a match won makes the feed.

The games are built for players far from the server or on a shaky line. A window shows the
player's ping and moves their own mallet, car, dog or light cycle at once, without waiting for
the server; the server allows for each player's ping when it decides what happened. A window
that loses its line keeps the seat for 10 seconds and picks the same match up again when the line
comes back, or when its player clicks the screen again. Hockey and Sheepdog Trials wait for the
missing player meanwhile, and the others are told who dropped.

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
- **The plugin** (`plugin`) is the game side. It generates Brightwater's island and builds its
  village on the first start (houses, the farm, the pier with its airship, and the journey's
  places: the gate, board, stall, forge, observatory and trial ground), generates the neon
  district, builds the station in an empty world and times the crossings between them, so the
  repository ships no world files. The server's own world is not used.
- **The arcade** (`web/server/arcade.ts`, `web/server/games`) runs one room per game: seats,
  countdown, the match itself many times a second, and the result. A game is a small object with
  a step function; the pages for it draw what it sends and send back what the player does.
  Inputs are numbered and the pictures say which number each seat had reached, so a page can run
  its own player ahead and replay what the server has not seen yet; pages report their ping, and
  a game gets it with every input.
- **The data pack** (`minecraft/datapack`) gives the district and the station their own skies:
  colour, fog, stars, clouds and music.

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

`minecraft/plugins/WebGUIDemo/config.yml` holds the stations, the people, the builds, the
screens and the crossings between the worlds. Every spot names its world (`neon` or `orbit`;
none means the village). The island's level ground is at y 228, the district's streets are at
y 64 and the station's floor at y 199.

The island itself is a plan in `plugin/src/main/java/space/webgui/demo/Island.java`: its shape,
the hill, the roads, the pond, the fields and the plots the houses stand on, all levelled where
the journey needs it. The map at the observatory draws the same plan from
`web/pages/src/island.ts`, so the two change together.

A screen that is only there to be looked at, like the adverts in the district or the rift in
the sky, has `interactive: false`: the crosshair passes through it, so a click hits the world
behind it as if the screen were not there. This needs WebGUI 2.8.0 or later.

A screen can lean back from the way it faces by `tilt` degrees (90 lays it face up). The planet
under the observation deck does: it faces the deck that looks down on it, so the globe looks
round from there and not squashed.

Visitors stay near the journey. The village has no fence to keep them in: it is an island, and
whoever steps off its edge falls past the clouds and wakes up at the last stop they reached. The
leap into the rift is the one fall that goes somewhere. In the district, each street off the square ends at its first
crossing: an invisible wall runs across the street, with a striped barricade behind it and a
"road closed" tape screen in front (the `roadblock-*` builds and `tape-*` screens). The station
is closed rooms in empty space and needs neither.

The builds go up once per world. To move one, change its spot and remove its id from
`webgui-demo-built.txt` in that world's folder under `world/dimensions/minecraft/`
(`webgui_village`, `webgui_neon` or `webgui_orbit`). A world's folder can also simply be deleted:
the world is made again, builds and all, on the next start.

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
