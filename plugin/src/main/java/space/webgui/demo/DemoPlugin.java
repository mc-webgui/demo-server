package space.webgui.demo;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.net.URI;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import land.webgui.paper.WebGUI;
import land.webgui.protocol.Screens;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.title.Title;
import org.bukkit.Color;
import org.bukkit.FireworkEffect;
import org.bukkit.GameMode;
import org.bukkit.GameRules;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.entity.AbstractVillager;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Firework;
import org.bukkit.entity.Player;
import org.bukkit.entity.Villager;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.FoodLevelChangeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerLocaleChangeEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRespawnEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.FireworkMeta;
import org.bukkit.NamespacedKey;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * The demo server's game side. It puts the journey into the world (people, screens) and keeps
 * the web backend told what players do; the backend decides what that means and tells it back
 * what to do: give an item, open a page, show a toast.
 */
public final class DemoPlugin extends JavaPlugin implements Listener {

    /** How long after leaving a station a death still counts as happening there: a fall takes a while. */
    private static final long STATION_MEMORY_MILLIS = 15_000;

    private Route route;
    private Bridge bridge;
    private String publicUrl;
    private NamespacedKey npcKey;
    private final Map<UUID, java.util.Set<String>> inStation = new HashMap<>();
    private final Map<UUID, String> lastStation = new HashMap<>();
    private final Map<UUID, Long> lastStationAt = new HashMap<>();

    @Override
    public void onEnable() {
        saveDefaultConfig();
        npcKey = new NamespacedKey(this, "npc");
        publicUrl = trimSlash(setting("PUBLIC_WEB_URL", "web.public", "http://localhost:8080"));
        String internal = setting("WEB_INTERNAL_URL", "web.internal", "ws://localhost:8080/game");
        String secret = setting("BRIDGE_SECRET", "web.secret", "");
        if (secret.isEmpty()) {
            getLogger().severe("BRIDGE_SECRET is not set; the demo cannot talk to the web backend");
        }

        route = Route.load(getConfig().getConfigurationSection("route"));
        setUpWorld();
        getServer().getPluginManager().registerEvents(this, this);

        bridge = new Bridge(this, URI.create(internal), secret, this::onBackend, this::onConnected);
        bridge.connect();

        getServer().getGlobalRegionScheduler().runAtFixedRate(this, task -> tick(), 20, 10);
    }

    @Override
    public void onDisable() {
        if (bridge != null) {
            bridge.close();
        }
        removeNpcs();
    }

    private String setting(String env, String path, String fallback) {
        String value = System.getenv(env);
        return value != null && !value.isBlank() ? value : getConfig().getString(path, fallback);
    }

    private static String trimSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    String page(String name) {
        return publicUrl + "/" + name;
    }

    // --- The world ------------------------------------------------------------------------------

    private void setUpWorld() {
        var world = route.world();
        world.setSpawnLocation(route.spawn());
        world.setGameRule(GameRules.SPAWN_MOBS, false);
        world.setGameRule(GameRules.SPAWN_PHANTOMS, false);
        world.setGameRule(GameRules.KEEP_INVENTORY, true);
        world.setGameRule(GameRules.SHOW_ADVANCEMENT_MESSAGES, false);
        world.setGameRule(GameRules.MOB_GRIEFING, false);
        world.setGameRule(GameRules.FIRE_SPREAD_RADIUS_AROUND_PLAYER, 0);
        world.setGameRule(GameRules.IMMEDIATE_RESPAWN, false);
        world.setGameRule(GameRules.RESPAWN_RADIUS, 0);
        // The village is shown, not survived in: always the same bright, dry day.
        world.setGameRule(GameRules.ADVANCE_TIME, false);
        world.setGameRule(GameRules.ADVANCE_WEATHER, false);
        world.setTime(getConfig().getLong("route.time", 5000));
        world.setStorm(false);
        world.setThundering(false);

        // Each build goes up once per world; a file in the world folder lists the ones that did.
        java.nio.file.Path built = world.getWorldFolder().toPath().resolve("webgui-demo-built.txt");
        try {
            java.util.Set<String> done = java.nio.file.Files.exists(built)
                    ? new java.util.HashSet<>(java.nio.file.Files.readAllLines(built))
                    : new java.util.HashSet<>();
            java.util.List<String> fresh = new Builder(world).buildAll(
                    getConfig().getConfigurationSection("route.builds"), done);
            if (!fresh.isEmpty()) {
                done.addAll(fresh);
                java.nio.file.Files.write(built, done);
                getLogger().info("Built " + String.join(", ", fresh) + " into the world");
            }
        } catch (java.io.IOException e) {
            getLogger().warning("Cannot keep track of the builds: " + e.getMessage());
        }

        removeNpcs();
        for (Route.Npc npc : route.npcs()) {
            Location at = npc.at();
            at.getChunk().setForceLoaded(true);
            Villager villager = world.spawn(at, Villager.class, v -> {
                v.setAI(false);
                v.setInvulnerable(true);
                v.setSilent(true);
                v.setPersistent(false);
                v.setCollidable(false);
                v.customName(Component.text(npc.name()));
                v.setCustomNameVisible(true);
                v.getPersistentDataContainer().set(npcKey, PersistentDataType.STRING, npc.id());
                var profession = org.bukkit.Registry.VILLAGER_PROFESSION.get(
                        NamespacedKey.minecraft(npc.profession()));
                if (profession != null) {
                    v.setProfession(profession);
                    v.setVillagerLevel(5);
                }
            });
            WebGUI.bindEntity(villager, page(npc.page()), true);
        }

        for (Screens.Screen old : WebGUI.screens()) {
            WebGUI.removeScreen(old.id());
        }
        for (Route.ScreenSpot spot : route.screens()) {
            float[] facing = Screens.facing(spot.facing());
            Location c = spot.centre();
            WebGUI.putScreen(new Screens.Screen(spot.id(), c.getWorld().getKey().toString(), c.getX(), c.getY(), c.getZ(),
                    facing[0], facing[1], spot.width(), spot.height(), page(spot.page()), spot.resolution(),
                    spot.transparent()));
        }
    }

