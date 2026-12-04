package space.webgui.demo;

import org.bukkit.DyeColor;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Directional;
import org.bukkit.block.data.Lightable;
import org.bukkit.block.data.type.Slab;
import org.bukkit.block.data.type.Stairs;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Sheep;

/**
 * The journey's places in the three worlds, built in code so the worlds themselves do not have to
 * ship with the demo: a fresh world gets them on its first start.
 *
 * <p>Every build is laid out around a base block on the ground, facing the way a visitor looks
 * at it from: {@code front} is the direction of the visitor, {@code right} their right hand.
 *
 * <p>None of them uses a villager's job site block (barrel, composter, blast furnace, grindstone
 * and the like): the village's own villagers would claim it and come to stand in the way of the
 * people the journey's pages belong to.
 */
final class Builder {

    private final Worlds worlds;
    private final World world;
    private final String name;
    private final java.util.logging.Logger log;

    Builder(Worlds worlds, World world, String name, java.util.logging.Logger log) {
        this.worlds = worlds;
        this.world = world;
        this.name = name;
        this.log = log;
    }

    /** Builds the ones not in {@code done}, and returns their ids. */
    java.util.List<String> buildAll(ConfigurationSection builds, java.util.Set<String> done) {
        java.util.List<String> fresh = new java.util.ArrayList<>();
        if (builds == null) {
            return fresh;
        }
        for (String id : builds.getKeys(false)) {
            ConfigurationSection c = builds.getConfigurationSection(id);
            if (done.contains(id) || !name.equals(c.getString("world", Worlds.VILLAGE))) {
                continue;
            }
            fresh.add(id);
            Location base = Route.location(worlds, c);
            BlockFace front = BlockFace.valueOf(c.getString("front", "NORTH").toUpperCase());
            switch (c.getString("type", "")) {
                case "board" -> board(base, front);
                case "stall" -> stall(base, front);
                case "forge" -> forge(base, front);
                case "island" -> new IslandBuilds(world, log).build();
                case "observatory" -> observatory(base, c.getStringList("gaps"));
                case "gate" -> gate(base, front);
                case "spire" -> new NeonBuilds(world).spire(base);
                case "noodle-bar" -> new NeonBuilds(world).noodleBar(base);
                case "kiosk" -> new NeonBuilds(world).kiosk(base);
                case "street" -> new NeonBuilds(world).street(base);
                case "station" -> new OrbitBuilds(world).station(base);
                case "yard" -> yard(base, front);
                case "arcade" -> new NeonBuilds(world).arcade(base);
                case "rec-room" -> new OrbitBuilds(world).recRoom(base);
                case "roadblock" -> new NeonBuilds(world).roadblock(base, front);
                default -> {
                }
            }
        }
        return fresh;
    }

    // --- Helpers --------------------------------------------------------------------------------

    /** The block {@code r} to the right, {@code up} above and {@code f} towards the visitor from base. */
    private Block at(Location base, BlockFace front, int r, int up, int f) {
        BlockFace right = rightOf(front);
        return base.getBlock().getRelative(right, r).getRelative(BlockFace.UP, up).getRelative(front, f);
    }

    private static BlockFace rightOf(BlockFace front) {
        // Looking at the build from the front, the visitor faces the opposite way.
        return switch (front) {
            case NORTH -> BlockFace.WEST;
            case SOUTH -> BlockFace.EAST;
            case EAST -> BlockFace.NORTH;
            default -> BlockFace.SOUTH;
        };
    }

    private void set(Block block, Material material) {
        block.setType(material, false);
    }

    private void set(Block block, BlockData data) {
        block.setBlockData(data, false);
    }

    private BlockData facing(Material material, BlockFace face) {
        BlockData data = material.createBlockData();
        if (data instanceof Directional d) {
            d.setFacing(face);
        }
        return data;
    }

    /** Fills the columns under a footprint down to the ground, so nothing floats on a slope. */
    private void foundation(Block top, Material material) {
        Block b = top.getRelative(BlockFace.DOWN);
        for (int i = 0; i < 12 && (b.isEmpty() || b.isLiquid() || b.isPassable()); i++) {
            set(b, material);
            b = b.getRelative(BlockFace.DOWN);
        }
    }

    private void clearAbove(Location base, BlockFace front, int r0, int r1, int f0, int f1, int height) {
        for (int r = r0; r <= r1; r++) {
            for (int f = f0; f <= f1; f++) {
                for (int up = 0; up < height; up++) {
                    set(at(base, front, r, up, f), Material.AIR);
                }
            }
        }
    }

