package space.webgui.demo;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import io.papermc.paper.datacomponent.item.ResolvableProfile;
import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import org.bukkit.Registry;
import java.net.URI;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import land.webgui.paper.WebGUI;
import land.webgui.protocol.Screens;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.title.Title;
import org.bukkit.Color;
import org.bukkit.FireworkEffect;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.command.Command;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.AbstractVillager;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Firework;
import org.bukkit.entity.Mannequin;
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
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ArmorMeta;
import org.bukkit.inventory.meta.FireworkMeta;
import org.bukkit.inventory.meta.LeatherArmorMeta;
import org.bukkit.inventory.meta.trim.ArmorTrim;
import org.bukkit.inventory.meta.trim.TrimMaterial;
import org.bukkit.inventory.meta.trim.TrimPattern;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.profile.PlayerTextures;
import org.bukkit.util.Vector;

/**
 * The demo server's game side. It puts the journey into the three worlds (people, screens,
 * buildings), runs the crossings between them, and keeps the web backend told what players do;
 * the backend decides what that means and tells it back what to do: give an item, open a page,
 * show a toast.
 */
public final class DemoPlugin extends JavaPlugin implements Listener {

    /** The steps on which a player is somewhere other than the village. */
    private static final Set<String> NEON_STEPS = Set.of("fixer", "exchange", "hack", "elevator");
    private static final Set<String> ORBIT_STEPS = Set.of("iris", "transmit", "cryo");
    /** The village's stops in order: a player who falls starts again from the last one they reached. */
    private static final List<String> VILLAGE_STEPS = List.of("guide", "board", "market", "workshop", "observatory", "rift");
    /** Below this, a player who has fallen off the island is gone. */
    private static final double VOID = 150;

    private Route route;
    private Worlds worlds;
    private Bridge bridge;
    private Transitions transitions;
    private String publicUrl;
    private NamespacedKey npcKey;
    private NamespacedKey itemKey;
    private final Map<UUID, Set<String>> inStation = new HashMap<>();
    /** The step each online player is on, as the backend last said: "done" once they finished. */
    private final Map<UUID, String> steps = new HashMap<>();
    private final Map<UUID, Long> turnedAway = new HashMap<>();

    @Override
    public void onEnable() {
        saveDefaultConfig();
        npcKey = new NamespacedKey(this, "npc");
        itemKey = new NamespacedKey(this, "item");
        publicUrl = trimSlash(setting("PUBLIC_WEB_URL", "web.public", "http://localhost:8080"));
        String internal = setting("WEB_INTERNAL_URL", "web.internal", "ws://localhost:8080/game");
        String secret = setting("BRIDGE_SECRET", "web.secret", "");
        if (secret.isEmpty()) {
            getLogger().severe("BRIDGE_SECRET is not set; the demo cannot talk to the web backend");
        }

        worlds = Worlds.create(getLogger());
        Worlds.rules(worlds.village, getConfig().getLong("village.time", 5000), false);
        Worlds.rules(worlds.neon, getConfig().getLong("neon.time", 13300), true);
        Worlds.rules(worlds.orbit, getConfig().getLong("orbit.time", 6000), false);
        // No world border anywhere: the island's edge is the only limit. An older version of the demo
        // kept one round its valley in the server's own world, which the other worlds go by.
        for (World world : getServer().getWorlds()) {
            world.getWorldBorder().reset();
        }
        route = Route.load(getConfig().getConfigurationSection("route"), worlds);
        transitions = new Transitions(this, route, (player, via) -> {
            JsonObject done = message("travelled", player);
            done.addProperty("via", via);
            bridge.send(done);
        });
        setUpWorlds();
        getServer().getPluginManager().registerEvents(this, this);
        getServer().getPluginManager().registerEvents(new HandsOff(), this);

        bridge = new Bridge(this, URI.create(internal), secret, this::onBackend, this::onConnected);
        bridge.connect();

        getServer().getGlobalRegionScheduler().runAtFixedRate(this, task -> tick(), 20, 10);
        getServer().getGlobalRegionScheduler().runAtFixedRate(this, task -> zones(), 20, 2);
    }

