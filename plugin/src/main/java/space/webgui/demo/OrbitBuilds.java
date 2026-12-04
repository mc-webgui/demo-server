package space.webgui.demo;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.data.BlockData;

/**
 * Halcyon, the station at the top of the space elevator, built once into empty space.
 *
 * <p>One long corridor, the spine, runs west to east. At its west end is the dock, where the
 * elevator's capsule comes up its tether; in the middle is the hub, where Iris, the station's
 * mind, floats over her projector; off the hub to the north is the cryo bay with its row of
 * sleeper pods; and at the east end is the observation deck, all glass on the planet's side.
 * Solar wings stand out from the spine either side.
 *
 * <p>{@code base} is the middle of the hub's floor, where a player's feet are; everything else is
 * placed from there. The floor is one block below.
 */
final class OrbitBuilds {

    private static final Material FLOOR = Material.LIGHT_GRAY_CONCRETE;
    private static final Material WALL = Material.WHITE_CONCRETE;
    private static final Material CEILING = Material.SMOOTH_QUARTZ;
    private static final Material RIB = Material.LIGHT_GRAY_CONCRETE;
    private static final Material WINDOW = Material.GLASS;
    private static final Material LAMP = Material.SEA_LANTERN;
    private static final Material ACCENT = Material.CYAN_CONCRETE;

    private final World world;
    private int ox;
    private int oy;
    private int oz;

    OrbitBuilds(World world) {
        this.world = world;
    }

    private void set(int x, int y, int z, Material material) {
        world.getBlockAt(ox + x, oy + y, oz + z).setType(material, false);
    }