    // --- Builds ---------------------------------------------------------------------------------

    /**
     * A notice board: two posts with a little roof and a screen between them on each side, the
     * board facing {@code front} and the hall of fame on its back.
     */
    private void board(Location base, BlockFace front) {
        clearAbove(base, front, -4, 4, -2, 2, 7);
        for (int r = -4; r <= 4; r++) {
            for (int f = -2; f <= 2; f++) {
                Block floor = at(base, front, r, -1, f);
                set(floor, Material.COBBLESTONE);
                foundation(floor, Material.COBBLESTONE);
            }
        }
        for (int r : new int[] {-3, 3}) {
            for (int up = 0; up < 5; up++) {
                set(at(base, front, r, up, 0), Material.DARK_OAK_LOG);
            }
            set(at(base, front, r, 0, 1), facing(Material.DARK_OAK_STAIRS, front.getOppositeFace()));
            set(at(base, front, r, 0, -1), facing(Material.DARK_OAK_STAIRS, front));
        }
        // The board itself is a thin wall the screens hang on.
        for (int r = -2; r <= 2; r++) {
            for (int up = 1; up <= 3; up++) {
                set(at(base, front, r, up, 0), Material.SPRUCE_PLANKS);
            }
            set(at(base, front, r, 4, 0), Material.DARK_OAK_PLANKS);
        }
        // A roof of slabs and stairs over both faces.
        for (int r = -4; r <= 4; r++) {
            set(at(base, front, r, 5, 0), slab(Material.DARK_OAK_SLAB, Slab.Type.BOTTOM));
            set(at(base, front, r, 5, 1), stairs(Material.DARK_OAK_STAIRS, front.getOppositeFace(), Stairs.Shape.STRAIGHT));
            set(at(base, front, r, 5, -1), stairs(Material.DARK_OAK_STAIRS, front, Stairs.Shape.STRAIGHT));
        }
        for (int r : new int[] {-3, 3}) {
            set(at(base, front, r, 4, 1), lantern(true));
            set(at(base, front, r, 4, -1), lantern(true));
        }
    }

    /** A market stall: a striped canopy on four posts, a counter and goods. */
    private void stall(Location base, BlockFace front) {
        clearAbove(base, front, -2, 2, -2, 2, 5);
        for (int r = -2; r <= 2; r++) {
            for (int f = -2; f <= 2; f++) {
                Block floor = at(base, front, r, -1, f);
                set(floor, Material.SPRUCE_PLANKS);
                foundation(floor, Material.SPRUCE_PLANKS);
            }
        }
        for (int r : new int[] {-2, 2}) {
            for (int f : new int[] {-2, 2}) {
                for (int up = 0; up < 3; up++) {
                    set(at(base, front, r, up, f), Material.SPRUCE_FENCE);
                }
            }
        }
        for (int r = -2; r <= 2; r++) {
            for (int f = -2; f <= 2; f++) {
                set(at(base, front, r, 3, f), (r + 2) % 2 == 0 ? Material.RED_WOOL : Material.WHITE_WOOL);
            }
        }
        // A counter one block high, the trader right behind its open middle: a visitor sees and
        // reaches her over it. The goods sit on its ends.
        for (int r = -1; r <= 1; r++) {
            set(at(base, front, r, 0, 1), Material.STRIPPED_SPRUCE_WOOD);
        }
        set(at(base, front, -1, 1, 1), Material.MELON);
        set(at(base, front, 1, 1, 1), Material.PUMPKIN);
        set(at(base, front, 1, 0, -2), Material.HAY_BLOCK);
        set(at(base, front, -2, 0, -1), Material.DECORATED_POT);
        set(at(base, front, 2, 0, -1), facing(Material.CHEST, front));
    }

