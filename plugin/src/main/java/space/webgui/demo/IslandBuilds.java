package space.webgui.demo;

import java.util.Random;
import java.util.logging.Logger;
import org.bukkit.Axis;
import org.bukkit.DyeColor;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.TreeType;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.block.data.Bisected;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Directional;
import org.bukkit.block.data.MultipleFacing;
import org.bukkit.block.data.Orientable;
import org.bukkit.block.data.type.Bed;
import org.bukkit.block.data.type.Door;
import org.bukkit.block.data.type.Leaves;
import org.bukkit.block.data.type.Slab;
import org.bukkit.block.data.type.Stairs;
import org.bukkit.entity.Chicken;
import org.bukkit.entity.Cow;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Pig;
import org.bukkit.entity.Sheep;

/**
 * The village on Brightwater's island, put up once on the first start over the ground the
 * {@link IslandGenerator} laid: the houses on their plots, the pier with the airship that brought
 * the players, the square's benches, lamps and well, the farm with its fields and animals, the lamp
 * posts along the roads, the trees, and the stream let loose over the rim.
 *
 * <p>The journey's own places (the gate, the board, the stall, the forge, the observatory and the
 * trial ground) are builds of their own in {@link Builder}, on the level ground the plan keeps
 * for them.
 */
final class IslandBuilds {

    private final World world;
    private final Logger log;
    private final Island island = Island.get();
    private final Random random = new Random(7777);

    IslandBuilds(World world, Logger log) {
        this.world = world;
        this.log = log;
    }

    void build() {
        for (Island.House house : island.houses) {
            house(house);
        }
        pier();
        airship();
        square();
        farm();
        lookout();
        for (int[] lamp : island.lamps) {
            post(lamp[0], island.top(lamp[0], lamp[1]) + 1, lamp[1]);
        }
        trees();
        waterfall();
    }

    // --- Helpers -----------------------------------------------------------------------------------

    private Block block(int x, int y, int z) {
        return world.getBlockAt(x, y, z);
    }

    private void set(int x, int y, int z, Material material) {
        block(x, y, z).setType(material, false);
    }

    private void set(int x, int y, int z, BlockData data) {
        block(x, y, z).setBlockData(data, false);
    }

    /** With the game's own updates, so fences and panes join up with what is next to them. */
    private void joined(int x, int y, int z, Material material) {
        block(x, y, z).setType(material, true);
    }

    private static BlockFace face(Island.Facing facing) {
        return BlockFace.valueOf(facing.name());
    }

    private static BlockData facing(Material material, BlockFace face) {
        BlockData data = material.createBlockData();
        if (data instanceof Directional d) {
            d.setFacing(face);
        }
        return data;
    }

    private static BlockData stairs(Material material, BlockFace facing, Bisected.Half half) {
        Stairs stairs = (Stairs) material.createBlockData();
        stairs.setFacing(facing);
        stairs.setHalf(half);
        return stairs;
    }

    private static BlockData slab(Material material, Slab.Type type) {
        Slab slab = (Slab) material.createBlockData();
        slab.setType(type);
        return slab;
    }

    private static BlockData log(Material material, Axis axis) {
        BlockData data = material.createBlockData();
        if (data instanceof Orientable o) {
            o.setAxis(axis);
        }
        return data;
    }

    private static BlockData lantern(boolean hanging) {
        BlockData data = Material.LANTERN.createBlockData();
        if (data instanceof org.bukkit.block.data.type.Lantern lantern) {
            lantern.setHanging(hanging);
        }
        return data;
    }

    private static BlockData leaves(Material material) {
        Leaves leaves = (Leaves) material.createBlockData();
        leaves.setPersistent(true);
        return leaves;
    }

    /** Fills under a block down to the ground, so nothing built floats where the ground dips. */
    private void foundation(int x, int y, int z, Material material) {
        for (int i = 1; i <= 12; i++) {
            Block b = block(x, y - i, z);
            if (!(b.isEmpty() || b.isLiquid() || b.isPassable())) {
                return;
            }
            b.setType(material, false);
        }
    }

    /** A lamp post: a stone foot, a wooden post and a lantern on top. */
    private void post(int x, int y, int z) {
        set(x, y, z, Material.COBBLESTONE_WALL);
        set(x, y + 1, z, Material.SPRUCE_FENCE);
        set(x, y + 2, z, Material.SPRUCE_FENCE);
        set(x, y + 3, z, lantern(false));
    }

