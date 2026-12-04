package space.webgui.demo;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.BlockFace;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Directional;
import org.bukkit.block.data.Levelled;
import org.bukkit.block.data.Lightable;
import org.bukkit.block.data.type.Slab;
import org.bukkit.block.data.type.Stairs;

/**
 * The neon district's places on the journey, built into the generated city around its square:
 * the spire with the space elevator in the middle, Juno's noodle bar and the exchange kiosk on
 * the street from where travellers arrive, and a few things on the square itself.
 *
 * <p>Coordinates are the world's: the city is laid out around the origin, and the generator
 * keeps the square ({@link NeonGenerator#PLAZA}) and the streets off it clear.
 */
final class NeonBuilds {

    private static final int G = NeonGenerator.GROUND;
    /** The top of the spire's shaft: the ride turns white before it gets there. */
    private static final int SPIRE_TOP = 300;

    private final World world;

    NeonBuilds(World world) {
        this.world = world;
    }

    private void set(int x, int y, int z, Material material) {
        world.getBlockAt(x, y, z).setType(material, false);
    }

    private void set(int x, int y, int z, BlockData data) {
        world.getBlockAt(x, y, z).setBlockData(data, false);
    }

    private void fill(int x0, int y0, int z0, int x1, int y1, int z1, Material material) {
        for (int x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
            for (int y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
                for (int z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
                    set(x, y, z, material);
                }
            }
        }
    }

    private static BlockData light(int level) {
        BlockData data = Material.LIGHT.createBlockData();
        ((Levelled) data).setLevel(level);
        return data;
    }

    /** Invisible light in the air: makes a band of colour glow, and spills on what is around it. */
    private void glow(int x, int y, int z, int level) {
        if (world.getBlockAt(x, y, z).isEmpty()) {
            set(x, y, z, light(level));
        }
    }

    private static BlockData facing(Material material, BlockFace face) {
        BlockData data = material.createBlockData();
        if (data instanceof Directional d) {
            d.setFacing(face);
        }
        return data;
    }

    // --- The spire --------------------------------------------------------------------------------

