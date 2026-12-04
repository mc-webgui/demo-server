package space.webgui.demo;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.bukkit.HeightMap;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.util.BoundingBox;

/**
 * Where everything on the journey is, from {@code config.yml}: the stations players walk to, the
 * people they talk to, the screens they look at, and the points and boxes the crossings between
 * the worlds start and end at. Any of them can be in any of the three worlds.
 */
record Route(Worlds worlds, Location spawn, List<Station> stations, List<Npc> npcs, List<ScreenSpot> screens,
             Map<String, Location> points, Map<String, Zone> zones) {

    /** A place on the journey; a player is "there" within {@code radius} blocks. */
    record Station(String id, String name, Location at, double radius) {

        boolean contains(Location location) {
            return location.getWorld() == at.getWorld() && location.distanceSquared(at) <= radius * radius;
        }

        JsonObject json() {
            JsonObject o = new JsonObject();
            o.addProperty("id", id);
            o.addProperty("name", name);
            o.addProperty("world", at.getWorld().getKey().toString());
            o.addProperty("x", at.getX());
            o.addProperty("y", at.getY());
            o.addProperty("z", at.getZ());
            o.addProperty("radius", radius);
            return o;
        }
    }

    /**
     * Someone who stands at a spot and opens a page when a player right-clicks them: a villager
     * in the village, a {@code mannequin} (a body like a player's) in the district.
     */
    record Npc(String id, String name, String role, String type, String profession, String skin,
               Map<String, String> outfit, Location at, String page) {
    }

    /**
     * A page on a screen in the world. {@code tilt} leans it back from the way it faces, in
     * degrees: up to 90 lays it face up, a negative one leans it face down.
     */
    record ScreenSpot(String id, Location centre, String facing, double tilt, double width, double height,
                      String page, int resolution, boolean transparent, boolean interactive) {
    }

    /** A box of blocks in one world, both corners included. */
    record Zone(World world, BoundingBox box) {

        boolean contains(Location location) {
            return location.getWorld() == world && box.contains(location.toVector());
        }
    }

    static Route load(ConfigurationSection config, Worlds worlds) {
        Location spawn = location(worlds, config.getConfigurationSection("spawn"));
        List<Station> stations = new ArrayList<>();
        for (Map.Entry<String, ConfigurationSection> e : entries(config, "stations")) {
            ConfigurationSection c = e.getValue();
            stations.add(new Station(e.getKey(), c.getString("name", e.getKey()), location(worlds, c),
                    c.getDouble("radius", 6)));
        }
        List<Npc> npcs = new ArrayList<>();
        for (Map.Entry<String, ConfigurationSection> e : entries(config, "npcs")) {
            ConfigurationSection c = e.getValue();
            Map<String, String> outfit = new HashMap<>();
            ConfigurationSection o = c.getConfigurationSection("outfit");
            if (o != null) {
                for (String key : o.getKeys(false)) {
                    outfit.put(key, o.getString(key));
                }
            }
            npcs.add(new Npc(e.getKey(), c.getString("name", e.getKey()), c.getString("role", ""),
                    c.getString("type", "villager"), c.getString("profession", "none"), c.getString("skin", "steve"),
                    outfit, location(worlds, c), c.getString("page")));
        }
        List<ScreenSpot> screens = new ArrayList<>();
        for (Map.Entry<String, ConfigurationSection> e : entries(config, "screens")) {
            ConfigurationSection c = e.getValue();
            screens.add(new ScreenSpot(e.getKey(), location(worlds, c), c.getString("facing", "north"),
                    c.getDouble("tilt", 0), c.getDouble("width", 3), c.getDouble("height", 2), c.getString("page"),
                    c.getInt("resolution", 128), c.getBoolean("transparent", false),
                    c.getBoolean("interactive", true)));
        }
        Map<String, Location> points = new HashMap<>();
        for (Map.Entry<String, ConfigurationSection> e : entries(config, "points")) {
            points.put(e.getKey(), location(worlds, e.getValue()));
        }
        Map<String, Zone> zones = new HashMap<>();
        for (Map.Entry<String, ConfigurationSection> e : entries(config, "zones")) {
            ConfigurationSection c = e.getValue();
            // Whole blocks: the far corner reaches the far side of its block.
            BoundingBox box = new BoundingBox(c.getDouble("x0"), c.getDouble("y0"), c.getDouble("z0"),
                    c.getDouble("x1") + 1, c.getDouble("y1") + 1, c.getDouble("z1") + 1);
            zones.put(e.getKey(), new Zone(worlds.get(c.getString("world")), box));
        }
        return new Route(worlds, spawn, stations, npcs, screens, points, zones);
    }

    private static List<Map.Entry<String, ConfigurationSection>> entries(ConfigurationSection config, String path) {
        List<Map.Entry<String, ConfigurationSection>> out = new ArrayList<>();
        ConfigurationSection section = config.getConfigurationSection(path);
        if (section != null) {
            for (String key : section.getKeys(false)) {
                out.add(Map.entry(key, section.getConfigurationSection(key)));
            }
        }
        return out;
    }

    /** A spot from the config; without a {@code y} it stands on the ground there, plus {@code above}. */
    static Location location(Worlds worlds, ConfigurationSection c) {
        World world = worlds.get(c == null ? null : c.getString("world"));
        if (c == null) {
            return world.getSpawnLocation();
        }
        double x = c.getDouble("x");
        double z = c.getDouble("z");
        double y = c.contains("y")
                ? c.getDouble("y")
                : world.getHighestBlockYAt((int) Math.floor(x), (int) Math.floor(z), HeightMap.MOTION_BLOCKING_NO_LEAVES) + 1
                        + c.getDouble("above", 0);
        return new Location(world, x, y, z, (float) c.getDouble("yaw", 0), (float) c.getDouble("pitch", 0));
    }

    Station station(String id) {
        for (Station station : stations) {
            if (station.id().equals(id)) {
                return station;
            }
        }
        return null;
    }

    Location point(String id) {
        Location at = points.get(id);
        return at == null ? spawn.clone() : at.clone();
    }

    Zone zone(String id) {
        return zones.get(id);
    }

    JsonArray stationsJson() {
        JsonArray array = new JsonArray();
        for (Station station : stations) {
            array.add(station.json());
        }
        return array;
    }
}