    // --- Houses ------------------------------------------------------------------------------------

    /** How a house looks. */
    private record Style(int height, Material foundation, Material floor, Material corner, Material[] wall,
                         Material upper, Material beam, Material gable, Material roofStairs, Material roofSlab,
                         Material roofFull, Material door, Material chimney) {
    }

    private Style style(Island.House house) {
        boolean red = Island.hash(house.x(), house.z(), 70) < 0.5;
        return switch (house.style()) {
            case "stone" -> new Style(4, Material.STONE_BRICKS, Material.SPRUCE_PLANKS, Material.STONE_BRICKS,
                    new Material[] {Material.COBBLESTONE, Material.COBBLESTONE, Material.COBBLESTONE, Material.MOSSY_COBBLESTONE},
                    null, null, Material.SPRUCE_PLANKS, Material.SPRUCE_STAIRS, Material.SPRUCE_SLAB, Material.SPRUCE_PLANKS,
                    Material.SPRUCE_DOOR, Material.BRICKS);
            case "tall" -> new Style(7, Material.STONE_BRICKS, Material.SPRUCE_PLANKS, Material.SPRUCE_LOG,
                    new Material[] {Material.STONE_BRICKS, Material.STONE_BRICKS, Material.MOSSY_STONE_BRICKS, Material.CRACKED_STONE_BRICKS},
                    Material.SPRUCE_PLANKS, Material.STRIPPED_SPRUCE_LOG, Material.SPRUCE_PLANKS, Material.DEEPSLATE_TILE_STAIRS,
                    Material.DEEPSLATE_TILE_SLAB, Material.DEEPSLATE_TILES, Material.SPRUCE_DOOR, null);
            case "barn" -> new Style(5, Material.COBBLESTONE, Material.COARSE_DIRT, Material.DARK_OAK_LOG,
                    new Material[] {Material.MANGROVE_PLANKS}, null, Material.DARK_OAK_LOG, Material.MANGROVE_PLANKS,
                    Material.DARK_OAK_STAIRS, Material.DARK_OAK_SLAB, Material.DARK_OAK_PLANKS, null, null);
            default -> new Style(4, Material.COBBLESTONE, Material.OAK_PLANKS, Material.DARK_OAK_LOG,
                    new Material[] {Material.BIRCH_PLANKS}, null, Material.DARK_OAK_LOG, Material.BIRCH_PLANKS,
                    red ? Material.BRICK_STAIRS : Material.DARK_OAK_STAIRS, red ? Material.BRICK_SLAB : Material.DARK_OAK_SLAB,
                    red ? Material.BRICKS : Material.DARK_OAK_PLANKS, Material.DARK_OAK_DOOR, Material.COBBLESTONE);
        };
    }

    /** A block of a house: {@code r} to the right of its door, {@code up} above its floor, {@code f} out in front. */
    private Block at(Island.House h, int r, int up, int f) {
        int[] c = h.at(r, f);
        return block(c[0], h.level() + 1 + up, c[1]);
    }

    private void put(Island.House h, int r, int up, int f, Material material) {
        at(h, r, up, f).setType(material, false);
    }

    private void put(Island.House h, int r, int up, int f, BlockData data) {
        at(h, r, up, f).setBlockData(data, false);
    }

