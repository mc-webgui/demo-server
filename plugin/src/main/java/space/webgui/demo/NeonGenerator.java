package space.webgui.demo;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;
import org.bukkit.Material;
import org.bukkit.block.Biome;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Levelled;
import org.bukkit.generator.BiomeProvider;
import org.bukkit.generator.ChunkGenerator;
import org.bukkit.generator.WorldInfo;

/**
 * The neon district: a city that goes on in every direction, made up as the chunks are asked
 * for. Streets run on a grid; between them each block of land is split into towers of its own
 * height and look. The four blocks around the crossing at the origin are kept low and plain
 * where they face the square, which is left empty for the plugin to build the journey's places
 * into.
 *
 * <p>Everything here is a function of the coordinates, so a chunk comes out the same however
 * often and in whatever order it is made, and a building's facade can be worked out from either
 * side of a chunk border.
 */
final class NeonGenerator extends ChunkGenerator {

    /** Where feet stand on the street; the street's top block is one below. */
    static final int GROUND = 64;
    /** Streets repeat every this many blocks, both ways. */
    static final int PERIOD = 64;
    /** Streets are this wide: a sidewalk, the road and another sidewalk. */
    static final int STREET = 14;
    static final int SIDEWALK = 3;
    /** The square around the crossing at the origin: no building within this of it. */
    static final int PLAZA = 24;
    private static final int TOP = 300;

    private final Biome biome;

    NeonGenerator(Biome biome) {
        this.biome = biome;
    }

    // --- The plan of the city --------------------------------------------------------------------

    /** A building: its footprint, how tall it is and what it looks like. */
    record Building(int x0, int z0, int x1, int z1, int height, Style style, long seed) {

        boolean contains(int x, int z) {
            return x >= x0 && x <= x1 && z >= z0 && z <= z1 && !inPlaza(x, z);
        }
    }

    /** How a building looks. */
    record Style(Material frame, Material band, Material[] glass, Material lamp, Material neon, double lit,
                 boolean neonCorners, boolean neonCrown) {
    }

    private static final Material[] NEON = {
        Material.MAGENTA_CONCRETE, Material.CYAN_CONCRETE, Material.PINK_CONCRETE, Material.LIGHT_BLUE_CONCRETE,
        Material.PURPLE_CONCRETE, Material.LIME_CONCRETE, Material.ORANGE_CONCRETE, Material.RED_CONCRETE,
    };
    private static final Material[] FRAMES = {
        Material.BLACK_CONCRETE, Material.GRAY_CONCRETE, Material.POLISHED_DEEPSLATE, Material.POLISHED_BLACKSTONE,
        Material.DEEPSLATE_TILES, Material.CYAN_TERRACOTTA, Material.GRAY_TERRACOTTA, Material.BLACK_TERRACOTTA,
        Material.POLISHED_BLACKSTONE_BRICKS, Material.SMOOTH_BASALT,
    };
    private static final Material[] BANDS = {
        Material.BLACK_CONCRETE, Material.GRAY_CONCRETE, Material.POLISHED_BASALT, Material.DEEPSLATE_BRICKS,
        Material.POLISHED_ANDESITE, Material.LIGHT_GRAY_CONCRETE,
    };
    private static final Material[][] GLASS = {
        {Material.LIGHT_BLUE_STAINED_GLASS, Material.CYAN_STAINED_GLASS, Material.WHITE_STAINED_GLASS},
        {Material.MAGENTA_STAINED_GLASS, Material.PINK_STAINED_GLASS, Material.PURPLE_STAINED_GLASS},
        {Material.YELLOW_STAINED_GLASS, Material.ORANGE_STAINED_GLASS, Material.WHITE_STAINED_GLASS},
        {Material.CYAN_STAINED_GLASS, Material.MAGENTA_STAINED_GLASS, Material.LIGHT_BLUE_STAINED_GLASS},
        {Material.LIME_STAINED_GLASS, Material.CYAN_STAINED_GLASS, Material.WHITE_STAINED_GLASS},
    };
    private static final Material[] LAMPS = {
        Material.SEA_LANTERN, Material.OCHRE_FROGLIGHT, Material.PEARLESCENT_FROGLIGHT, Material.SHROOMLIGHT,
    };

