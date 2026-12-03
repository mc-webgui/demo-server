package space.webgui.demo;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import org.bukkit.Bukkit;
import org.bukkit.HeightMap;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.configuration.ConfigurationSection;

/**
 * Where everything on the journey is, from {@code config.yml}: the stations players walk to, the
 * people they talk to and the screens they look at.
 */
record Route(World world, Location spawn, List<Station> stations, List<Npc> npcs, List<ScreenSpot> screens) {

    /** A place on the journey; a player is "there" within {@code radius} blocks. */
    record Station(String id, String name, Location at, double radius) {

        boolean contains(Location location) {
            return location.getWorld() == at.getWorld() && location.distanceSquared(at) <= radius * radius;
        }

        JsonObject json() {
            JsonObject o = new JsonObject();
            o.addProperty("id", id);
            o.addProperty("name", name);
            o.addProperty("x", at.getX());
            o.addProperty("y", at.getY());
            o.addProperty("z", at.getZ());
            o.addProperty("radius", radius);
            return o;
        }
    }

    /** Someone who stands at a spot and opens a page when a player right-clicks them. */
    record Npc(String id, String name, String profession, Location at, String page) {
    }

    /** A page on a screen in the world. */
    record ScreenSpot(String id, Location centre, String facing, double width, double height, String page,
                      int resolution, boolean transparent) {
    }

    static Route load(ConfigurationSection config) {
        World world = Bukkit.getWorld(config.getString("world", "world"));
        if (world == null) {
            world = Bukkit.getWorlds().getFirst();
        }
        Location spawn = location(world, config.getConfigurationSection("spawn"));
        List<Station> stations = new ArrayList<>();
        ConfigurationSection s = config.getConfigurationSection("stations");
        if (s != null) {
            for (String id : s.getKeys(false)) {
                ConfigurationSection c = s.getConfigurationSection(id);
                stations.add(new Station(id, c.getString("name", id), location(world, c), c.getDouble("radius", 6)));
            }
        }
        List<Npc> npcs = new ArrayList<>();
        ConfigurationSection n = config.getConfigurationSection("npcs");
        if (n != null) {
            for (String id : n.getKeys(false)) {
                ConfigurationSection c = n.getConfigurationSection(id);
                npcs.add(new Npc(id, c.getString("name", id), c.getString("profession", "none"), location(world, c),
                        c.getString("page")));
            }
        }
        List<ScreenSpot> screens = new ArrayList<>();
        ConfigurationSection sc = config.getConfigurationSection("screens");
        if (sc != null) {
            for (String id : sc.getKeys(false)) {
                ConfigurationSection c = sc.getConfigurationSection(id);
                screens.add(new ScreenSpot(id, location(world, c), c.getString("facing", "north"),
                        c.getDouble("width", 3), c.getDouble("height", 2), c.getString("page"),
                        c.getInt("resolution", 256), c.getBoolean("transparent", false)));
            }
        }
        return new Route(world, spawn, stations, npcs, screens);
    }

    /** A spot from the config; without a {@code y} it stands on the ground there, plus {@code above}. */
    static Location location(World world, ConfigurationSection c) {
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

    JsonArray stationsJson() {
        JsonArray array = new JsonArray();
        for (Station station : stations) {
            array.add(station.json());
        }
        return array;
    }
}