    private void house(Island.House h) {
        Style s = style(h);
        int hw = h.width() / 2;
        int d = h.depth();
        int height = s.height;
        int back = -(d - 1);
        boolean gableFront = d >= h.width();
        int ridge = height - 1 + (gableFront ? hw + 1 : (d + 1) / 2);
        BlockFace front = face(h.front());
        BlockFace right = face(h.front().right());
        Axis across = right.getModX() != 0 ? Axis.X : Axis.Z;
        Axis along = across == Axis.X ? Axis.Z : Axis.X;
        boolean barn = h.style().equals("barn");

        for (int r = -hw - 1; r <= hw + 1; r++) {
            for (int f = -d; f <= 1; f++) {
                for (int up = 0; up <= ridge + 2; up++) {
                    put(h, r, up, f, Material.AIR);
                }
            }
        }
        // The floor, on a footing of stone down to the ground.
        for (int r = -hw; r <= hw; r++) {
            for (int f = back; f <= 0; f++) {
                boolean rim = Math.abs(r) == hw || f == 0 || f == back;
                Block b = at(h, r, -1, f);
                b.setType(rim ? s.foundation : s.floor, false);
                foundation(b.getX(), b.getY(), b.getZ(), s.foundation);
            }
        }
        // The walls: posts at the corners (and halfway along a long side), a beam along the top.
        int middle = back / 2;
        for (int up = 0; up < height; up++) {
            for (int r = -hw; r <= hw; r++) {
                for (int f = back; f <= 0; f++) {
                    boolean side = Math.abs(r) == hw;
                    boolean end = f == 0 || f == back;
                    if (!side && !end) {
                        continue;
                    }
                    boolean post = side && end || side && f == middle && d >= 9 && s.beam != null
                            || barn && end && Math.abs(r) == 2;
                    BlockData block;
                    if (post) {
                        block = log(s.corner, Axis.Y);
                    } else if (s.beam != null && (up == height - 1 || s.upper != null && up == 3)) {
                        block = log(s.beam, end ? across : along);
                    } else if (s.upper != null && up > 3) {
                        block = s.upper.createBlockData();
                    } else {
                        block = s.wall[(int) (Island.hash(r * 31 + h.x(), up * 17 + f, h.z()) * s.wall.length)].createBlockData();
                    }
                    put(h, r, up, f, block);
                }
            }
        }
        if (s.upper != null) {
            for (int r = -hw + 1; r <= hw - 1; r++) {
                for (int f = back + 1; f <= -1; f++) {
                    put(h, r, 3, f, s.upper);
                }
            }
        }
        windows(h, s, hw, back, front, right);

        // The way in.
        if (barn) {
            for (int r = -1; r <= 1; r++) {
                for (int up = 0; up <= 3; up++) {
                    put(h, r, up, 0, Material.AIR);
                }
            }
            put(h, -2, 3, 1, lantern(false));
        } else {
            door(h, s.door, front);
            if (gableFront) {
                for (int r = -1; r <= 1; r++) {
                    put(h, r, 2, 1, stairs(s.roofStairs, front.getOppositeFace(), Bisected.Half.BOTTOM));
                }
                put(h, 1, 1, 1, lantern(true));
            } else {
                put(h, 1, height - 2, 1, lantern(true));
            }
        }

        roof(h, s, hw, d, height, gableFront, front, right);
        if (s.chimney != null) {
            for (int up = 0; up <= ridge + 1; up++) {
                put(h, -(hw - 1), up, back + 1, s.chimney);
            }
            BlockData fire = Material.CAMPFIRE.createBlockData();
            put(h, -(hw - 1), ridge + 2, back + 1, fire);
        }
        inside(h, s, hw, back, front, right, barn);

        // A bush at each front corner.
        Material bush = Island.hash(h.x(), h.z(), 71) < 0.5 ? Material.AZALEA_LEAVES : Material.FLOWERING_AZALEA_LEAVES;
        put(h, -hw - 1, 0, 1, leaves(bush));
        put(h, hw + 1, 0, 1, leaves(Material.OAK_LEAVES));
    }

    private void windows(Island.House h, Style s, int hw, int back, BlockFace front, BlockFace right) {
        boolean barn = h.style().equals("barn");
        int[] rows = s.height >= 7 ? new int[] {1, 5} : barn ? new int[] {2} : new int[] {1, 2};
        int middle = back / 2;
        for (int up : rows) {
            for (int f = -2; f >= back + 2; f -= barn ? 4 : 2) {
                if (f == middle && h.depth() >= 9) {
                    continue;
                }
                pane(h, -hw, up, f, front);
                pane(h, hw, up, f, front);
            }
            if (!barn) {
                for (int r : new int[] {-2, 2}) {
                    if (Math.abs(r) < hw) {
                        pane(h, r, up, 0, right);
                    }
                }
                pane(h, 0, up, back, right);
            }
        }
        if (s.height >= 7) {
            pane(h, 0, 5, 0, right);
        }
    }

    /** A pane of glass in a wall that runs along {@code along}. */
    private void pane(Island.House h, int r, int up, int f, BlockFace along) {
        MultipleFacing pane = (MultipleFacing) Material.GLASS_PANE.createBlockData();
        pane.setFace(along, true);
        pane.setFace(along.getOppositeFace(), true);
        put(h, r, up, f, pane);
    }