    /** A smith's corner: anvils, a furnace and a fire under a roof. */
    private void forge(Location base, BlockFace front) {
        clearAbove(base, front, -2, 2, -2, 2, 5);
        for (int r = -2; r <= 2; r++) {
            for (int f = -2; f <= 2; f++) {
                Block floor = at(base, front, r, -1, f);
                set(floor, Material.STONE_BRICKS);
                foundation(floor, Material.STONE_BRICKS);
            }
        }
        for (int r : new int[] {-2, 2}) {
            for (int f : new int[] {-2, 2}) {
                for (int up = 0; up < 3; up++) {
                    set(at(base, front, r, up, f), f < 0 ? Material.STONE_BRICK_WALL : Material.SPRUCE_FENCE);
                }
            }
        }
        for (int r = -2; r <= 2; r++) {
            for (int f = -2; f <= 2; f++) {
                set(at(base, front, r, 3, f), slab(Material.STONE_BRICK_SLAB, Slab.Type.BOTTOM));
            }
        }
        for (int r = -1; r <= 1; r++) {
            set(at(base, front, r, 0, -2), Material.STONE_BRICKS);
            set(at(base, front, r, 1, -2), Material.STONE_BRICKS);
            set(at(base, front, r, 2, -2), Material.STONE_BRICKS);
        }
        set(at(base, front, -1, 0, -1), facing(Material.FURNACE, front));
        set(at(base, front, 1, 0, -1), facing(Material.CHIPPED_ANVIL, rightOf(front)));
        set(at(base, front, 0, 0, 1), facing(Material.ANVIL, rightOf(front)));
        BlockData fire = Material.CAMPFIRE.createBlockData();
        set(at(base, front, 0, 0, -1), fire);
        set(at(base, front, 2, 0, 0), Material.IRON_BLOCK);
        set(at(base, front, -2, 0, 0), facing(Material.CHEST, front));
    }

    /**
     * The trial ground by the forge, where the village plays the arcade's sheepdog game: a wooden
     * wall with a roof, the game's big screen on it facing {@code front}, benches before it, hay
     * and a little fold with real sheep in the players' colours. The base is the foot of the
     * wall's middle; the screen covers the nine blocks either side of it up to five above.
     */
    private void yard(Location base, BlockFace front) {
        // Level ground for the whole of it, the slope made up with earth.
        clearAbove(base, front, -6, 6, -2, 13, 10);
        for (int r = -6; r <= 6; r++) {
            for (int f = -2; f <= 13; f++) {
                Block ground = at(base, front, r, -1, f);
                set(ground, Math.abs(r) <= 1 && f >= 1 ? Material.DIRT_PATH : Material.GRASS_BLOCK);
                foundation(ground, Material.DIRT);
            }
        }
        // The wall: posts of dark oak, spruce boards between them, a beam on top.
        for (int up = 0; up <= 7; up++) {
            set(at(base, front, -5, up, 0), Material.DARK_OAK_LOG);
            set(at(base, front, 5, up, 0), Material.DARK_OAK_LOG);
        }
        for (int r = -4; r <= 4; r++) {
            for (int up = 0; up <= 6; up++) {
                set(at(base, front, r, up, 0), Material.SPRUCE_PLANKS);
            }
            set(at(base, front, r, 7, 0), Material.DARK_OAK_PLANKS);
        }
        // A pitched little roof over it, reaching out over the screen.
        for (int r = -6; r <= 6; r++) {
            set(at(base, front, r, 8, 1), stairs(Material.SPRUCE_STAIRS, front.getOppositeFace(), Stairs.Shape.STRAIGHT));
            set(at(base, front, r, 8, 0), Material.SPRUCE_PLANKS);
            set(at(base, front, r, 8, -1), stairs(Material.SPRUCE_STAIRS, front, Stairs.Shape.STRAIGHT));
            set(at(base, front, r, 9, 0), slab(Material.SPRUCE_SLAB, Slab.Type.BOTTOM));
        }
        for (int r : new int[] {-3, 3}) {
            set(at(base, front, r, 7, 1), lantern(true));
        }
        // Wool along the foot of the wall in the four players' colours.
        Material[] wool = {Material.RED_WOOL, Material.BLUE_WOOL, Material.YELLOW_WOOL, Material.LIME_WOOL};
        for (int r = -4; r <= 4; r++) {
            set(at(base, front, r, 0, 1), wool[Math.floorMod(r, 4)]);
        }
        // Hay either side, and benches in two rows for whoever is waiting or watching.
        for (int r : new int[] {-6, 6}) {
            set(at(base, front, r, 0, 1), Material.HAY_BLOCK);
            set(at(base, front, r, 0, 2), Material.HAY_BLOCK);
            set(at(base, front, r, 1, 1), Material.HAY_BLOCK);
        }
        for (int f : new int[] {5, 7}) {
            for (int r = -4; r <= 4; r++) {
                if (Math.abs(r) <= 1) {
                    continue;
                }
                // The back of the bench away from the screen, so whoever sits on it faces it.
                set(at(base, front, r, 0, f), stairs(Material.SPRUCE_STAIRS, front, Stairs.Shape.STRAIGHT));
            }
        }
        // The fold: a fence round a patch of grass on the far side, with three sheep in it.
        for (int r = 3; r <= 6; r++) {
            for (int f = 9; f <= 13; f++) {
                if (r == 3 || r == 6 || f == 9 || f == 13) {
                    set(at(base, front, r, 0, f), Material.OAK_FENCE);
                }
            }
        }
        set(at(base, front, 3, 1, 9), lantern(false));
        DyeColor[] colours = {DyeColor.RED, DyeColor.BLUE, DyeColor.YELLOW};
        for (int i = 0; i < colours.length; i++) {
            Location at = at(base, front, 4 + i % 2, 0, 10 + i).getLocation().add(0.5, 0, 0.5);
            DyeColor colour = colours[i];
            world.spawn(at, Sheep.class, sheep -> {
                sheep.setColor(colour);
                sheep.setPersistent(true);
            });
        }
    }

