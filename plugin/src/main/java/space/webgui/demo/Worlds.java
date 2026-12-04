package space.webgui.demo;

import io.papermc.paper.registry.RegistryAccess;
import io.papermc.paper.registry.RegistryKey;
import java.util.logging.Logger;
import net.kyori.adventure.key.Key;
import org.bukkit.Bukkit;
import org.bukkit.GameRules;
import org.bukkit.World;
import org.bukkit.WorldCreator;
import org.bukkit.block.Biome;
import org.bukkit.generator.ChunkGenerator;

/**
 * The three worlds of the journey, all made by the plugin itself: the village on its island in
 * the sky, the neon district and the orbital station. The district's and the station's skies, fog
 * and music come from the biomes in the demo's datapack. The server's own world is not used.
 */
final class Worlds {

    static final String VILLAGE = "village";
    static final String NEON = "neon";
    static final String ORBIT = "orbit";

    final World village;
    final World neon;
    final World orbit;

    private Worlds(World village, World neon, World orbit) {
        this.village = village;
        this.neon = neon;
        this.orbit = orbit;
    }

    static Worlds create(Logger log) {
        World village = world("webgui_village", new IslandGenerator());
        World neon = world("webgui_neon", new NeonGenerator(biome("neon_district", log)));
        World orbit = world("webgui_orbit", new VoidGenerator(biome("orbit", log)));
        return new Worlds(village, neon, orbit);
    }

    private static World world(String name, ChunkGenerator generator) {
        World existing = Bukkit.getWorld(name);
        if (existing != null) {
            return existing;
        }
        return new WorldCreator(name)
                .environment(World.Environment.NORMAL)
                .generator(generator)
                .generateStructures(false)
                .createWorld();
    }

    private static Biome biome(String id, Logger log) {
        Biome biome = RegistryAccess.registryAccess().getRegistry(RegistryKey.BIOME).get(Key.key("webgui_demo", id));
        if (biome == null) {
            log.warning("The demo's datapack is missing: the " + id + " world gets plain skies");
            return Biome.PLAINS;
        }
        return biome;
    }

    /** A world by the name the config uses for it. */
    World get(String name) {
        return switch (name == null ? VILLAGE : name) {
            case NEON -> neon;
            case ORBIT -> orbit;
            default -> village;
        };
    }

    /** The config's name for a world. */
    String nameOf(World world) {
        if (world == neon) {
            return NEON;
        }
        if (world == orbit) {
            return ORBIT;
        }
        return VILLAGE;
    }

    /** The rules all three share: nothing spawns or breaks, and the sky stays as it is set. */
    static void rules(World world, long time, boolean rain) {
        world.setGameRule(GameRules.SPAWN_MOBS, false);
        world.setGameRule(GameRules.SPAWN_PHANTOMS, false);
        world.setGameRule(GameRules.KEEP_INVENTORY, true);
        world.setGameRule(GameRules.SHOW_ADVANCEMENT_MESSAGES, false);
        world.setGameRule(GameRules.MOB_GRIEFING, false);
        world.setGameRule(GameRules.FIRE_SPREAD_RADIUS_AROUND_PLAYER, 0);
        world.setGameRule(GameRules.IMMEDIATE_RESPAWN, false);
        world.setGameRule(GameRules.RESPAWN_RADIUS, 0);
        world.setGameRule(GameRules.ADVANCE_TIME, false);
        world.setGameRule(GameRules.ADVANCE_WEATHER, false);
        world.setTime(time);
        world.setStorm(rain);
        world.setWeatherDuration(Integer.MAX_VALUE);
        world.setThundering(false);
    }
}