    /** The four blocks of land around the square: kept as one building each, low where it meets it. */
    private static final int[][] SQUARE_HEIGHTS = {{46, 62}, {38, 54}};

    private final Map<Long, List<Building>> lots = new ConcurrentHashMap<>();

    static boolean inPlaza(int x, int z) {
        return Math.abs(x + 0.5) <= PLAZA && Math.abs(z + 0.5) <= PLAZA;
    }

    /** Where along the grid a coordinate is: 0 to PERIOD-1, the street taking the first STREET. */
    static int grid(int v) {
        return Math.floorMod(v + STREET / 2, PERIOD);
    }

    static boolean isStreet(int x, int z) {
        return grid(x) < STREET || grid(z) < STREET;
    }

    private static int lotOf(int v) {
        return Math.floorDiv(v + STREET / 2, PERIOD);
    }

    /** The buildings on the block of land a column is on. */
    List<Building> lot(int lx, int lz) {
        long key = ((long) lx << 32) ^ (lz & 0xffffffffL);
        List<Building> cached = lots.get(key);
        if (cached != null) {
            return cached;
        }
        if (lots.size() > 4096) {
            lots.clear();
        }
        List<Building> buildings = plan(lx, lz);
        lots.put(key, buildings);
        return buildings;
    }

    private List<Building> plan(int lx, int lz) {
        int x0 = lx * PERIOD - STREET / 2 + STREET;
        int z0 = lz * PERIOD - STREET / 2 + STREET;
        int x1 = x0 + PERIOD - STREET - 1;
        int z1 = z0 + PERIOD - STREET - 1;
        Random random = new Random(hash(lx, 7, lz));
        List<Building> out = new ArrayList<>();
        if ((lx == 0 || lx == -1) && (lz == 0 || lz == -1)) {
            int height = SQUARE_HEIGHTS[lx + 1][lz + 1];
            out.add(new Building(x0, z0, x1, z1, height, style(random, true), random.nextLong()));
            return out;
        }
        split(x0, z0, x1, z1, random, out, lx, lz);
        return out;
    }

    /** Cuts a block of land into buildings with three-wide alleys between them. */
    private void split(int x0, int z0, int x1, int z1, Random random, List<Building> out, int lx, int lz) {
        int w = x1 - x0 + 1;
        int d = z1 - z0 + 1;
        if ((w <= 26 && d <= 26) || (w < 14 || d < 14)) {
            double far = Math.hypot(lx * PERIOD, lz * PERIOD);
            int height;
            if (random.nextDouble() < 0.06 && far > 120) {
                height = 180 + random.nextInt(90);
            } else if (far < 100) {
                height = 24 + random.nextInt(40);
            } else if (far < 220) {
                height = 40 + random.nextInt(80);
            } else {
                height = 60 + random.nextInt(120);
            }
            height = Math.min(height, TOP - GROUND - 4);
            out.add(new Building(x0, z0, x1, z1, height, style(random, false), random.nextLong()));
            return;
        }
        boolean alongX = w > d || (w == d && random.nextBoolean());
        if (alongX) {
            int cut = x0 + (int) (w * (0.4 + random.nextDouble() * 0.2));
            split(x0, z0, cut - 2, z1, random, out, lx, lz);
            split(cut + 2, z0, x1, z1, random, out, lx, lz);
        } else {
            int cut = z0 + (int) (d * (0.4 + random.nextDouble() * 0.2));
            split(x0, z0, x1, cut - 2, random, out, lx, lz);
            split(x0, cut + 2, x1, z1, random, out, lx, lz);
        }
    }