    private void door(Island.House h, Material material, BlockFace front) {
        for (Bisected.Half half : Bisected.Half.values()) {
            Door door = (Door) material.createBlockData();
            door.setFacing(front.getOppositeFace());
            door.setHalf(half);
            door.setHinge(Door.Hinge.LEFT);
            put(h, 0, half == Bisected.Half.BOTTOM ? 0 : 1, 0, door);
        }
    }

    /**
     * A pitched roof with a block of overhang all round. With the gable at the front the ridge
     * runs back from the door, the way a deep house wants it; otherwise it runs across.
     */
    private void roof(Island.House h, Style s, int hw, int d, int height, boolean gableFront, BlockFace front, BlockFace right) {
        int back = -(d - 1);
        if (gableFront) {
            int span = hw + 1;
            for (int i = 0; i <= span; i++) {
                int up = height - 1 + i;
                for (int f = -d; f <= 1; f++) {
                    if (i == span) {
                        put(h, 0, up, f, s.roofFull);
                        continue;
                    }
                    put(h, -span + i, up, f, stairs(s.roofStairs, right, Bisected.Half.BOTTOM));
                    put(h, span - i, up, f, stairs(s.roofStairs, right.getOppositeFace(), Bisected.Half.BOTTOM));
                }
                for (int r = -span + i + 1; r <= span - i - 1 && i >= 1; r++) {
                    put(h, r, up, 0, s.gable);
                    put(h, r, up, back, s.gable);
                }
            }
            // A round window high in the front gable.
            if (hw >= 3) {
                pane(h, 0, height + 1, 0, right);
            }
        } else {
            int span = (d + 1) / 2;
            for (int i = 0; i <= span; i++) {
                int up = height - 1 + i;
                int near = 1 - i;
                int far = -d + i;
                for (int r = -hw - 1; r <= hw + 1; r++) {
                    if (near == far) {
                        put(h, r, up, near, s.roofFull);
                    } else {
                        put(h, r, up, near, stairs(s.roofStairs, front.getOppositeFace(), Bisected.Half.BOTTOM));
                        put(h, r, up, far, stairs(s.roofStairs, front, Bisected.Half.BOTTOM));
                    }
                }
                for (int f = far + 1; f <= near - 1 && i >= 1; f++) {
                    put(h, -hw, up, f, s.gable);
                    put(h, hw, up, f, s.gable);
                }
            }
            if (d >= 7) {
                pane(h, -hw, height + 1, (1 - d) / 2, front);
                pane(h, hw, height + 1, (1 - d) / 2, front);
            }
        }
    }

    private static final Material[] BEDS = {Material.RED_BED, Material.BLUE_BED, Material.YELLOW_BED, Material.GREEN_BED, Material.LIGHT_BLUE_BED};
    private static final Material[] POTTED = {Material.POTTED_RED_TULIP, Material.POTTED_POPPY, Material.POTTED_CORNFLOWER, Material.POTTED_FERN, Material.POTTED_AZALEA_BUSH};

