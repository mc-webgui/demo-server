package space.webgui.demo;

import com.google.gson.JsonObject;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.BiConsumer;
import land.webgui.paper.WebGUI;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Sound;
import org.bukkit.SoundCategory;
import org.bukkit.entity.BlockDisplay;
import org.bukkit.entity.Display;
import org.bukkit.entity.Player;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.Transformation;
import org.bukkit.util.Vector;
import org.joml.AxisAngle4f;
import org.joml.Vector3f;

/**
 * The crossings from one world to the next. Each is a short scene in two halves: the game's own
 * effects and sounds, timed here, and an overlay the HUD page draws, which it is told about with
 * {@code demo:transition} events. At the darkest moment of the overlay the player is moved, and
 * the backend hears that the crossing is done.
 *
 * <ul>
 * <li>The rift: the leap off Brightwater's cliff into a tear in the sky. The picture shakes and
 *     tears apart, and the player comes to in the rain of the neon district.</li>
 * <li>The lift: the space elevator in the district's spire. A countdown, the climb through the
 *     city lights and the clouds, a white-out, and the station's docking bay.</li>
 * <li>The cryo pod: frost creeps over the picture, the heart slows, everything goes dark, and
 *     the player wakes at Brightwater's gate.</li>
 * </ul>
 */
final class Transitions {

    /** How high in the spire's shaft the white-out starts. */
    private static final double LIFT_TOP = 286;
    private static final int LIFT_TIMEOUT_TICKS = 45 * 20;

    private final DemoPlugin plugin;
    private final Route route;
    /** Tells the backend a crossing is done: the player and which one. */
    private final BiConsumer<Player, String> travelled;
    private final Map<UUID, String> busy = new HashMap<>();
    private final Map<UUID, BlockDisplay[]> capsules = new HashMap<>();

    Transitions(DemoPlugin plugin, Route route, BiConsumer<Player, String> travelled) {
        this.plugin = plugin;
        this.route = route;
        this.travelled = travelled;
    }

    boolean busy(Player player) {
        return busy.containsKey(player.getUniqueId());
    }

    /** Called when a player leaves the server: whatever they were in the middle of ends there. */
    void forget(Player player) {
        busy.remove(player.getUniqueId());
        removeCapsule(player);
    }

    void stopAll() {
        for (BlockDisplay[] parts : capsules.values()) {
            for (BlockDisplay part : parts) {
                part.remove();
            }
        }
        capsules.clear();
        busy.clear();
    }

    private boolean begin(Player player, String kind) {
        if (busy.putIfAbsent(player.getUniqueId(), kind) != null) {
            return false;
        }
        return true;
    }

    private void end(Player player) {
        busy.remove(player.getUniqueId());
    }

    private void emit(Player player, String kind, String phase) {
        JsonObject o = new JsonObject();
        o.addProperty("kind", kind);
        o.addProperty("phase", phase);
        WebGUI.emitToPage(player, "demo:transition", o.toString());
    }

    private void later(Player player, long ticks, Runnable task) {
        player.getScheduler().runDelayed(plugin, t -> {
            if (player.isOnline() && busy(player)) {
                task.run();
            }
        }, null, Math.max(1, ticks));
    }

    private static void sound(Player player, Sound sound, float volume, float pitch) {
        player.playSound(player.getLocation(), sound, SoundCategory.MASTER, volume, pitch);
    }

    private static PotionEffect quiet(PotionEffectType type, int ticks, int amplifier) {
        return new PotionEffect(type, ticks, amplifier, false, false, false);
    }

    // --- The rift ---------------------------------------------------------------------------------