    private void removeNpcs() {
        if (route == null) {
            return;
        }
        for (Entity entity : route.world().getEntities()) {
            if (entity.getPersistentDataContainer().has(npcKey)) {
                entity.remove();
            }
        }
    }

    // --- Players ----------------------------------------------------------------------------------

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        Player player = event.getPlayer();
        if (!player.isOp()) {
            player.setGameMode(GameMode.ADVENTURE);
        }
        if (!player.hasPlayedBefore()) {
            player.teleport(route.spawn());
        }
        player.setFoodLevel(20);
        bridge.send(join(player));
    }

    /** A player's arrival, with their game's language: the backend hands it to every page. */
    private JsonObject join(Player player) {
        JsonObject join = message("join", player);
        join.addProperty("name", player.getName());
        join.addProperty("locale", player.locale().toString().toLowerCase(java.util.Locale.ROOT));
        return join;
    }

    @EventHandler
    public void onLocale(PlayerLocaleChangeEvent event) {
        JsonObject locale = message("locale", event.getPlayer());
        locale.addProperty("locale", event.locale().toString().toLowerCase(java.util.Locale.ROOT));
        bridge.send(locale);
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        UUID id = event.getPlayer().getUniqueId();
        inStation.remove(id);
        lastStation.remove(id);
        lastStationAt.remove(id);
        bridge.send(message("quit", event.getPlayer()));
    }

    /** Tells the backend everyone who is already here, after it (re)connects. */
    private void onConnected() {
        JsonObject stations = new JsonObject();
        stations.addProperty("type", "stations");
        stations.add("stations", route.stationsJson());
        bridge.send(stations);
        for (Player player : getServer().getOnlinePlayers()) {
            bridge.send(join(player));
        }
    }

    private int ticks;

    private void tick() {
        ticks++;
        JsonArray positions = new JsonArray();
        long now = System.currentTimeMillis();
        for (Player player : getServer().getOnlinePlayers()) {
            Location at = player.getLocation();
            UUID id = player.getUniqueId();
            // Stations can overlap (the square is where the journey ends, too): each one counts.
            java.util.Set<String> here = new java.util.HashSet<>();
            for (Route.Station station : route.stations()) {
                if (station.contains(at)) {
                    here.add(station.id());
                }
            }
            java.util.Set<String> before = inStation.getOrDefault(id, java.util.Set.of());
            for (String station : here) {
                if (!before.contains(station)) {
                    JsonObject reach = message("reach", player);
                    reach.addProperty("station", station);
                    bridge.send(reach);
                }
                lastStation.put(id, station);
                lastStationAt.put(id, now);
            }
            inStation.put(id, here);
            if (ticks % 2 == 0) {
                JsonObject p = new JsonObject();
                p.addProperty("uuid", id.toString());
                p.addProperty("x", round(at.getX()));
                p.addProperty("y", round(at.getY()));
                p.addProperty("z", round(at.getZ()));
                p.addProperty("yaw", round(at.getYaw()));
                p.addProperty("world", at.getWorld().getKey().toString());
                positions.add(p);
            }
        }
        if (ticks % 2 == 0 && !positions.isEmpty()) {
            JsonObject message = new JsonObject();
            message.addProperty("type", "positions");
            message.add("players", positions);
            bridge.send(message);
        }
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        Player player = event.getPlayer();
        UUID id = player.getUniqueId();
        JsonObject death = message("death", player);
        Long at = lastStationAt.get(id);
        if (at != null && System.currentTimeMillis() - at < STATION_MEMORY_MILLIS) {
            death.addProperty("station", lastStation.get(id));
        }
        bridge.send(death);
    }

    @EventHandler
    public void onRespawn(PlayerRespawnEvent event) {
        // Back at the gate: after the leap the last step is the walk down the road to the
        // square, past the hall of fame.
        event.setRespawnLocation(route.spawn());
    }

    /**
     * The village's own villagers wander about, into the stall and the forge too: a click that
     * lands on one of them would open the game's trading screen instead of the journey's.
     */
    @EventHandler
    public void onInteract(PlayerInteractEntityEvent event) {
        if (event.getRightClicked() instanceof AbstractVillager villager
                && !villager.getPersistentDataContainer().has(npcKey)) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onHunger(FoodLevelChangeEvent event) {
        event.setCancelled(true);
    }

    @EventHandler
    public void onDamage(EntityDamageEvent event) {
        // Only the fall off the cliff (and the void) may hurt: the journey needs one death, not more.
        if (event.getEntity() instanceof Player) {
            var cause = event.getCause();
            if (cause != EntityDamageEvent.DamageCause.FALL && cause != EntityDamageEvent.DamageCause.VOID) {
                event.setCancelled(true);
            }
        }
    }

    @EventHandler
    public void onBreak(BlockBreakEvent event) {
        if (!event.getPlayer().isOp()) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlace(BlockPlaceEvent event) {
        if (!event.getPlayer().isOp()) {
            event.setCancelled(true);
        }
    }

    // --- What the backend asks for ----------------------------------------------------------------

    private void onBackend(JsonObject message) {
        String type = message.has("type") ? message.get("type").getAsString() : "";
        Player player = message.has("uuid")
                ? getServer().getPlayer(UUID.fromString(message.get("uuid").getAsString()))
                : null;
        if (player == null) {
            return;
        }
        switch (type) {
            case "give" -> {
                Material material = Material.matchMaterial(message.get("item").getAsString());
                if (material != null) {
                    player.getInventory().addItem(new ItemStack(material, message.get("count").getAsInt()));
                }
            }
            case "gui" -> WebGUI.openGui(player, page(message.get("page").getAsString()));
            case "check-hand" -> {
                Material wanted = Material.matchMaterial(message.get("item").getAsString());
                JsonObject hand = message("hand", player);
                hand.addProperty("ok", player.getInventory().getItemInMainHand().getType() == wanted);
                bridge.send(hand);
            }
            // The coins show on the HUD; the toast only says where to go.
            case "step" -> WebGUI.showToast(player, Messages.get(player, "next"),
                    Messages.get(player, "goal." + message.get("next").getAsString()), "minecraft:compass");
            case "finish" -> finish(player, message.get("millis").getAsLong(), message.get("place").getAsInt());
            case "restart" -> player.teleport(route.spawn());
            default -> {
            }
        }
    }

    private void finish(Player player, long millis, int place) {
        long seconds = millis / 1000;
        String time = seconds / 60 + ":" + String.format("%02d", seconds % 60);
        player.showTitle(Title.title(Component.text(Messages.get(player, "complete.title"), NamedTextColor.GOLD),
                Component.text(time + (place > 0 ? "  ·  " + Messages.get(player, "place", place) : ""))));
        WebGUI.showToast(player, Messages.get(player, "complete"), Messages.get(player, "time", time),
                "minecraft:spyglass");
        WebGUI.sendMainMenuUrl(player, page("menu.html"));
        for (int i = 0; i < 3; i++) {
            int delay = 1 + i * 10;
            player.getScheduler().runDelayed(this, task -> rocket(player.getLocation()), null, delay);
        }
    }

    private void rocket(Location at) {
        at.getWorld().spawn(at.clone().add(0, 1, 0), Firework.class, firework -> {
            FireworkMeta meta = firework.getFireworkMeta();
            meta.addEffect(FireworkEffect.builder().with(FireworkEffect.Type.BALL_LARGE)
                    .withColor(Color.ORANGE, Color.YELLOW).withFade(Color.WHITE).trail(true).build());
            meta.setPower(1);
            firework.setFireworkMeta(meta);
        });
    }

    private static JsonObject message(String type, Player player) {
        JsonObject o = new JsonObject();
        o.addProperty("type", type);
        o.addProperty("uuid", player.getUniqueId().toString());
        return o;
    }
}