    /** A few things inside: a bed, a table with a lamp, shelves, a chest; hay in the barn. */
    private void inside(Island.House h, Style s, int hw, int back, BlockFace front, BlockFace right, boolean barn) {
        int seed = (int) (Island.hash(h.x(), h.z(), 72) * 1000);
        if (barn) {
            for (int f = back + 1; f <= back + 3; f++) {
                for (int r = -hw + 1; r <= hw - 1; r++) {
                    int stack = Math.abs(r) >= 2 ? 2 : 1;
                    for (int up = 0; up < stack; up++) {
                        put(h, r, up, f, log(Material.HAY_BLOCK, (r + f) % 2 == 0 ? Axis.Y : across(right)));
                    }
                }
            }
            put(h, hw - 1, 0, -2, Material.HAY_BLOCK);
            put(h, -hw + 1, 0, -2, facing(Material.CHEST, right));
            put(h, -hw + 1, 0, -3, Material.CRAFTING_TABLE);
            return;
        }
        int floor = s.upper != null ? 4 : 0;
        // The bed in the back corner, head to the wall.
        Material bed = BEDS[seed % BEDS.length];
        int br = hw - 1;
        for (Bed.Part part : Bed.Part.values()) {
            Bed b = (Bed) bed.createBlockData();
            b.setFacing(front.getOppositeFace());
            b.setPart(part);
            put(h, br, floor, part == Bed.Part.HEAD ? back + 1 : back + 2, b);
        }
        put(h, br, floor, back + 3, facing(Material.CHEST, right.getOppositeFace()));
        // Downstairs: a table with a lamp, shelves and a workbench by the door.
        put(h, 0, 0, back + 1, Material.SPRUCE_FENCE);
        put(h, 0, 1, back + 1, lantern(false));
        put(h, -(hw - 1), 0, -1, Material.CRAFTING_TABLE);
        if (s.chimney == null) {
            // The tall house's ladder up through a gap in its upper floor.
            for (int up = 0; up <= 3; up++) {
                put(h, -(hw - 1), up, back + 1, facing(Material.LADDER, front));
            }
            put(h, -(hw - 1), 0, -2, Material.BOOKSHELF);
            put(h, -(hw - 1), 1, -2, Material.BOOKSHELF);
            put(h, 0, 4, back + 1, Material.SPRUCE_FENCE);
            put(h, 0, 5, back + 1, POTTED[seed % POTTED.length]);
        } else {
            put(h, -(hw - 1), 0, -2, Material.BOOKSHELF);
            put(h, -(hw - 1), 0, back + 2, facing(Material.FURNACE, right));
        }
        Material carpet = new Material[] {Material.RED_CARPET, Material.BROWN_CARPET, Material.CYAN_CARPET, Material.GREEN_CARPET}[seed % 4];
        for (int r = -1; r <= 1; r++) {
            for (int f = -2; f >= back + 2 && f >= -4; f--) {
                if (at(h, r, 0, f).isEmpty()) {
                    put(h, r, 0, f, carpet);
                }
            }
        }
        put(h, hw - 1, 0, -1, POTTED[(seed / 7) % POTTED.length]);
    }

    private static Axis across(BlockFace right) {
        return right.getModX() != 0 ? Axis.X : Axis.Z;
    }

    // --- The pier and the airship ----------------------------------------------------------------------

    /** The pier off the north tip, where players arrive. */
    private void pier() {
        int y = Island.GROUND;
        for (int z = -124; z <= -111; z++) {
            for (int x = -2; x <= 2; x++) {
                set(x, y, z, Math.abs(x) == 2 ? log(Material.STRIPPED_SPRUCE_LOG, Axis.Z) : Material.SPRUCE_PLANKS.createBlockData());
                set(x, y + 1, z, Material.AIR);
            }
            for (int x : new int[] {-3, 3}) {
                boolean post = (z + 124) % 4 == 0;
                if (post) {
                    for (int dy = -6; dy <= 1; dy++) {
                        set(x, y + dy, z, Material.SPRUCE_LOG);
                    }
                    set(x, y + 2, z, lantern(false));
                } else if (!(x == -3 && z >= -119 && z <= -117)) {
                    set(x, y, z, slab(Material.SPRUCE_SLAB, Slab.Type.TOP));
                }
            }
        }
        // Rails along both sides, open where the gangway comes over from the airship.
        for (int z = -124; z <= -111; z++) {
            for (int x : new int[] {-3, 3}) {
                if ((z + 124) % 4 != 0 && !(x == -3 && z >= -119 && z <= -117)) {
                    joined(x, y + 1, z, Material.SPRUCE_FENCE);
                }
            }
        }
        for (int x = -2; x <= 2; x++) {
            set(x, y, -125, slab(Material.SPRUCE_SLAB, Slab.Type.TOP));
            joined(x, y + 1, -125, Material.SPRUCE_FENCE);
        }
        // Braces under the deck.
        for (int z = -122; z <= -112; z += 4) {
            for (int x = -2; x <= 2; x++) {
                set(x, y - 1, z, log(Material.SPRUCE_LOG, Axis.X));
            }
        }
    }