    private static Style style(Random random, boolean square) {
        Material frame = FRAMES[random.nextInt(FRAMES.length)];
        Material band = BANDS[random.nextInt(BANDS.length)];
        Material[] glass = GLASS[random.nextInt(GLASS.length)];
        Material lamp = LAMPS[random.nextInt(LAMPS.length)];
        Material neon = NEON[random.nextInt(NEON.length)];
        double lit = 0.25 + random.nextDouble() * 0.35;
        boolean corners = !square && random.nextDouble() < 0.45;
        boolean crown = random.nextDouble() < 0.55;
        return new Style(frame, band, glass, lamp, neon, lit, corners, crown);
    }

    /** The building a column belongs to, or null for a street, an alley or the square. */
    Building buildingAt(int x, int z) {
        if (isStreet(x, z) || inPlaza(x, z)) {
            return null;
        }
        for (Building b : lot(lotOf(x), lotOf(z))) {
            if (b.contains(x, z)) {
                return b;
            }
        }
        return null;
    }

    static long hash(long a, long b, long c) {
        long h = a * 0x9E3779B97F4A7C15L ^ b * 0xC2B2AE3D27D4EB4FL ^ c * 0x165667B19E3779F9L;
        h ^= h >>> 29;
        h *= 0xBF58476D1CE4E5B9L;
        h ^= h >>> 32;
        return h;
    }

    private static double unit(long a, long b, long c) {
        return (hash(a, b, c) >>> 11) / (double) (1L << 53);
    }

    // --- What stands at a spot -------------------------------------------------------------------

    private static final int[][] SIDES = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    /** Whether a building's column at (x, z) is on its outside. */
    private boolean facade(Building b, int x, int z) {
        for (int[] s : SIDES) {
            if (!b.contains(x + s[0], z + s[1])) {
                return true;
            }
        }
        return false;
    }

    private boolean corner(Building b, int x, int z) {
        boolean ex = !b.contains(x + 1, z) || !b.contains(x - 1, z);
        boolean ez = !b.contains(x, z + 1) || !b.contains(x, z - 1);
        return ex && ez;
    }

    /** Whether a facade column at (x, z) faces a street (not an alley or the square). */
    private boolean facesStreet(Building b, int x, int z) {
        for (int[] s : SIDES) {
            int nx = x + s[0];
            int nz = z + s[1];
            if (!b.contains(nx, nz) && (isStreet(nx, nz) || inPlaza(nx, nz))) {
                return true;
            }
        }
        return false;
    }

    /** What the outside of a building is at height y: what to show, and whether it is lit from behind. */
    private Material facadeBlock(Building b, int x, int y, int z) {
        int up = y - GROUND;
        Style s = b.style;
        int top = GROUND + b.height;
        if (y >= top) {
            return s.frame;
        }
        boolean corner = corner(b, x, z);
        if (corner && s.neonCorners && up >= 4) {
            return s.neon;
        }
        if (s.neonCrown && y >= top - 3 && y < top - 1) {
            return s.neon;
        }
        if (up < 4) {
            if (!facesStreet(b, x, z)) {
                return up == 3 ? s.band : s.frame;
            }
            if (up == 3) {
                return s.neon;
            }
            // Shop fronts: lit glass with a door now and then.
            long along = (long) x * 31 + z;
            if (Math.floorMod(along + b.seed, 11) == 0 && up < 2) {
                return Material.AIR;
            }
            return corner ? s.frame : s.glass[0];
        }
        int floor = (up - 4) / 3;
        int row = (up - 4) % 3;
        if (row == 0) {
            return s.band;
        }
        int along = Math.floorMod(x + z, 4);
        if (corner || along == 0) {
            return s.frame;
        }
        boolean lit = unit(b.seed + floor, x, z) < s.lit;
        Material[] g = s.glass;
        return lit ? g[(int) Math.floorMod(b.seed + floor + x + z, g.length)] : Material.GRAY_STAINED_GLASS;
    }

    private static boolean isGlass(Material m) {
        return m.name().endsWith("_STAINED_GLASS");
    }

    private static boolean isNeon(Material m) {
        for (Material n : NEON) {
            if (n == m) {
                return true;
            }
        }
        return false;
    }

    // --- Making a chunk --------------------------------------------------------------------------