    /** An arch over the road: two stone posts with lanterns and a beam the welcome hangs under. */
    private void gate(Location base, BlockFace front) {
        for (int r : new int[] {-3, 3}) {
            Block foot = at(base, front, r, -1, 0);
            foundation(foot.getRelative(BlockFace.UP), Material.STONE_BRICKS);
            for (int up = 0; up < 5; up++) {
                set(at(base, front, r, up, 0), up == 0 ? Material.CHISELED_STONE_BRICKS : Material.STONE_BRICKS);
            }
            set(at(base, front, r, 5, 0), Material.LANTERN);
        }
        for (int r = -2; r <= 2; r++) {
            set(at(base, front, r, 4, 0), slab(Material.DARK_OAK_SLAB, Slab.Type.TOP));
        }
    }

    /**
     * A round stone platform on the peak with a rail, lamps and a brass telescope. The rail is open
     * towards each of {@code gaps} (north_west and the like), where a path comes up.
     */
    private void observatory(Location base, java.util.List<String> gaps) {
        int radius = 4;
        for (int dx = -radius - 1; dx <= radius + 1; dx++) {
            for (int dz = -radius - 1; dz <= radius + 1; dz++) {
                double d = Math.sqrt(dx * dx + dz * dz);
                if (d > radius + 0.5) {
                    continue;
                }
                Block floor = base.getBlock().getRelative(dx, -1, dz);
                set(floor, d < 1.5 ? Material.CHISELED_STONE_BRICKS : Material.POLISHED_ANDESITE);
                foundation(floor, Material.STONE_BRICKS);
                for (int up = 0; up < 5; up++) {
                    set(floor.getRelative(0, 1 + up, 0), Material.AIR);
                }
                if (d > radius - 0.5 && !open(dx, dz, gaps)) {
                    set(floor.getRelative(BlockFace.UP), Material.STONE_BRICK_WALL);
                }
            }
        }
        // A telescope at the west rail, a copper tube on a stand aimed down at the village; the
        // middle stays open, so nothing stands between a visitor and the map on the east rail.
        Block centre = base.getBlock();
        Block stand = centre.getRelative(-(radius - 1), 0, 0);
        set(stand, Material.STONE_BRICK_WALL);
        set(stand.getRelative(BlockFace.UP), Material.LIGHTNING_ROD);
        set(stand.getRelative(0, 2, 0), facing(Material.LIGHTNING_ROD, BlockFace.WEST));
        for (int[] c : new int[][] {{radius, 0}, {-radius, 0}, {0, radius}, {0, -radius}}) {
            set(centre.getRelative(c[0], 1, c[1]), lantern(false));
        }
    }

    /** Whether a spot on a round rail is in one of its openings, a little either side of a direction. */
    private static boolean open(int dx, int dz, java.util.List<String> gaps) {
        for (String gap : gaps) {
            BlockFace face = BlockFace.valueOf(gap.toUpperCase());
            double want = Math.atan2(face.getModZ(), face.getModX());
            double off = Math.abs(Math.IEEEremainder(Math.atan2(dz, dx) - want, 2 * Math.PI));
            if (off < Math.toRadians(24)) {
                return true;
            }
        }
        return false;
    }

    private BlockData slab(Material material, Slab.Type type) {
        Slab slab = (Slab) material.createBlockData();
        slab.setType(type);
        return slab;
    }

    private BlockData stairs(Material material, BlockFace facing, Stairs.Shape shape) {
        Stairs stairs = (Stairs) material.createBlockData();
        stairs.setFacing(facing);
        stairs.setShape(shape);
        return stairs;
    }

    private BlockData lantern(boolean hanging) {
        BlockData data = Material.LANTERN.createBlockData();
        if (data instanceof org.bukkit.block.data.type.Lantern lantern) {
            lantern.setHanging(hanging);
        }
        if (data instanceof Lightable lightable) {
            lightable.setLit(true);
        }
        return data;
    }
}