    /** A little airship moored beside the pier: a wooden hull, a striped balloon and its ropes. */
    private void airship() {
        int cx = -11;
        int cz = -118;
        int deck = Island.GROUND;
        for (int z = cz - 7; z <= cz + 7; z++) {
            int taper = Math.min(z - (cz - 7), cz + 7 - z);
            int half = Math.min(3, 1 + taper);
            for (int x = cx - half; x <= cx + half; x++) {
                set(x, deck, z, Material.SPRUCE_PLANKS);
                set(x, deck - 1, z, Math.abs(x - cx) == half ? Material.DARK_OAK_PLANKS : Material.STRIPPED_DARK_OAK_WOOD);
            }
            for (int x = cx - half + 1; x <= cx + half - 1; x++) {
                set(x, deck - 2, z, Material.DARK_OAK_PLANKS);
            }
            if (half >= 2) {
                for (int x = cx - half + 2; x <= cx + half - 2; x++) {
                    set(x, deck - 3, z, Material.DARK_OAK_PLANKS);
                }
            }
        }
        // Its rail, with a gap facing the pier.
        for (int z = cz - 7; z <= cz + 7; z++) {
            int taper = Math.min(z - (cz - 7), cz + 7 - z);
            int half = Math.min(3, 1 + taper);
            for (int x : new int[] {cx - half, cx + half}) {
                boolean gap = x == cx + half && Math.abs(z - cz) <= 1;
                if (!gap) {
                    joined(x, deck + 1, z, Material.DARK_OAK_FENCE);
                }
            }
        }
        for (int x = cx - 1; x <= cx + 1; x++) {
            joined(x, deck + 1, cz - 7, Material.DARK_OAK_FENCE);
            joined(x, deck + 1, cz + 7, Material.DARK_OAK_FENCE);
        }
        // The gangway across to the pier.
        for (int x = cx + 4; x <= -3; x++) {
            for (int z = cz - 1; z <= cz + 1; z++) {
                set(x, deck, z, slab(Material.SPRUCE_SLAB, Slab.Type.TOP));
            }
        }
        // The balloon.
        int by = deck + 13;
        double rx = 5.5;
        double ry = 4.5;
        double rz = 10.5;
        for (int x = cx - 6; x <= cx + 6; x++) {
            for (int y = by - 5; y <= by + 5; y++) {
                for (int z = cz - 11; z <= cz + 11; z++) {
                    double dx = (x - cx) / rx;
                    double dy = (y - by) / ry;
                    double dz = (z - cz) / rz;
                    if (dx * dx + dy * dy + dz * dz > 1) {
                        continue;
                    }
                    double around = Math.atan2(y - by, x - cx) + Math.PI;
                    boolean stripe = ((int) Math.floor(around / (2 * Math.PI) * 10)) % 2 == 0;
                    set(x, y, z, stripe ? Material.RED_WOOL : Material.WHITE_WOOL);
                }
            }
        }
        // Ropes from the deck's corners up to the balloon, and a lamp under it.
        for (int[] rope : new int[][] {{cx - 2, cz - 4}, {cx + 2, cz - 4}, {cx - 2, cz + 4}, {cx + 2, cz + 4}}) {
            for (int y = deck + 1; y < by - 2; y++) {
                if (block(rope[0], y, rope[1]).isEmpty() || y == deck + 1) {
                    set(rope[0], y, rope[1], Material.IRON_CHAIN);
                }
            }
        }
        set(cx, by - 5, cz, lantern(true));
        // A propeller at the stern, out over the sky to the north; the wheel near the bow.
        set(cx, deck - 1, cz - 8, Material.DARK_OAK_PLANKS);
        set(cx, deck - 1, cz - 9, Material.IRON_BARS);
        set(cx, deck, cz - 9, Material.SPRUCE_TRAPDOOR);
        set(cx, deck - 2, cz - 9, Material.SPRUCE_TRAPDOOR);
        set(cx, deck + 1, cz + 5, Material.SPRUCE_FENCE);
        set(cx, deck + 2, cz + 5, Material.DARK_OAK_TRAPDOOR);
    }

    // --- The square --------------------------------------------------------------------------------

    private void square() {
        int y = Island.GROUND + 1;
        // Lamps round the edge, between the roads that come in.
        for (int degrees : new int[] {-125, -60, 20, 70, 115, 160}) {
            double a = Math.toRadians(degrees);
            int x = (int) Math.floor(0.5 + 15 * Math.cos(a));
            int z = (int) Math.floor(-19.5 + 15 * Math.sin(a));
            post(x, y, z);
        }
        // Benches either side of the board, facing it, with a bush at each end.
        bench(-9, -31, BlockFace.EAST, BlockFace.NORTH);
        bench(9, -31, BlockFace.EAST, BlockFace.NORTH);
        bench(-9, -7, BlockFace.EAST, BlockFace.SOUTH);
        well(7, y, -12);
    }