    /**
     * The space elevator: a tower of four dark pillars round a glass shaft, from the square to
     * near the top of the sky. Every twelve blocks a ring holds it together, lit cyan outside and
     * white inside, so a rider sees the city fall away and the rings rush past. At the foot is a
     * plinth with the gate on its south side, where the street from the arrivals comes in.
     */
    void spire(Location base) {
        int cx = base.getBlockX();
        int cz = base.getBlockZ();
        for (int y = G; y <= SPIRE_TOP + 4; y++) {
            for (int dx = -4; dx <= 4; dx++) {
                for (int dz = -4; dz <= 4; dz++) {
                    int ring = Math.max(Math.abs(dx), Math.abs(dz));
                    int x = cx + dx;
                    int z = cz + dz;
                    boolean plinth = y < G + 7;
                    boolean band = y >= G + 8 && (y - G - 8) % 12 == 0;
                    Material m;
                    if (ring <= 1) {
                        m = y >= SPIRE_TOP ? Material.GLASS : Material.AIR;
                    } else if (ring == 2) {
                        // Glass round the foot, and above it nothing to see: barriers keep a rider
                        // in, and the city is all round them on the way up.
                        m = band && y < SPIRE_TOP ? Material.SEA_LANTERN
                                : plinth || y >= SPIRE_TOP ? Material.GLASS : Material.BARRIER;
                    } else if (Math.abs(dx) == 4 && Math.abs(dz) == 4) {
                        // Four slim legs at the corners, with a lit edge facing out.
                        m = y > SPIRE_TOP ? Material.AIR : (y - G) % 4 == 0 ? Material.CYAN_CONCRETE : Material.POLISHED_DEEPSLATE;
                    } else if (plinth) {
                        m = ring == 4 ? Material.POLISHED_BLACKSTONE : Material.BLACK_CONCRETE;
                    } else if (band) {
                        m = ring == 4 ? Material.CYAN_CONCRETE : Material.BLACK_CONCRETE;
                    } else {
                        m = Material.AIR;
                    }
                    set(x, y, z, m);
                }
            }
            // The rings glow outward.
            if (y >= G + 8 && (y - G - 8) % 12 == 0 && y < SPIRE_TOP) {
                for (int d = -4; d <= 4; d++) {
                    glow(cx + d, y, cz - 5, 15);
                    glow(cx + d, y, cz + 5, 15);
                    glow(cx - 5, y, cz + d, 15);
                    glow(cx + 5, y, cz + d, 15);
                }
            }
        }
        // The pad at the bottom of the shaft, and the floor round it.
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                set(cx + dx, G - 1, cz + dz, dx == 0 && dz == 0 ? Material.SEA_LANTERN : Material.POLISHED_DEEPSLATE);
            }
        }
        // The gate: through the plinth's south side into the shaft.
        fill(cx - 1, G, cz + 2, cx + 1, G + 2, cz + 4, Material.AIR);
        fill(cx - 1, G - 1, cz + 2, cx + 1, G - 1, cz + 4, Material.POLISHED_DEEPSLATE);
        for (int y = G; y <= G + 3; y++) {
            set(cx - 2, y, cz + 4, Material.MAGENTA_CONCRETE);
            set(cx + 2, y, cz + 4, Material.MAGENTA_CONCRETE);
            glow(cx - 2, y, cz + 5, 14);
            glow(cx + 2, y, cz + 5, 14);
        }
        for (int dx = -1; dx <= 1; dx++) {
            set(cx + dx, G + 3, cz + 4, Material.MAGENTA_CONCRETE);
            glow(cx + dx, G + 4, cz + 5, 13);
        }
        // A strip of light round the plinth's top.
        for (int d = -4; d <= 4; d++) {
            set(cx + d, G + 6, cz + 4, Material.CYAN_CONCRETE);
            set(cx + d, G + 6, cz - 4, Material.CYAN_CONCRETE);
            set(cx + 4, G + 6, cz + d, Material.CYAN_CONCRETE);
            set(cx - 4, G + 6, cz + d, Material.CYAN_CONCRETE);
            glow(cx + d, G + 6, cz + 5, 15);
            glow(cx + d, G + 6, cz - 5, 15);
            glow(cx + 5, G + 6, cz + d, 15);
            glow(cx - 5, G + 6, cz + d, 15);
        }
        // The crown: a wider ring near the top, an aerial and a red light.
        for (int dx = -6; dx <= 6; dx++) {
            for (int dz = -6; dz <= 6; dz++) {
                int ring = Math.max(Math.abs(dx), Math.abs(dz));
                if (ring >= 5) {
                    set(cx + dx, SPIRE_TOP - 6, cz + dz, ring == 6 ? Material.MAGENTA_CONCRETE : Material.BLACK_CONCRETE);
                    if (ring == 6) {
                        glow(cx + dx, SPIRE_TOP - 7, cz + dz, 15);
                    }
                }
            }
        }
        for (int y = SPIRE_TOP + 1; y < SPIRE_TOP + 14; y++) {
            set(cx, y, cz, Material.LIGHTNING_ROD);
        }
        set(cx, SPIRE_TOP + 14, cz, Material.REDSTONE_TORCH);
    }

    // --- The noodle bar ---------------------------------------------------------------------------

    /**
     * Juno's noodle bar: a counter open to the street, cut into the ground floor of the building
     * east of it, with a kitchen behind, stools out front and an awning over the sidewalk.
     * {@code base} is the middle of the counter, on the building's street side.
     */
    void noodleBar(Location base) {
        int fx = base.getBlockX();
        int cz = base.getBlockZ();
        // The room: five deep, seven wide, four high, with a warm wooden floor.
        fill(fx + 1, G, cz - 3, fx + 5, G + 3, cz + 3, Material.AIR);
        fill(fx + 1, G - 1, cz - 3, fx + 5, G - 1, cz + 3, Material.SPRUCE_PLANKS);
        // The counter along the street, open above.
        for (int dz = -3; dz <= 3; dz++) {
            set(fx, G, cz + dz, Material.POLISHED_BLACKSTONE_BRICKS);
            set(fx, G + 1, cz + dz, Material.AIR);
            set(fx, G + 2, cz + dz, Material.AIR);
            Slab top = (Slab) Material.SMOOTH_QUARTZ_SLAB.createBlockData();
            top.setType(Slab.Type.BOTTOM);
            set(fx, G + 1, cz + dz, top);
        }
        // Lamps in the ceiling, warm.
        for (int dz = -2; dz <= 2; dz += 2) {
            set(fx + 2, G + 4, cz + dz, Material.OCHRE_FROGLIGHT);
            set(fx + 4, G + 4, cz + dz, Material.OCHRE_FROGLIGHT);
        }
        // The kitchen at the back: stoves, a pot, shelves.
        BlockData smoker = facing(Material.SMOKER, BlockFace.WEST);
        if (smoker instanceof Lightable l) {
            l.setLit(true);
        }
        set(fx + 5, G, cz - 2, smoker);
        set(fx + 5, G, cz - 1, smoker);
        set(fx + 5, G, cz, Material.WATER_CAULDRON);
        set(fx + 5, G, cz + 1, facing(Material.BARREL, BlockFace.WEST));
        set(fx + 5, G, cz + 2, facing(Material.BARREL, BlockFace.UP));
        for (int dz = -2; dz <= 2; dz++) {
            set(fx + 5, G + 2, cz + dz, Material.SPRUCE_SLAB);
        }
        set(fx + 5, G + 1, cz - 3, Material.LANTERN);
        // Stools on the sidewalk, either side of where a customer stands to talk.
        for (int dz : new int[] {-2, 2}) {
            set(fx - 1, G, cz + dz, Material.POLISHED_BLACKSTONE_WALL);
            set(fx - 1, G + 1, cz + dz, Material.RED_CARPET);
        }
        // An awning out over the sidewalk, lit from under.
        for (int dz = -4; dz <= 4; dz++) {
            Slab slab = (Slab) Material.POLISHED_BLACKSTONE_SLAB.createBlockData();
            slab.setType(Slab.Type.BOTTOM);
            set(fx - 1, G + 4, cz + dz, slab);
            set(fx - 2, G + 4, cz + dz, slab);
            glow(fx - 1, G + 3, cz + dz, 14);
        }
    }

    // --- The exchange kiosk -----------------------------------------------------------------------

    /**
     * A booth cut into the building across the street from the noodle bar: the exchange's screen
     * on its back wall, cyan uprights either side and a light over it. {@code base} is the middle
     * of its opening, on the building's street side.
     */
    void kiosk(Location base) {
        int fx = base.getBlockX();
        int cz = base.getBlockZ();
        fill(fx - 3, G, cz - 2, fx, G + 3, cz + 2, Material.AIR);
        fill(fx - 3, G - 1, cz - 2, fx, G - 1, cz + 2, Material.POLISHED_DEEPSLATE);
        fill(fx - 4, G, cz - 2, fx - 4, G + 3, cz + 2, Material.BLACK_CONCRETE);
        for (int y = G; y <= G + 4; y++) {
            set(fx, y, cz - 3, Material.CYAN_CONCRETE);
            set(fx, y, cz + 3, Material.CYAN_CONCRETE);
            glow(fx + 1, y, cz - 3, 14);
            glow(fx + 1, y, cz + 3, 14);
        }
        for (int dz = -2; dz <= 2; dz++) {
            set(fx, G + 4, cz + dz, Material.CYAN_CONCRETE);
            glow(fx + 1, G + 4, cz + dz, 14);
            set(fx - 2, G + 3, cz + dz, Material.AIR);
            glow(fx - 2, G + 3, cz + dz, 12);
        }
    }

    // --- The square -------------------------------------------------------------------------------

    /** Benches and planters round the spire, facing it, and lamps at the square's corners. */
    void street(Location base) {
        int cx = base.getBlockX();
        int cz = base.getBlockZ();
        int[][] benches = {{-10, 9, 0}, {10, 9, 0}, {-10, -9, 1}, {10, -9, 1}};
        for (int[] b : benches) {
            BlockFace face = b[2] == 0 ? BlockFace.NORTH : BlockFace.SOUTH;
            for (int d = -1; d <= 1; d++) {
                Stairs seat = (Stairs) facing(Material.POLISHED_BLACKSTONE_STAIRS, face);
                set(cx + b[0] + d, G, cz + b[1], seat);
            }
            // A planter behind each bench, with warped roots for a little cold colour.
            int back = b[2] == 0 ? 1 : -1;
            for (int d = -2; d <= 2; d++) {
                set(cx + b[0] + d, G, cz + b[1] + back, Material.POLISHED_BLACKSTONE_BRICKS);
                set(cx + b[0] + d, G + 1, cz + b[1] + back, Material.WARPED_ROOTS);
                set(cx + b[0] + d, G, cz + b[1] + back, Material.WARPED_NYLIUM);
            }
        }
        // Light poles at the square's four inner corners.
        int[][] poles = {{-18, -18}, {18, -18}, {-18, 18}, {18, 18}};
        for (int[] p : poles) {
            for (int y = G; y < G + 6; y++) {
                set(cx + p[0], y, cz + p[1], Material.POLISHED_BLACKSTONE_WALL);
            }
            set(cx + p[0], G + 6, cz + p[1], Material.PEARLESCENT_FROGLIGHT);
            set(cx + p[0], G + 7, cz + p[1], Material.END_ROD);
        }
        // The two ad screens on the square's north side hang in frames built into the facades.
        billboard(-23, 72, -10, 79, Material.MAGENTA_STAINED_GLASS);
        billboard(10, 70, 21, 76, Material.CYAN_STAINED_GLASS);
    }

    // --- The arcades ------------------------------------------------------------------------------

    /**
     * An arcade on the west or east side of the square, whichever the base is on: a game's big
     * screen in a frame on the facade, at street level where anyone passing sees the match, two
     * cabinets either side, and stools in front for the ones waiting their turn. The screen covers
     * eight blocks along z from four before the base, and y 65 to 69.5, facing into the square.
     */
    void arcade(Location base) {
        // +1 on the west side, where the screen faces east; -1 on the east side, facing west.
        int d = base.getBlockX() < 0 ? 1 : -1;
        int wall = d > 0 ? -NeonGenerator.PLAZA - 1 : NeonGenerator.PLAZA;
        int front = wall + d;
        int z0 = base.getBlockZ() - 4;
        int z1 = base.getBlockZ() + 3;
        int y0 = G + 1;
        int y1 = G + 5;
        Material low = d > 0 ? Material.CYAN_STAINED_GLASS : Material.MAGENTA_STAINED_GLASS;
        Material high = d > 0 ? Material.MAGENTA_STAINED_GLASS : Material.CYAN_STAINED_GLASS;
        fill(wall, G, z0 - 2, wall, y1 + 2, z1 + 2, Material.BLACK_CONCRETE);
        fill(front, G, z0 - 1, front, y1 + 1, z1 + 1, Material.AIR);
        // The frame, a block proud of the wall: dark stone, a coloured strip under the screen and
        // another over it, lit from in front.
        for (int z = z0 - 1; z <= z1 + 1; z++) {
            set(front, y0 - 1, z, Material.POLISHED_BLACKSTONE);
            set(front, y1 + 1, z, Material.POLISHED_BLACKSTONE);
        }
        for (int y = y0; y <= y1; y++) {
            set(front, y, z0 - 1, Material.POLISHED_BLACKSTONE);
            set(front, y, z1 + 1, Material.POLISHED_BLACKSTONE);
        }
        for (int z = z0; z <= z1; z++) {
            set(front, y0 - 1, z, low);
            set(front, y1 + 1, z, high);
            glow(front + d, y0 - 1, z, 10);
            glow(front + d, y1 + 1, z, 10);
        }
        for (int[] c : new int[][] {{y0 - 1, z0 - 1}, {y0 - 1, z1 + 1}, {y1 + 1, z0 - 1}, {y1 + 1, z1 + 1}}) {
            set(front, c[0], c[1], Material.SEA_LANTERN);
        }
        // A canopy over it all, so the frame reads as a shop front and not a hole in the wall.
        for (int z = z0 - 3; z <= z1 + 3; z++) {
            set(front, y1 + 2, z, Material.POLISHED_DEEPSLATE_SLAB);
            set(front + d, y1 + 2, z, Material.POLISHED_DEEPSLATE_SLAB);
            glow(front + d, y1 + 1, z, 8);
        }
        // Two cabinets either side, dark with a lit screen and a button.
        BlockFace out = d > 0 ? BlockFace.EAST : BlockFace.WEST;
        for (int z : new int[] {z0 - 3, z1 + 3}) {
            set(front, G, z, Material.BLACK_CONCRETE);
            set(front, G + 1, z, Material.BLACK_CONCRETE);
            set(front + d, G + 1, z, facing(Material.STONE_BUTTON, out));
            set(front, G + 2, z, z < z0 ? high : low);
            set(front, G + 3, z, Material.SEA_LANTERN);
            glow(front + d, G + 2, z, 9);
        }
        // Stools in two rows facing the screen, with room between them to walk up to it, and
        // clear of the light poles at the square's corners.
        for (int x : new int[] {front + 4 * d, front + 7 * d}) {
            for (int z = z0; z <= z1; z += 2) {
                set(x, G, z, Material.POLISHED_BLACKSTONE_WALL);
                set(x, G + 1, z, facing(Material.DARK_OAK_TRAPDOOR, out));
            }
        }
    }

    // --- The streets out ----------------------------------------------------------------------------

    /**
     * Where the district ends for a visitor: a street off the square shut a block past the base,
     * so nobody wanders the city's endless grid. The base is on the street, on the row of the
     * wall; {@code front} is the way back to the square. An invisible wall fills the row across
     * the whole street, sidewalks and all, and higher than anyone could climb; behind it stands a
     * striped barricade on legs with lanterns on it and a little of the repair work beyond. The
     * tape screen hangs just in front of the invisible wall, on the square's side.
     */
    void roadblock(Location base, BlockFace front) {
        BlockFace back = front.getOppositeFace();
        boolean alongX = front == BlockFace.NORTH || front == BlockFace.SOUTH;
        int bx = base.getBlockX();
        int bz = base.getBlockZ();
        // The street runs across the row: its first block, from the grid it lies on.
        int across = alongX ? bx : bz;
        int first = across - NeonGenerator.grid(across);
        for (int a = 0; a < NeonGenerator.STREET; a++) {
            for (int y = G; y < G + 24; y++) {
                fillAir(cell(alongX, bx, bz, back, first + a, 0), y, Material.BARRIER);
            }
            // The barricade: a beam striped orange and white, two blocks at a time, on four legs.
            int[] at = cell(alongX, bx, bz, back, first + a, 1);
            boolean leg = a == 0 || a == 4 || a == 9 || a == 13;
            set(at[0], G, at[1], leg ? Material.POLISHED_BLACKSTONE_WALL : Material.AIR);
            set(at[0], G + 1, at[1], (a / 2) % 2 == 0 ? Material.ORANGE_CONCRETE : Material.WHITE_CONCRETE);
            set(at[0], G + 2, at[1], leg ? Material.LANTERN : Material.AIR);
            int[] behind = cell(alongX, bx, bz, back, first + a, 2);
            if (a % 3 == 1) {
                glow(behind[0], G + 1, behind[1], 11);
            }
        }
        // The work it is shut for: a scaffold up a facade and a stack of pipes and blocks.
        for (int y = G; y < G + 4; y++) {
            int[] s = cell(alongX, bx, bz, back, first + 10, 4);
            set(s[0], y, s[1], Material.SCAFFOLDING);
            int[] t = cell(alongX, bx, bz, back, first + 11, 4);
            set(t[0], y, t[1], Material.SCAFFOLDING);
        }
        int[] pipe = cell(alongX, bx, bz, back, first + 2, 3);
        set(pipe[0], G, pipe[1], axis(Material.STRIPPED_WARPED_STEM, alongX));
        int[] pipe2 = cell(alongX, bx, bz, back, first + 3, 3);
        set(pipe2[0], G, pipe2[1], axis(Material.STRIPPED_WARPED_STEM, alongX));
        int[] crate = cell(alongX, bx, bz, back, first + 2, 4);
        set(crate[0], G, crate[1], Material.ORANGE_CONCRETE);
        BlockData candle = Material.ORANGE_CANDLE.createBlockData();
        ((Lightable) candle).setLit(true);
        set(crate[0], G + 1, crate[1], candle);
        int[] crate2 = cell(alongX, bx, bz, back, first + 3, 5);
        set(crate2[0], G, crate2[1], Material.POLISHED_DEEPSLATE);
    }

    /** The x and z of the block {@code a} along the row and {@code depth} past it, away from the square. */
    private static int[] cell(boolean alongX, int bx, int bz, BlockFace back, int a, int depth) {
        return alongX
                ? new int[] {a, bz + back.getModZ() * depth}
                : new int[] {bx + back.getModX() * depth, a};
    }

    private void fillAir(int[] at, int y, Material material) {
        if (world.getBlockAt(at[0], y, at[1]).isEmpty()) {
            set(at[0], y, at[1], material);
        }
    }

    /** A log-like block lying across the street, so the pipes lie along the barricade. */
    private static BlockData axis(Material material, boolean alongX) {
        BlockData data = material.createBlockData();
        if (data instanceof org.bukkit.block.data.Orientable o) {
            o.setAxis(alongX ? org.bukkit.Axis.X : org.bukkit.Axis.Z);
        }
        return data;
    }

    /**
     * A billboard on the north facade of the square: a dark backing where the windows were, so
     * nothing of the building shows round the screen, and a frame standing a block proud of the
     * wall with lit corners. The screen itself is placed just in front of the backing, inside the
     * frame; x0..x1 and y0..y1 are the blocks it covers.
     */
    private void billboard(int x0, int y0, int x1, int y1, Material trim) {
        int wall = -NeonGenerator.PLAZA - 1;
        int front = wall + 1;
        fill(x0 - 1, y0 - 1, wall, x1 + 1, y1 + 1, wall, Material.BLACK_CONCRETE);
        fill(x0, y0, front, x1, y1, front, Material.AIR);
        for (int x = x0 - 1; x <= x1 + 1; x++) {
            set(x, y0 - 1, front, Material.POLISHED_BLACKSTONE);
            set(x, y1 + 1, front, Material.POLISHED_BLACKSTONE);
        }
        for (int y = y0; y <= y1; y++) {
            set(x0 - 1, y, front, Material.POLISHED_BLACKSTONE);
            set(x1 + 1, y, front, Material.POLISHED_BLACKSTONE);
        }
        // A strip of coloured glass along the top and bottom edges, lit from in front.
        for (int x = x0; x <= x1; x++) {
            set(x, y0 - 1, front, trim);
            set(x, y1 + 1, front, trim);
            glow(x, y0 - 1, front + 1, 9);
            glow(x, y1 + 1, front + 1, 9);
        }
        for (int[] c : new int[][] {{x0 - 1, y0 - 1}, {x1 + 1, y0 - 1}, {x0 - 1, y1 + 1}, {x1 + 1, y1 + 1}}) {
            set(c[0], c[1], front, Material.SEA_LANTERN);
        }
        // Brackets under the frame, as if it were bolted on.
        set(x0 + 1, y0 - 2, front, Material.POLISHED_BLACKSTONE_WALL);
        set(x1 - 1, y0 - 2, front, Material.POLISHED_BLACKSTONE_WALL);
    }
}