    @Override
    public void onDisable() {
        if (bridge != null) {
            bridge.close();
        }
        if (transitions != null) {
            transitions.stopAll();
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

    // --- The worlds -------------------------------------------------------------------------------

    private void setUpWorlds() {
        worlds.village.setSpawnLocation(route.spawn());
        worlds.neon.setSpawnLocation(route.point("neon-arrival"));
        worlds.orbit.setSpawnLocation(route.point("orbit-arrival"));

        // Each build goes up once per world; a file in the world's folder lists the ones that did.
        for (World world : List.of(worlds.village, worlds.neon, worlds.orbit)) {
            build(world);
        }

        removeNpcs();
        for (Route.Npc npc : route.npcs()) {
            Location at = npc.at();
            at.getChunk().setForceLoaded(true);
            Entity entity = "mannequin".equals(npc.type()) ? mannequin(npc) : villager(npc);
            entity.getPersistentDataContainer().set(npcKey, PersistentDataType.STRING, npc.id());
            if (npc.page() != null) {
                WebGUI.bindEntity(entity, page(npc.page()), true);
            }
        }

        for (Screens.Screen old : WebGUI.screens()) {
            WebGUI.removeScreen(old.id());
        }
        for (Route.ScreenSpot spot : route.screens()) {
            float[] facing = Screens.facing(spot.facing());
            Location c = spot.centre();
            WebGUI.putScreen(new Screens.Screen(spot.id(), c.getWorld().getKey().toString(), c.getX(), c.getY(), c.getZ(),
                    facing[0], facing[1] - (float) spot.tilt(), spot.width(), spot.height(), page(spot.page()), spot.resolution(),
                    spot.transparent(), spot.interactive()));
        }
    }

    private void build(World world) {
        String name = worlds.nameOf(world);
        java.nio.file.Path built = world.getWorldFolder().toPath().resolve("webgui-demo-built.txt");
        try {
            Set<String> done = java.nio.file.Files.exists(built)
                    ? new HashSet<>(java.nio.file.Files.readAllLines(built))
                    : new HashSet<>();
            List<String> fresh = new Builder(worlds, world, name, getLogger()).buildAll(
                    getConfig().getConfigurationSection("route.builds"), done);
            if (!fresh.isEmpty()) {
                done.addAll(fresh);
                java.nio.file.Files.write(built, done);
                getLogger().info("Built " + String.join(", ", fresh) + " into the " + name);
            }
        } catch (java.io.IOException e) {
            getLogger().warning("Cannot keep track of the builds in the " + name + ": " + e.getMessage());
        }
    }

    private Villager villager(Route.Npc npc) {
        return npc.at().getWorld().spawn(npc.at(), Villager.class, v -> {
            v.setAI(false);
            v.setInvulnerable(true);
            v.setSilent(true);
            v.setPersistent(false);
            v.setCollidable(false);
            v.customName(Component.text(npc.name()));
            v.setCustomNameVisible(true);
            var profession = Registry.VILLAGER_PROFESSION.get(NamespacedKey.minecraft(npc.profession()));
            if (profession != null) {
                v.setProfession(profession);
                v.setVillagerLevel(5);
            }
        });
    }

    /** A body like a player's, in one of the game's own skins and the clothes the config gives it. */
    private Mannequin mannequin(Route.Npc npc) {
        return npc.at().getWorld().spawn(npc.at(), Mannequin.class, m -> {
            m.setImmovable(true);
            m.setInvulnerable(true);
            m.setSilent(true);
            m.setPersistent(false);
            m.setCollidable(false);
            m.customName(Component.text(npc.name()));
            m.setCustomNameVisible(true);
            m.setDescription(npc.role().isEmpty() ? null : Component.text(npc.role(), NamedTextColor.GRAY));
            boolean slim = List.of("alex", "ari", "efe", "makena", "noor", "sunny", "zuri").contains(npc.skin());
            String path = "entity/player/" + (slim ? "slim/" : "wide/") + npc.skin();
            m.setProfile(ResolvableProfile.resolvableProfile()
                    .skinPatch(s -> s.body(Key.key("minecraft", path))
                            .model(slim ? PlayerTextures.SkinModel.SLIM : PlayerTextures.SkinModel.CLASSIC))
                    .build());
            Map<String, String> outfit = npc.outfit();
            for (String part : List.of("head", "chest", "legs", "feet")) {
                String colour = outfit.get(part);
                if (colour != null) {
                    m.getEquipment().setItem(slot(part), leather(part, colour, outfit.get("trim"), outfit.get("pattern")));
                }
            }
            m.setRotation(npc.at().getYaw(), 0);
        });
    }

    private static EquipmentSlot slot(String part) {
        return switch (part) {
            case "head" -> EquipmentSlot.HEAD;
            case "legs" -> EquipmentSlot.LEGS;
            case "feet" -> EquipmentSlot.FEET;
            default -> EquipmentSlot.CHEST;
        };
    }

    private static ItemStack leather(String part, String colour, String trim, String pattern) {
        Material material = switch (part) {
            case "head" -> Material.LEATHER_HELMET;
            case "legs" -> Material.LEATHER_LEGGINGS;
            case "feet" -> Material.LEATHER_BOOTS;
            default -> Material.LEATHER_CHESTPLATE;
        };
        ItemStack item = new ItemStack(material);
        item.editMeta(meta -> {
            if (meta instanceof LeatherArmorMeta leather) {
                leather.setColor(Color.fromRGB(Integer.parseInt(colour.replace("#", ""), 16)));
            }
            if (trim != null && pattern != null && meta instanceof ArmorMeta armor) {
                TrimMaterial m = RegistryAccess.registryAccess().getRegistry(RegistryKey.TRIM_MATERIAL).get(NamespacedKey.minecraft(trim));
                TrimPattern p = RegistryAccess.registryAccess().getRegistry(RegistryKey.TRIM_PATTERN).get(NamespacedKey.minecraft(pattern));
                if (m != null && p != null) {
                    armor.setTrim(new ArmorTrim(m, p));
                }
            }
        });
        return item;
    }

    private void removeNpcs() {
        if (worlds == null) {
            return;
        }
        for (World world : List.of(worlds.village, worlds.neon, worlds.orbit)) {
            for (Entity entity : world.getEntities()) {
                if (entity.getPersistentDataContainer().has(npcKey)) {
                    entity.remove();
                }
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
        // Newcomers, and anyone last seen in a world the journey no longer uses, start at the pier.
        if (!player.hasPlayedBefore() || !List.of(worlds.village, worlds.neon, worlds.orbit).contains(player.getWorld())) {
            player.teleport(route.spawn());
        }
        player.setFoodLevel(20);
        bridge.send(join(player));
    }

    /** A player's arrival, with their game's language: the backend hands it to every page. */
    private JsonObject join(Player player) {
        JsonObject join = message("join", player);
        join.addProperty("name", player.getName());
        join.addProperty("locale", player.locale().toString().toLowerCase(Locale.ROOT));
        return join;
    }

    @EventHandler
    public void onLocale(PlayerLocaleChangeEvent event) {
        JsonObject locale = message("locale", event.getPlayer());
        locale.addProperty("locale", event.locale().toString().toLowerCase(Locale.ROOT));
        bridge.send(locale);
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        UUID id = event.getPlayer().getUniqueId();
        inStation.remove(id);
        steps.remove(id);
        turnedAway.remove(id);
        transitions.forget(event.getPlayer());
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

    /** The world a step happens in. */
    private World worldOf(String step) {
        if (NEON_STEPS.contains(step)) {
            return worlds.neon;
        }
        if (ORBIT_STEPS.contains(step)) {
            return worlds.orbit;
        }
        return worlds.village;
    }

    /**
     * Where a player on a step starts out in its world, after a death or coming back later. In the
     * village that is the last stop they reached, so a fall off the island costs them little.
     */
    private Location checkpoint(String step) {
        World world = worldOf(step);
        if (world == worlds.neon) {
            return route.point("neon-arrival");
        }
        if (world == worlds.orbit) {
            return route.point("orbit-arrival");
        }
        if (step.equals("finale")) {
            return route.point("home");
        }
        int at = VILLAGE_STEPS.indexOf(step);
        Route.Station last = at > 0 ? route.station(VILLAGE_STEPS.get(at - 1)) : null;
        return last != null ? last.at().clone() : route.spawn();
    }

    private int ticks;

    private void tick() {
        ticks++;
        JsonArray positions = new JsonArray();
        for (Player player : getServer().getOnlinePlayers()) {
            Location at = player.getLocation();
            UUID id = player.getUniqueId();
            // Stations can overlap (the square is where the journey ends, too): each one counts.
            Set<String> here = new HashSet<>();
            for (Route.Station station : route.stations()) {
                if (station.contains(at)) {
                    here.add(station.id());
                }
            }
            Set<String> before = inStation.getOrDefault(id, Set.of());
            for (String station : here) {
                if (!before.contains(station)) {
                    JsonObject reach = message("reach", player);
                    reach.addProperty("station", station);
                    bridge.send(reach);
                }
            }
            inStation.put(id, here);
            transitions.gravity(player, at.getWorld() == worlds.orbit);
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

    /** The boxes that start a crossing, checked often: a falling player goes through one quickly. */
    private void zones() {
        for (Player player : getServer().getOnlinePlayers()) {
            if (transitions.busy(player)) {
                continue;
            }
            Location at = player.getLocation();
            String step = steps.getOrDefault(player.getUniqueId(), "");
            // Off the island's edge and under it: the fall ends here, on the death screen.
            if (at.getWorld() == worlds.village && at.getY() < VOID && !player.isDead()) {
                player.damage(1000, DamageSource.builder(DamageType.OUT_OF_WORLD).build());
                continue;
            }
            // Once the journey is done every crossing stays open, so a player can go back to any
            // world, to its game or just to look round.
            boolean free = step.equals("done");
            if (inZone("rift", at) && (free || step.equals("rift"))) {
                transitions.rift(player);
            } else if (inZone("cryo", at) && (free || step.equals("cryo"))) {
                transitions.cryo(player);
            } else if (inZone("lift", at) || inZone("gate", at)) {
                if (free || step.equals("elevator")) {
                    if (inZone("lift", at)) {
                        transitions.lift(player);
                    }
                } else {
                    turnAway(player, step);
                }
            }
        }
    }

    private boolean inZone(String id, Location at) {
        Route.Zone zone = route.zone(id);
        return zone != null && zone.contains(at);
    }

    /** The lift's gate keeps out whoever has not got through its lock. */
    private void turnAway(Player player, String step) {
        player.setVelocity(new Vector(0, 0.25, 0.9));
        long now = System.currentTimeMillis();
        Long last = turnedAway.get(player.getUniqueId());
        if (last == null || now - last > 2000) {
            turnedAway.put(player.getUniqueId(), now);
            player.playSound(player.getLocation(), Sound.BLOCK_NOTE_BLOCK_BASS, 1f, 0.5f);
            player.playSound(player.getLocation(), Sound.ENTITY_SHULKER_BULLET_HIT, 0.6f, 0.6f);
            player.sendActionBar(Component.text(Messages.get(player, step.equals("hack") ? "gate.locked" : "gate.denied"),
                    TextColor.color(0xff3366), TextDecoration.BOLD));
            JsonObject denied = new JsonObject();
            denied.addProperty("name", player.getName());
            WebGUI.emitToScreen("gate-panel", "denied", denied.toString());
        }
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        bridge.send(message("death", event.getPlayer()));
    }

    @EventHandler
    public void onRespawn(PlayerRespawnEvent event) {
        Player player = event.getPlayer();
        String step = steps.getOrDefault(player.getUniqueId(), "guide");
        if (step.equals("done")) {
            // Free to go anywhere: back to the start of whichever world they fell in.
            World world = player.getWorld();
            event.setRespawnLocation(world == worlds.neon ? route.point("neon-arrival")
                    : world == worlds.orbit ? route.point("orbit-arrival") : route.station("finale").at().clone());
            return;
        }
        event.setRespawnLocation(checkpoint(step));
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
        // A fall can hurt, and the void, but nothing during a crossing.
        if (event.getEntity() instanceof Player player) {
            var cause = event.getCause();
            boolean allowed = cause == EntityDamageEvent.DamageCause.FALL || cause == EntityDamageEvent.DamageCause.VOID;
            if (!allowed || transitions.busy(player)) {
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

    // --- Trying it out ----------------------------------------------------------------------------

    /** {@code /demo goto <step> [player]}: moves someone to a step and its place, to try that part. */
    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        Player player = args.length >= 3 ? getServer().getPlayerExact(args[2])
                : sender instanceof Player p ? p : null;
        if (player == null || args.length < 2 || !args[0].equals("goto")) {
            return false;
        }
        String step = args[1];
        JsonObject set = message("set-step", player);
        set.addProperty("step", step);
        bridge.send(set);
        Route.Station station = route.station(step);
        Location to = station != null ? station.at().clone() : checkpoint(step);
        if (step.equals("fixer")) {
            to = route.point("neon-arrival");
        } else if (step.equals("iris")) {
            to = route.point("orbit-arrival");
        } else if (step.equals("elevator")) {
            to = route.station("hack").at().clone();
        }
        steps.put(player.getUniqueId(), step);
        player.teleportAsync(to);
        sender.sendMessage("Moved " + player.getName() + " to " + step);
        return true;
    }

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        if (args.length == 1) {
            return List.of("goto");
        }
        if (args.length == 2) {
            return List.of("guide", "board", "market", "workshop", "observatory", "rift", "fixer", "exchange", "hack",
                    "elevator", "iris", "transmit", "cryo", "finale");
        }
        return null;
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
            case "player" -> {
                // The backend's word on where in the journey this player is: if that is another
                // world than the one they are in, they go to its start.
                String step = message.get("step").getAsString();
                steps.put(player.getUniqueId(), step);
                if (!transitions.busy(player) && !step.equals("done") && player.getWorld() != worldOf(step)) {
                    player.teleportAsync(checkpoint(step));
                }
            }
            case "give" -> give(player, message);
            case "gui" -> WebGUI.openGui(player, page(message.get("page").getAsString()));
            case "check-hand" -> {
                Material wanted = Material.matchMaterial(message.get("item").getAsString());
                JsonObject hand = message("hand", player);
                hand.addProperty("ok", player.getInventory().getItemInMainHand().getType() == wanted);
                bridge.send(hand);
            }
            case "check-item" -> {
                String item = message.get("item").getAsString();
                JsonObject has = message("item", player);
                has.addProperty("item", item);
                has.addProperty("ok", carries(player, item));
                bridge.send(has);
            }
            case "step" -> {
                String next = message.get("next").getAsString();
                steps.put(player.getUniqueId(), next);
                // The coins show on the HUD; the toast only says where to go.
                WebGUI.showToast(player, Messages.get(player, "next"), Messages.get(player, "goal." + next),
                        "minecraft:compass");
            }
            case "finish" -> {
                steps.put(player.getUniqueId(), "done");
                finish(player, message.get("millis").getAsLong(), message.get("place").getAsInt());
            }
            case "restart" -> {
                // As if they had just arrived: whatever crossing they were in ends here, and what
                // the journey gave them goes, so the second time round they buy it again.
                steps.put(player.getUniqueId(), "guide");
                transitions.forget(player);
                player.getInventory().clear();
                player.setFallDistance(0);
                player.teleport(route.spawn());
            }
            default -> {
            }
        }
    }

    /** Gives an item, named in the player's language if the backend names it, and marked as the journey's. */
    private void give(Player player, JsonObject message) {
        Material material = Material.matchMaterial(message.get("item").getAsString());
        if (material == null) {
            return;
        }
        ItemStack item = new ItemStack(material, message.get("count").getAsInt());
        if (message.has("name") && !message.get("name").isJsonNull()) {
            String name = message.get("name").getAsString();
            item.editMeta(meta -> {
                meta.displayName(Component.text(Messages.get(player, "item." + name), TextColor.color(0x55ffff))
                        .decoration(TextDecoration.ITALIC, false));
                meta.lore(List.of(Component.text(Messages.get(player, "item." + name + ".lore"), NamedTextColor.GRAY)
                        .decoration(TextDecoration.ITALIC, false)));
                meta.getPersistentDataContainer().set(itemKey, PersistentDataType.STRING, name);
            });
        }
        player.getInventory().addItem(item);
    }

    private boolean carries(Player player, String name) {
        for (ItemStack item : player.getInventory().getContents()) {
            if (item != null && item.hasItemMeta()
                    && name.equals(item.getItemMeta().getPersistentDataContainer().get(itemKey, PersistentDataType.STRING))) {
                return true;
            }
        }
        return false;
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