    /** A bench two seats long running {@code along} from x, z, its back towards {@code backTo}. */
    private void bench(int x, int z, BlockFace along, BlockFace backTo) {
        int y = Island.GROUND + 1;
        for (int i = 0; i < 2; i++) {
            set(x + along.getModX() * i, y, z + along.getModZ() * i, stairs(Material.SPRUCE_STAIRS, backTo, Bisected.Half.BOTTOM));
        }
        set(x - along.getModX(), y, z - along.getModZ(), leaves(Material.FLOWERING_AZALEA_LEAVES));
        set(x + along.getModX() * 2, y, z + along.getModZ() * 2, leaves(Material.AZALEA_LEAVES));
    }

    /** A well: a ring of stone round water, four posts and a little roof with a bucket's chain. */
    private void well(int cx, int y, int cz) {
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                if (dx == 0 && dz == 0) {
                    for (int dy = 1; dy <= 3; dy++) {
                        set(cx, y - dy, cz, Material.WATER);
                    }
                    set(cx, y - 4, cz, Material.COBBLESTONE);
                    continue;
                }
                set(cx + dx, y - 1, cz + dz, Material.COBBLESTONE);
                set(cx + dx, y, cz + dz, dx != 0 && dz != 0 ? Material.COBBLESTONE : Material.MOSSY_COBBLESTONE);
                if (dx != 0 && dz != 0) {
                    set(cx + dx, y + 1, cz + dz, Material.SPRUCE_FENCE);
                    set(cx + dx, y + 2, cz + dz, Material.SPRUCE_FENCE);
                }
                set(cx + dx, y + 3, cz + dz, slab(Material.SPRUCE_SLAB, Slab.Type.BOTTOM));
            }
        }
        set(cx, y + 3, cz, Material.SPRUCE_PLANKS);
        set(cx, y + 2, cz, Material.IRON_CHAIN);
    }

    // --- The farm ----------------------------------------------------------------------------------

    private void farm() {
        for (Island.Area area : island.areas) {
            if (area.id().equals("field")) {
                field(area);
            } else if (area.id().equals("pens")) {
                pens(area);
            }
        }
    }

    /** A fence round a field, open where a path would come in, and a scarecrow in the middle. */
    private void field(Island.Area a) {
        int y = a.level() + 1;
        ring(a.x0() - 1, a.z0() - 1, a.x1() + 1, a.z1() + 1, Material.OAK_FENCE, true);
        int x = (a.x0() + a.x1()) / 2;
        int z = (a.z0() + a.z1()) / 2;
        if (island.kind(x, z) == Island.WATER) {
            x++;
        }
        set(x, y - 1, z, Material.COARSE_DIRT);
        set(x, y, z, Material.OAK_FENCE);
        set(x, y + 1, z, log(Material.HAY_BLOCK, Axis.Y));
        set(x, y + 2, z, facing(Material.CARVED_PUMPKIN, BlockFace.EAST));
    }

    /** Fence posts round a box, each on the ground where it stands; with gaps in the middle of each side. */
    private void ring(int x0, int z0, int x1, int z1, Material fence, boolean gaps) {
        int mx = (x0 + x1) / 2;
        int mz = (z0 + z1) / 2;
        for (int x = x0; x <= x1; x++) {
            for (int z = z0; z <= z1; z++) {
                boolean edge = x == x0 || x == x1 || z == z0 || z == z1;
                if (!edge || !island.has(x, z)) {
                    continue;
                }
                if (gaps && ((z == z0 || z == z1) && Math.abs(x - mx) <= 1 || (x == x0 || x == x1) && Math.abs(z - mz) <= 1)) {
                    continue;
                }
                int top = island.top(x, z);
                if (island.kind(x, z) == Island.PATH || island.kind(x, z) == Island.WATER) {
                    continue;
                }
                set(x, top + 2, z, Material.AIR);
                joined(x, top + 1, z, fence);
            }
        }
    }

    /** The animal pens by the barn: a fence all round, hay, a trough, and the animals. */
    private void pens(Island.Area a) {
        int y = a.level() + 1;
        ring(a.x0(), a.z0(), a.x1(), a.z1(), Material.SPRUCE_FENCE, false);
        int mid = (a.z0() + a.z1()) / 2;
        for (int x = a.x0() + 1; x < a.x1(); x++) {
            if (Math.abs(x - (a.x0() + a.x1()) / 2) > 1) {
                joined(x, y, mid, Material.SPRUCE_FENCE);
            }
        }
        set(a.x0() + 2, y, a.z0() + 2, log(Material.HAY_BLOCK, Axis.Y));
        set(a.x0() + 3, y, a.z0() + 2, log(Material.HAY_BLOCK, Axis.X));
        set(a.x0() + 2, y, a.z1() - 2, log(Material.HAY_BLOCK, Axis.Z));
        set(a.x1() - 3, y - 1, a.z0() + 3, Material.WATER);
        set(a.x1() - 2, y - 1, a.z0() + 3, Material.WATER);
        set(a.x1() - 3, y - 1, a.z1() - 3, Material.WATER);
        for (int i = 0; i < 3; i++) {
            animal(Cow.class, a.x0() + 4 + i * 3, y, a.z0() + 4, null);
            animal(Sheep.class, a.x0() + 4 + i * 3, y, a.z1() - 4, i == 1 ? DyeColor.BROWN : DyeColor.WHITE);
        }
        animal(Pig.class, a.x1() - 4, y, a.z0() + 5, null);
        animal(Pig.class, a.x1() - 6, y, a.z0() + 6, null);
        for (int i = 0; i < 4; i++) {
            animal(Chicken.class, a.x1() - 3 - i, y, a.z1() - 5 - (i % 2), null);
        }
    }

    private <T extends Entity> void animal(Class<T> type, int x, int y, int z, DyeColor colour) {
        world.spawn(new Location(world, x + 0.5, y, z + 0.5), type, animal -> {
            animal.setPersistent(true);
            if (animal instanceof Sheep sheep && colour != null) {
                sheep.setColor(colour);
            }
        });
    }

    // --- The lookout and the rest -----------------------------------------------------------------------

    /** At the end of the road south: a rail along the rim, benches facing out, a lamp. */
    private void lookout() {
        double cx = 0.5;
        double cz = 98.5;
        for (int x = -6; x <= 7; x++) {
            for (int z = 96; z <= 106; z++) {
                double d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
                if (d >= 4.5 && d < 5.5 && z + 0.5 > cz - 1 && island.has(x, z)) {
                    joined(x, island.top(x, z) + 1, z, Material.SPRUCE_FENCE);
                }
            }
        }
        int y = island.top(0, 99) + 1;
        set(-1, y, 101, stairs(Material.SPRUCE_STAIRS, BlockFace.NORTH, Bisected.Half.BOTTOM));
        set(0, y, 101, stairs(Material.SPRUCE_STAIRS, BlockFace.NORTH, Bisected.Half.BOTTOM));
        set(1, y, 101, stairs(Material.SPRUCE_STAIRS, BlockFace.NORTH, Bisected.Half.BOTTOM));
        set(2, y, 101, stairs(Material.SPRUCE_STAIRS, BlockFace.NORTH, Bisected.Half.BOTTOM));
        post(-3, island.top(-3, 97) + 1, 97);
    }

    private void trees() {
        int grown = 0;
        for (Island.Tree tree : island.trees) {
            TreeType type = switch (tree.type()) {
                case "birch" -> TreeType.BIRCH;
                case "big-oak" -> TreeType.BIG_TREE;
                case "cherry" -> TreeType.CHERRY;
                case "azalea" -> TreeType.AZALEA;
                default -> TreeType.TREE;
            };
            Location at = new Location(world, tree.x(), island.top(tree.x(), tree.z()) + 1, tree.z());
            block(tree.x(), at.getBlockY(), tree.z()).setType(Material.AIR, false);
            if (world.generateTree(at, random, type) || world.generateTree(at, random, TreeType.TREE)) {
                grown++;
            }
        }
        log.info("Grew " + grown + " of " + island.trees.size() + " trees on the island");
    }

    /** The generator's water stands still until something moves it: the stream's end is let go over the rim. */
    private void waterfall() {
        for (int x = Island.MIN_X + 1; x < Island.MAX_X; x++) {
            for (int z = Island.MIN_Z + 1; z < Island.MAX_Z; z++) {
                if (!island.has(x, z) || island.kind(x, z) != Island.WATER) {
                    continue;
                }
                for (Island.Facing f : Island.Facing.values()) {
                    if (!island.has(x + f.dx, z + f.dz)) {
                        Block water = block(x, island.top(x, z), z);
                        water.setType(Material.STONE, false);
                        water.setType(Material.WATER, true);
                        break;
                    }
                }
            }
        }
    }
}