    @Override
    public void generateNoise(WorldInfo info, Random random, int cx, int cz, ChunkData data) {
        BlockData light = light(15);
        BlockData dimLight = light(11);
        for (int dx = 0; dx < 16; dx++) {
            for (int dz = 0; dz < 16; dz++) {
                int x = cx * 16 + dx;
                int z = cz * 16 + dz;
                data.setRegion(dx, GROUND - 6, dz, dx + 1, GROUND - 1, dz + 1, Material.DEEPSLATE);
                Building b = buildingAt(x, z);
                if (b == null) {
                    ground(data, dx, dz, x, z, light);
                    glowFromNeighbours(data, dx, dz, x, z, light, dimLight);
                    continue;
                }
                data.setBlock(dx, GROUND - 1, dz, b.style.frame);
                int top = GROUND + b.height;
                if (!facade(b, x, z)) {
                    data.setRegion(dx, GROUND, dz, dx + 1, top, dz + 1, Material.BLACK_CONCRETE);
                    // Lamps behind the lit windows of the facade next to this column.
                    for (int[] s : SIDES) {
                        int nx = x + s[0];
                        int nz = z + s[1];
                        if (!b.contains(nx, nz) || !facade(b, nx, nz)) {
                            continue;
                        }
                        for (int y = GROUND; y < top; y++) {
                            Material front = facadeBlock(b, nx, y, nz);
                            if (isGlass(front) && front != Material.GRAY_STAINED_GLASS) {
                                data.setBlock(dx, y, dz, b.style.lamp);
                            }
                        }
                    }
                    roof(data, dx, dz, x, z, b, top);
                    continue;
                }
                for (int y = GROUND; y < top; y++) {
                    data.setBlock(dx, y, dz, facadeBlock(b, x, y, z));
                }
                // A parapet round the roof.
                data.setBlock(dx, top, dz, b.style.frame);
            }
        }
    }

    private static BlockData light(int level) {
        BlockData data = Material.LIGHT.createBlockData();
        ((Levelled) data).setLevel(level);
        return data;
    }

    /** A street, sidewalk or the square, with its markings and lamps. */
    private void ground(ChunkData data, int dx, int dz, int x, int z, BlockData light) {
        if (inPlaza(x, z)) {
            boolean ring = (Math.abs(x + 0.5) > PLAZA - 2 || Math.abs(z + 0.5) > PLAZA - 2);
            boolean tile = Math.floorMod(x, 4) == 0 || Math.floorMod(z, 4) == 0;
            data.setBlock(dx, GROUND - 1, dz, ring ? Material.POLISHED_BLACKSTONE
                    : tile ? Material.POLISHED_DEEPSLATE : Material.DEEPSLATE_TILES);
            return;
        }
        int gx = grid(x);
        int gz = grid(z);
        boolean streetX = gx < STREET;
        boolean streetZ = gz < STREET;
        boolean crossing = streetX && streetZ;
        // Across the street: 0 at one curb. Along it: how far down the street.
        int across = streetX ? gx : gz;
        int along = streetX ? z : x;
        boolean sidewalk = !crossing && (across < SIDEWALK || across >= STREET - SIDEWALK);
        if (crossing) {
            boolean stripe = (gx < 2 || gx >= STREET - 2 || gz < 2 || gz >= STREET - 2)
                    && Math.floorMod(gx < 2 || gx >= STREET - 2 ? z : x, 2) == 0;
            data.setBlock(dx, GROUND - 1, dz, stripe ? Material.WHITE_CONCRETE : Material.BLACK_CONCRETE);
            return;
        }
        if (sidewalk) {
            boolean curb = across == SIDEWALK - 1 || across == STREET - SIDEWALK;
            data.setBlock(dx, GROUND - 1, dz, curb ? Material.SMOOTH_STONE : Material.GRAY_CONCRETE);
            // Lamp posts along the curb.
            if (curb && Math.floorMod(along, 16) == 8) {
                for (int y = GROUND; y < GROUND + 4; y++) {
                    data.setBlock(dx, y, dz, Material.POLISHED_BLACKSTONE_WALL);
                }
                boolean pink = Math.floorMod(along / 16 + across, 2) == 0;
                data.setBlock(dx, GROUND + 4, dz, pink ? Material.PEARLESCENT_FROGLIGHT : Material.SEA_LANTERN);
            }
            return;
        }
        // One thin dashed line between the lanes.
        boolean dash = across == STREET / 2 - 1 && Math.floorMod(along, 8) < 3;
        boolean edge = across == SIDEWALK || across == STREET - SIDEWALK - 1;
        Material road = dash ? Material.YELLOW_TERRACOTTA : edge ? Material.GRAY_CONCRETE_POWDER : Material.BLACK_CONCRETE;
        data.setBlock(dx, GROUND - 1, dz, road);
    }