    void rift(Player player) {
        if (!begin(player, "rift")) {
            return;
        }
        emit(player, "rift", "fall");
        player.addPotionEffect(quiet(PotionEffectType.NAUSEA, 220, 1));
        player.addPotionEffect(quiet(PotionEffectType.SLOW_FALLING, 80, 0));
        player.setVelocity(player.getVelocity().multiply(0.3));
        sound(player, Sound.BLOCK_PORTAL_TRAVEL, 0.35f, 1.4f);
        sound(player, Sound.ENTITY_ENDERMAN_TELEPORT, 0.8f, 0.5f);
        later(player, 18, () -> sound(player, Sound.BLOCK_RESPAWN_ANCHOR_DEPLETE, 0.9f, 0.6f));
        later(player, 34, () -> sound(player, Sound.ENTITY_WARDEN_SONIC_CHARGE, 0.6f, 1.6f));
        // The overlay is black by now: across to the district.
        later(player, 50, () -> {
            player.removePotionEffect(PotionEffectType.SLOW_FALLING);
            player.setFallDistance(0);
            player.teleportAsync(route.point("neon-arrival")).thenRun(() -> {
                player.setFallDistance(0);
                emit(player, "rift", "arrive");
                travelled.accept(player, "rift");
                sound(player, Sound.BLOCK_BEACON_POWER_SELECT, 0.6f, 0.7f);
                sound(player, Sound.ENTITY_LIGHTNING_BOLT_THUNDER, 0.25f, 1.6f);
                later(player, 60, () -> end(player));
            });
        });
    }

    // --- The lift ---------------------------------------------------------------------------------

    void lift(Player player) {
        if (!begin(player, "lift")) {
            return;
        }
        Location pad = route.point("lift-bottom");
        player.teleport(pad);
        player.setVelocity(new Vector());
        emit(player, "lift", "ready");
        sound(player, Sound.BLOCK_BEACON_ACTIVATE, 0.8f, 1.2f);
        spawnCapsule(player);
        // A countdown, the player held on the pad.
        for (int i = 0; i < 3; i++) {
            int n = i;
            later(player, 10 + i * 20L, () -> sound(player, Sound.BLOCK_NOTE_BLOCK_BIT, 0.8f, n == 2 ? 1.4f : 0.9f));
        }
        player.addPotionEffect(quiet(PotionEffectType.SLOWNESS, 70, 9));
        later(player, 70, () -> {
            emit(player, "lift", "go");
            sound(player, Sound.ITEM_TRIDENT_RIPTIDE_3, 0.9f, 0.6f);
            sound(player, Sound.ITEM_ELYTRA_FLYING, 0.5f, 0.8f);
            player.addPotionEffect(quiet(PotionEffectType.LEVITATION, LIFT_TIMEOUT_TICKS, 11));
            climb(player, 0);
        });
    }

    /** Every tick of the climb: the capsule follows, the player stays in the shaft, the top ends it. */
    private void climb(Player player, int ticks) {
        Location at = player.getLocation();
        moveCapsule(player, at);
        // Back to the middle of the shaft if the player drifts.
        double dx = 0.5 - at.getX();
        double dz = 0.5 - at.getZ();
        if (Math.abs(dx) > 0.4 || Math.abs(dz) > 0.4) {
            Vector v = player.getVelocity();
            player.setVelocity(new Vector(dx * 0.3, v.getY(), dz * 0.3));
        }
        if (ticks % 40 == 20) {
            sound(player, Sound.BLOCK_BEACON_AMBIENT, 0.7f, 0.6f + ticks / 400f);
        }
        if (at.getY() >= LIFT_TOP) {
            emit(player, "lift", "whiteout");
            sound(player, Sound.BLOCK_AMETHYST_BLOCK_RESONATE, 1f, 0.5f);
            later(player, 14, () -> {
                player.removePotionEffect(PotionEffectType.LEVITATION);
                removeCapsule(player);
                player.teleportAsync(route.point("orbit-arrival")).thenRun(() -> {
                    player.setFallDistance(0);
                    emit(player, "lift", "arrive");
                    travelled.accept(player, "elevator");
                    sound(player, Sound.BLOCK_IRON_DOOR_OPEN, 0.7f, 0.6f);
                    sound(player, Sound.BLOCK_BEACON_DEACTIVATE, 0.5f, 1.4f);
                    later(player, 60, () -> end(player));
                });
            });
            return;
        }
        if (ticks > LIFT_TIMEOUT_TICKS) {
            // Stuck somewhere on the way: back down, to try again.
            player.removePotionEffect(PotionEffectType.LEVITATION);
            removeCapsule(player);
            player.teleport(route.point("lift-bottom").add(0, 0, 6));
            emit(player, "lift", "abort");
            end(player);
            return;
        }
        player.getScheduler().runDelayed(plugin, t -> {
            if (player.isOnline() && busy(player)) {
                climb(player, ticks + 1);
            }
        }, null, 1);
    }