    private void set(int x, int y, int z, BlockData data) {
        world.getBlockAt(ox + x, oy + y, oz + z).setBlockData(data, false);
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

    /**
     * A closed box of rooms: the floor at {@code y0}, the ceiling at {@code y1}, walls on the four
     * outer faces and air inside. Coordinates are the outer corners.
     */
    private void shell(int x0, int y0, int z0, int x1, int y1, int z1) {
        fill(x0, y0, z0, x1, y0, z1, FLOOR);
        fill(x0, y1, z0, x1, y1, z1, CEILING);
        fill(x0, y0 + 1, z0, x1, y1 - 1, z0, WALL);
        fill(x0, y0 + 1, z1, x1, y1 - 1, z1, WALL);
        fill(x0, y0 + 1, z0, x0, y1 - 1, z1, WALL);
        fill(x1, y0 + 1, z0, x1, y1 - 1, z1, WALL);
        fill(x0 + 1, y0 + 1, z0 + 1, x1 - 1, y1 - 1, z1 - 1, Material.AIR);
    }

    /** Lamps in a ceiling every {@code step} blocks along x, on the line {@code z}. */
    private void lampsAlongX(int x0, int x1, int y, int z, int step) {
        for (int x = x0; x <= x1; x += step) {
            set(x, y, z, LAMP);
        }
    }

    void station(Location base) {
        ox = base.getBlockX();
        oy = base.getBlockY() - 1;
        oz = base.getBlockZ();
        // y 0 below is the floor; feet stand at 1.
        spine();
        cryoCorridor();
        dock();
        hub();
        cryoBay();
        deck();
        wings();
        tether();
    }

    // --- The spine --------------------------------------------------------------------------------

    private void spine() {
        shell(-31, 0, -3, 30, 5, 3);
        for (int x = -30; x <= 29; x++) {
            boolean rib = Math.floorMod(x, 6) == 0;
            for (int side : new int[] {-3, 3}) {
                set(x, 2, side, rib ? RIB : WINDOW);
                set(x, 3, side, rib ? RIB : WINDOW);
                if (rib) {
                    set(x, 1, side, RIB);
                    set(x, 4, side, RIB);
                }
            }
            if (rib) {
                set(x, 5, -2, RIB);
                set(x, 5, 2, RIB);
            }
            // A line down the middle of the floor, lit every few steps.
            set(x, 0, 0, Math.floorMod(x, 4) == 0 ? LAMP : Material.LIGHT_BLUE_CONCRETE);
            set(x, 0, -2, Material.GRAY_CONCRETE);
            set(x, 0, 2, Material.GRAY_CONCRETE);
        }
        lampsAlongX(-28, 28, 5, 0, 4);
    }

    // --- The dock ---------------------------------------------------------------------------------

    private void dock() {
        shell(-43, 0, -6, -31, 9, 6);
        // Out into the spine.
        fill(-31, 1, -2, -31, 4, 2, Material.AIR);
        // A long window on the far wall, out to the stars.
        fill(-43, 2, -4, -43, 7, 4, WINDOW);
        for (int z = -4; z <= 4; z += 4) {
            fill(-43, 1, z, -43, 8, z, RIB);
        }
        // Ribs up the side walls.
        for (int x = -41; x <= -33; x += 4) {
            fill(x, 1, -6, x, 8, -6, RIB);
            fill(x, 1, 6, x, 8, 6, RIB);
            set(x, 9, 0, LAMP);
            set(x, 9, -4, LAMP);
            set(x, 9, 4, LAMP);
        }
        // The landing pad: where the capsule stops, lit from inside the floor.
        for (int dx = -2; dx <= 2; dx++) {
            for (int dz = -2; dz <= 2; dz++) {
                int ring = Math.max(Math.abs(dx), Math.abs(dz));
                set(-39 + dx, 0, dz, ring == 0 ? LAMP : ring == 1 ? Material.LIGHT_BLUE_STAINED_GLASS
                        : Material.CYAN_TERRACOTTA);
            }
        }
        // The clamps that hold the capsule: four posts with a light on each.
        for (int[] c : new int[][] {{-42, -3}, {-36, -3}, {-42, 3}, {-36, 3}}) {
            fill(c[0], 1, c[1], c[0], 3, c[1], Material.POLISHED_DEEPSLATE_WALL);
            set(c[0], 4, c[1], Material.END_ROD);
        }
        // A band of colour round the room, so it reads as a place to arrive.
        for (int x = -42; x <= -32; x++) {
            set(x, 7, -6, ACCENT);
            set(x, 7, 6, ACCENT);
        }
    }

    // --- The hub ----------------------------------------------------------------------------------

    private void hub() {
        shell(-8, 0, -8, 8, 9, 8);
        // Doors: the spine through east and west, the corridor to the cryo bay north.
        fill(-8, 1, -2, -8, 4, 2, Material.AIR);
        fill(8, 1, -2, 8, 4, 2, Material.AIR);
        fill(-2, 1, -8, 2, 4, -8, Material.AIR);
        // A glass dome over the middle, ringed by lamps.
        for (int dx = -7; dx <= 7; dx++) {
            for (int dz = -7; dz <= 7; dz++) {
                int ring = Math.max(Math.abs(dx), Math.abs(dz));
                if (ring <= 4) {
                    set(dx, 9, dz, WINDOW);
                } else if (ring == 5 && (dx + dz) % 2 == 0) {
                    set(dx, 9, dz, LAMP);
                }
            }
        }
        // Windows to the south, the planet's side.
        fill(-5, 2, 8, 5, 7, 8, WINDOW);
        for (int x = -5; x <= 5; x += 5) {
            fill(x, 1, 8, x, 8, 8, RIB);
        }
        // Iris's projector: a dark plinth lit from beneath, in rings of light in the floor.
        for (int dx = -2; dx <= 2; dx++) {
            for (int dz = -2; dz <= 2; dz++) {
                int ring = Math.max(Math.abs(dx), Math.abs(dz));
                set(dx, 0, dz, ring == 0 ? LAMP : ring == 1 ? Material.CYAN_STAINED_GLASS : Material.LIGHT_BLUE_CONCRETE);
            }
        }
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                if (dx != 0 || dz != 0) {
                    set(dx, 0, dz, (dx + dz) % 2 == 0 ? LAMP : Material.CYAN_STAINED_GLASS);
                }
            }
        }
        set(0, 1, 0, Material.BEACON);
        // Greenery: moss and flowering azaleas in the corners, the only living things aboard.
        for (int[] c : new int[][] {{-6, -6}, {6, -6}, {-6, 6}, {6, 6}}) {
            set(c[0], 0, c[1], Material.MOSS_BLOCK);
            set(c[0], 1, c[1], Material.FLOWERING_AZALEA);
            int sx = Integer.signum(c[0]);
            int sz = Integer.signum(c[1]);
            set(c[0] - sx, 0, c[1], Material.MOSS_BLOCK);
            set(c[0], 0, c[1] - sz, Material.MOSS_BLOCK);
            set(c[0] - sx, 1, c[1], Material.MOSS_CARPET);
            set(c[0], 1, c[1] - sz, Material.AZALEA);
        }
        // A band of colour round the walls.
        for (int d = -7; d <= 7; d++) {
            if (Math.abs(d) > 2) {
                set(d, 6, -8, ACCENT);
                set(-8, 6, d, ACCENT);
                set(8, 6, d, ACCENT);
            }
            if (Math.abs(d) > 5) {
                set(d, 6, 8, ACCENT);
            }
        }
        // Aerials on the roof.
        for (int[] c : new int[][] {{-7, -7}, {7, 7}}) {
            fill(c[0], 10, c[1], c[0], 15, c[1], Material.IRON_BARS);
            set(c[0], 16, c[1], Material.END_ROD);
        }
        fill(7, 10, -7, 7, 11, -7, Material.IRON_BLOCK);
        set(7, 12, -7, Material.DAYLIGHT_DETECTOR);
    }

    // --- The cryo bay -----------------------------------------------------------------------------

    private void cryoCorridor() {
        shell(-3, 0, -15, 3, 5, -8);
        for (int z = -14; z <= -9; z++) {
            set(0, 0, z, Math.floorMod(z, 3) == 0 ? LAMP : Material.LIGHT_BLUE_CONCRETE);
            set(-3, 2, z, WINDOW);
            set(3, 2, z, WINDOW);
            set(-3, 3, z, WINDOW);
            set(3, 3, z, WINDOW);
        }
        set(0, 5, -11, LAMP);
    }

    private void cryoBay() {
        shell(-7, 0, -25, 7, 6, -15);
        // The door from the corridor: narrower and lower, like a hatch.
        fill(-1, 1, -15, 1, 3, -15, Material.AIR);
        // A cold floor and lamps.
        fill(-6, 0, -24, 6, 0, -16, Material.LIGHT_BLUE_TERRACOTTA);
        fill(-1, 0, -22, 1, 0, -16, Material.WHITE_CONCRETE);
        for (int x = -4; x <= 4; x += 4) {
            set(x, 6, -19, LAMP);
        }
        // The pods along the north wall: each a frosted niche behind glass, the middle one open.
        for (int x = -6; x <= 6; x++) {
            boolean pod = Math.floorMod(x, 2) == 0;
            set(x, 0, -23, pod ? Material.PACKED_ICE : Material.LIGHT_GRAY_CONCRETE);
            if (pod) {
                set(x, 1, -24, Material.BLUE_ICE);
                set(x, 2, -24, Material.BLUE_ICE);
                set(x, 1, -23, Material.AIR);
                set(x, 2, -23, Material.AIR);
                set(x, 3, -23, LAMP);
                if (x != 0) {
                    set(x, 1, -22, Material.LIGHT_BLUE_STAINED_GLASS);
                    set(x, 2, -22, Material.LIGHT_BLUE_STAINED_GLASS);
                }
            } else {
                fill(x, 1, -23, x, 3, -23, Material.QUARTZ_PILLAR);
                set(x, 1, -22, Material.QUARTZ_PILLAR);
                set(x, 2, -22, Material.QUARTZ_PILLAR);
            }
            set(x, 3, -22, Material.SMOOTH_QUARTZ);
            set(x, 4, -22, ACCENT);
        }
        // The open pod is marked out on the floor in front of it.
        set(0, 0, -22, Material.CYAN_STAINED_GLASS);
        set(0, 0, -21, LAMP);
        // Screens of the sleepers' vitals would be here; instead, a quiet row of frost.
        for (int x = -6; x <= 6; x++) {
            set(x, 5, -24, Material.SNOW_BLOCK);
        }
    }

    // --- The observation deck ---------------------------------------------------------------------

    private void deck() {
        shell(30, 0, -9, 45, 9, 9);
        fill(30, 1, -2, 30, 4, 2, Material.AIR);
        // The planet's side all glass, and the roof, and the floor near the glass.
        fill(31, 1, 9, 44, 8, 9, WINDOW);
        fill(31, 9, -8, 44, 9, 8, WINDOW);
        fill(31, 0, 6, 44, 0, 8, WINDOW);
        for (int x = 31; x <= 44; x += 13) {
            fill(x, 1, 9, x, 8, 9, RIB);
        }
        // Windows east too, and lamps along the back.
        fill(45, 2, -6, 45, 7, 6, WINDOW);
        for (int x = 32; x <= 44; x += 4) {
            set(x, 8, -8, LAMP);
        }
        // The console: a low desk facing the glass, with the screen standing on it.
        fill(37, 1, 5, 40, 1, 5, Material.POLISHED_DEEPSLATE);
        fill(37, 0, 5, 40, 0, 5, ACCENT);
        // Benches along the back wall, facing the planet.
        for (int x = 33; x <= 43; x++) {
            if (x != 38) {
                set(x, 1, -8, Material.SMOOTH_QUARTZ_SLAB);
            }
        }
        // A rail where the floor turns to glass.
        for (int x = 31; x <= 44; x++) {
            if (x < 37 || x > 40) {
                set(x, 0, 5, Material.LIGHT_BLUE_CONCRETE);
            }
        }
    }

    // --- Outside ----------------------------------------------------------------------------------

    /** Two pairs of solar wings off the spine, on trusses, dark blue cells in a pale frame. */
    private void wings() {
        for (int sx : new int[] {-1, 1}) {
            for (int sz : new int[] {-1, 1}) {
                int xa = sx * 13;
                int xb = sx * 27;
                // On the spine's roof, above the windows, so the view out stays clear: a truss
                // from the roof out to the panel.
                for (int d = 0; d <= 6; d++) {
                    set(sx * 20, 6, sz * d, Material.IRON_BLOCK);
                }
                for (int x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) {
                    for (int d = 7; d <= 21; d++) {
                        boolean frame = x == xa || x == xb || d == 7 || d == 21 || Math.floorMod(x, 5) == 0
                                || d % 5 == 1;
                        set(x, 6, sz * d, frame ? Material.LIGHT_GRAY_CONCRETE : Material.BLUE_STAINED_GLASS);
                    }
                }
                // A light at the tip.
                set(sx * 20, 7, sz * 21, Material.END_ROD);
            }
        }
    }

    // --- The rec room ------------------------------------------------------------------------------

    /**
     * The crew's lounge off the spine, south of it and east of the hub: a sunken room a few steps
     * down from the corridor, with the arcade's big screen on its far wall, sofas facing it and
     * windows onto space either side. It is built on its own, after the rest of the station, so a
     * station built before it gets it too. The solar wings rest on its roof.
     */
    void recRoom(Location base) {
        ox = base.getBlockX();
        oy = base.getBlockY() - 1;
        oz = base.getBlockZ();
        shell(12, -3, 3, 28, 5, 16);
        // The corridor sees in through glass, and walks in through a door in the middle.
        for (int x = 13; x <= 27; x++) {
            set(x, 2, 3, WINDOW);
            set(x, 3, 3, WINDOW);
        }
        fill(19, 1, 3, 21, 3, 3, Material.AIR);
        // A landing at the corridor's level, then three steps down to the floor.
        fill(17, -2, 4, 23, -1, 6, WALL);
        fill(17, 0, 4, 23, 0, 6, FLOOR);
        for (int x = 17; x <= 23; x++) {
            if (x < 19 || x > 21) {
                set(x, 1, 6, Material.SMOOTH_QUARTZ_SLAB);
            }
        }
        for (int z = 4; z <= 5; z++) {
            set(17, 1, z, Material.SMOOTH_QUARTZ_SLAB);
            set(23, 1, z, Material.SMOOTH_QUARTZ_SLAB);
        }
        BlockData step = Material.SMOOTH_QUARTZ_STAIRS.createBlockData("[facing=north]");
        for (int x = 19; x <= 21; x++) {
            set(x, -2, 7, WALL);
            set(x, -1, 7, step);
            set(x, -2, 8, step);
        }
        // A darker floor down here, with a cyan line leading to the screen.
        fill(13, -3, 4, 27, -3, 15, Material.GRAY_CONCRETE);
        fill(19, -3, 9, 20, -3, 14, ACCENT);
        // Windows onto space, east and west.
        for (int z = 6; z <= 14; z++) {
            boolean rib = Math.floorMod(z, 4) == 2;
            for (int y = -1; y <= 2; y++) {
                set(12, y, z, rib ? RIB : WINDOW);
                set(28, y, z, rib ? RIB : WINDOW);
            }
        }
        for (int x = 16; x <= 24; x += 4) {
            set(x, 5, 7, LAMP);
            set(x, 5, 12, LAMP);
        }
        // The screen's wall: a dark panel in a frame, lit along the bottom. The screen covers x 16
        // to 24 and, in the world, y 198 to 202.5, just in front of the panel.
        fill(15, -2, 16, 24, 4, 16, Material.GRAY_CONCRETE);
        for (int y = -2; y <= 4; y++) {
            set(15, y, 15, ACCENT);
            set(24, y, 15, ACCENT);
        }
        for (int x = 16; x <= 23; x++) {
            set(x, -2, 15, x % 2 == 0 ? LAMP : RIB);
            set(x, 4, 15, RIB);
        }
        // Sofas in two rows facing it, an aisle down the middle.
        BlockData seat = Material.SMOOTH_QUARTZ_STAIRS.createBlockData("[facing=north]");
        for (int z : new int[] {9, 12}) {
            for (int x = 14; x <= 26; x++) {
                if (x >= 19 && x <= 21) {
                    continue;
                }
                if (x == 14 || x == 18 || x == 22 || x == 26) {
                    set(x, -2, z, Material.CYAN_WOOL);
                } else {
                    set(x, -2, z, seat);
                }
            }
        }
        // Green in the corners, like the hub.
        for (int[] c : new int[][] {{13, 4}, {27, 4}, {13, 15}, {27, 15}}) {
            set(c[0], -3, c[1], Material.MOSS_BLOCK);
            set(c[0], -2, c[1], Material.FLOWERING_AZALEA);
        }
    }

    /** The elevator's tether, from under the dock down out of sight. */
    private void tether() {
        for (int y = -1; y >= -190; y--) {
            set(-39, y, 0, y % 12 == 0 ? LAMP : Material.POLISHED_BLACKSTONE);
            if (y % 12 == 0) {
                set(-38, y, 0, ACCENT);
                set(-40, y, 0, ACCENT);
                set(-39, y, 1, ACCENT);
                set(-39, y, -1, ACCENT);
            }
        }
    }
}