    /**
     * Light in the air in front of neon: invisible blocks that make a band of coloured concrete
     * glow and wash the wall and the street around it with its light.
     */
    private void glowFromNeighbours(ChunkData data, int dx, int dz, int x, int z, BlockData light, BlockData dimLight) {
        int highest = -1;
        Building[] near = new Building[4];
        for (int i = 0; i < 4; i++) {
            near[i] = buildingAt(x + SIDES[i][0], z + SIDES[i][1]);
            if (near[i] != null) {
                highest = Math.max(highest, GROUND + near[i].height);
            }
        }
        if (highest < 0) {
            return;
        }
        for (int y = GROUND; y < highest; y++) {
            boolean neon = false;
            boolean glass = false;
            for (int i = 0; i < 4; i++) {
                Building b = near[i];
                if (b == null || y >= GROUND + b.height) {
                    continue;
                }
                Material m = facadeBlock(b, x + SIDES[i][0], y, z + SIDES[i][1]);
                neon |= isNeon(m);
                glass |= y < GROUND + 3 && isGlass(m);
            }
            if (neon) {
                data.setBlock(dx, y, dz, light);
            } else if (glass && y == GROUND + 1) {
                data.setBlock(dx, y, dz, dimLight);
            }
        }
    }

    /** Things on a roof: boxes of machinery, and an aerial on the tall ones. */
    private void roof(ChunkData data, int dx, int dz, int x, int z, Building b, int top) {
        long h = hash(b.seed, x, z);
        int cx = (b.x0 + b.x1) / 2;
        int cz = (b.z0 + b.z1) / 2;
        if (x == cx && z == cz && b.height > 70) {
            int mast = 6 + (int) Math.floorMod(h, 10);
            for (int y = top; y < top + mast && y < TOP; y++) {
                data.setBlock(dx, y, dz, Material.LIGHTNING_ROD);
            }
            data.setBlock(dx, Math.min(top + mast, TOP), dz, Material.REDSTONE_TORCH);
            return;
        }
        if (Math.floorMod(h, 23) == 0) {
            data.setBlock(dx, top, dz, Material.LIGHT_GRAY_CONCRETE);
            data.setBlock(dx, top + 1, dz, Material.IRON_TRAPDOOR);
        } else if (Math.floorMod(h, 37) == 0) {
            data.setBlock(dx, top, dz, Material.END_ROD);
        }
    }

    @Override
    public BiomeProvider getDefaultBiomeProvider(WorldInfo info) {
        return new BiomeProvider() {
            @Override
            public Biome getBiome(WorldInfo worldInfo, int x, int y, int z) {
                return biome;
            }

            @Override
            public List<Biome> getBiomes(WorldInfo worldInfo) {
                return List.of(biome);
            }
        };
    }

    @Override
    public boolean shouldGenerateNoise() {
        return false;
    }

    @Override
    public boolean shouldGenerateSurface() {
        return false;
    }

    @Override
    public boolean shouldGenerateCaves() {
        return false;
    }

    @Override
    public boolean shouldGenerateDecorations() {
        return false;
    }

    @Override
    public boolean shouldGenerateMobs() {
        return false;
    }

    @Override
    public boolean shouldGenerateStructures() {
        return false;
    }
}