    /** A floor under the rider and a glowing ring round it, carried up the shaft with them. */
    private void spawnCapsule(Player player) {
        removeCapsule(player);
        Location at = player.getLocation();
        BlockDisplay floor = at.getWorld().spawn(at, BlockDisplay.class, d -> {
            d.setBlock(Material.POLISHED_DEEPSLATE.createBlockData());
            d.setTransformation(new Transformation(new Vector3f(-1.4f, -0.3f, -1.4f), new AxisAngle4f(),
                    new Vector3f(2.8f, 0.25f, 2.8f), new AxisAngle4f()));
            d.setTeleportDuration(2);
            d.setPersistent(false);
        });
        BlockDisplay ring = at.getWorld().spawn(at, BlockDisplay.class, d -> {
            d.setBlock(Material.LIGHT_BLUE_STAINED_GLASS.createBlockData());
            d.setTransformation(new Transformation(new Vector3f(-1.45f, -0.36f, -1.45f), new AxisAngle4f(),
                    new Vector3f(2.9f, 0.08f, 2.9f), new AxisAngle4f()));
            d.setBrightness(new Display.Brightness(15, 15));
            d.setGlowing(true);
            d.setTeleportDuration(2);
            d.setPersistent(false);
        });
        capsules.put(player.getUniqueId(), new BlockDisplay[] {floor, ring});
    }

    private void moveCapsule(Player player, Location at) {
        BlockDisplay[] parts = capsules.get(player.getUniqueId());
        if (parts == null) {
            return;
        }
        Location to = new Location(at.getWorld(), 0.5, at.getY(), 0.5);
        for (BlockDisplay part : parts) {
            part.teleport(to);
        }
    }

    private void removeCapsule(Player player) {
        BlockDisplay[] parts = capsules.remove(player.getUniqueId());
        if (parts != null) {
            for (BlockDisplay part : parts) {
                part.remove();
            }
        }
    }

    // --- The cryo pod -----------------------------------------------------------------------------

    void cryo(Player player) {
        if (!begin(player, "cryo")) {
            return;
        }
        emit(player, "cryo", "sleep");
        player.addPotionEffect(quiet(PotionEffectType.SLOWNESS, 120, 9));
        sound(player, Sound.BLOCK_BEACON_DEACTIVATE, 0.8f, 0.7f);
        sound(player, Sound.BLOCK_GLASS_PLACE, 0.6f, 0.5f);
        // Frost over the picture, as from powder snow, and a heart beating slower and slower.
        for (int i = 0; i <= 8; i++) {
            int frost = 20 + i * 15;
            later(player, i * 10L, () -> player.setFreezeTicks(Math.min(140, frost)));
        }
        long[] beats = {6, 26, 50, 78, 110};
        for (long beat : beats) {
            later(player, beat, () -> sound(player, Sound.ENTITY_WARDEN_HEARTBEAT, 1f, 0.8f));
        }
        later(player, 100, () -> {
            player.setFreezeTicks(0);
            player.teleportAsync(route.point("home")).thenRun(() -> {
                player.setFallDistance(0);
                player.removePotionEffect(PotionEffectType.SLOWNESS);
                emit(player, "cryo", "wake");
                travelled.accept(player, "cryo");
                later(player, 30, () -> sound(player, Sound.ENTITY_PLAYER_BREATH, 0.7f, 1f));
                later(player, 50, () -> sound(player, Sound.BLOCK_BELL_USE, 0.4f, 1.2f));
                later(player, 80, () -> end(player));
            });
        });
    }

    // --- Low gravity --------------------------------------------------------------------------------

    /** Aboard the station everyone floats a little: longer jumps, slower falls. */
    void gravity(Player player, boolean aboard) {
        if (aboard) {
            player.addPotionEffect(quiet(PotionEffectType.JUMP_BOOST, 60, 1));
            player.addPotionEffect(quiet(PotionEffectType.SLOW_FALLING, 60, 0));
        }
    }
}
