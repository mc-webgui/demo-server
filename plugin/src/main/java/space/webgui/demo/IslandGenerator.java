package space.webgui.demo;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.Biome;
import org.bukkit.block.BlockFace;
import org.bukkit.block.data.Ageable;
import org.bukkit.block.data.BlockData;
import org.bukkit.block.data.Bisected;
import org.bukkit.block.data.MultipleFacing;
import org.bukkit.block.data.type.CaveVines;
import org.bukkit.block.data.type.CaveVinesPlant;
import org.bukkit.block.data.type.Farmland;
import org.bukkit.block.data.type.Speleothem;
import org.bukkit.block.data.type.Stairs;
import org.bukkit.generator.BiomeProvider;
import org.bukkit.generator.ChunkGenerator;
import org.bukkit.generator.WorldInfo;

/**
 * Lays the ground of Brightwater's island from the {@link Island plan}, chunk by chunk: grass,
 * paths with steps where they climb, the square's paving, fields of crops, the pond, and the rock
 * underneath, hanging in points with roots, vines and dripstone. All around is sky.
 */
final class IslandGenerator extends ChunkGenerator {

    private static final Material[] FLOWERS = {
        Material.DANDELION, Material.POPPY, Material.OXEYE_DAISY, Material.CORNFLOWER, Material.AZURE_BLUET,
        Material.ALLIUM, Material.LILY_OF_THE_VALLEY, Material.RED_TULIP, Material.ORANGE_TULIP,
    };

    private final Island.Noise meadow = new Island.Noise(21);
    private final Island.Noise species = new Island.Noise(22);
    private final Island.Noise strata = new Island.Noise(23);

    @Override
    public void generateNoise(WorldInfo info, Random random, int chunkX, int chunkZ, ChunkData data) {
        Island island = Island.get();
        for (int dx = 0; dx < 16; dx++) {
            for (int dz = 0; dz < 16; dz++) {
                int x = chunkX * 16 + dx;
                int z = chunkZ * 16 + dz;
                if (island.has(x, z)) {
                    column(island, data, dx, dz, x, z);
                } else {
                    vines(island, data, dx, dz, x, z);
                }
            }
        }
    }

    private void column(Island island, ChunkData data, int dx, int dz, int x, int z) {
        int top = island.top(x, z);
        int bottom = island.bottom(x, z);
        byte kind = island.kind(x, z);
        double reach = island.reach(x, z);
        int water = kind == Island.WATER ? island.depth(x, z) : 0;
        int surface = top - water;

        for (int y = bottom; y <= surface; y++) {
            data.setBlock(dx, y, dz, rock(island, x, y, z, top, surface, bottom, kind, reach));
        }
        for (int y = surface + 1; y <= top; y++) {
            data.setBlock(dx, y, dz, Material.WATER);
        }
        hanging(island, data, dx, dz, x, z, bottom, reach);
        above(island, data, dx, dz, x, z, top, kind);
    }

    /** What a block of the column is, from the top of the ground down to the bottom of the island. */
    private Material rock(Island island, int x, int y, int z, int top, int surface, int bottom, byte kind, double reach) {
        if (y == surface) {
            return switch (kind) {
                case Island.PATH -> island.stair(x, z) != null ? Material.AIR : Island.hash(x, z, 31) < 0.07 ? Material.COARSE_DIRT : Material.DIRT_PATH;
                case Island.PAVING -> paving(x, z);
                case Island.FARMLAND -> Material.FARMLAND;
                case Island.WATER -> top - surface > 1 && Island.hash(x, z, 32) < 0.3 ? Material.CLAY
                        : island.depth(x, z) == 1 && reach > 0 ? Material.GRAVEL : Material.SAND;
                case Island.SAND -> Material.SAND;
                default -> Material.GRASS_BLOCK;
            };
        }
        int below = surface - y;
        if (below <= 3 && y > bottom + 1) {
            return kind == Island.SAND && below <= 2 ? Material.SAND : Material.DIRT;
        }
        // The skin underneath: earth towards the rim, stone further in.
        if (y <= bottom + 1) {
            double h = Island.hash(x, y, z ^ 33);
            if (reach > 0.82) {
                return h < 0.4 ? Material.ROOTED_DIRT : h < 0.7 ? Material.DIRT : h < 0.85 ? Material.COARSE_DIRT : Material.STONE;
            }
            return h < 0.4 ? Material.STONE : h < 0.6 ? Material.ANDESITE : h < 0.75 ? Material.TUFF : h < 0.9 ? Material.COBBLESTONE : Material.MOSSY_COBBLESTONE;
        }
        double ore = Island.hash(x, y, z ^ 34);
        if (ore < 0.012) {
            return Material.COAL_ORE;
        }
        if (ore < 0.019) {
            return Material.IRON_ORE;
        }
        if (ore < 0.024) {
            return Material.COPPER_ORE;
        }
        if (ore < 0.0255 && y < Island.GROUND - 30) {
            return Material.GOLD_ORE;
        }
        // Layers of rock that lean and wander a little.
        int layer = Math.floorMod(y + (int) Math.round(3 * strata.at(x / 24.0, z / 24.0)), 11);
        return layer == 0 || layer == 1 ? Material.ANDESITE : layer == 6 ? Material.TUFF : layer == 8 ? Material.DIORITE : Material.STONE;
    }

    private static Material paving(int x, int z) {
        double d = Math.hypot(x + 0.5 - 0.5, z + 0.5 + 19.5);
        if (d > Island.SQUARE_RADIUS - 1) {
            return Island.hash(x, z, 35) < 0.5 ? Material.MOSSY_COBBLESTONE : Material.COBBLESTONE;
        }
        if ((int) d % 5 == 4) {
            return Material.POLISHED_ANDESITE;
        }
        double h = Island.hash(x, z, 36);
        return h < 0.6 ? Material.STONE_BRICKS : h < 0.72 ? Material.CRACKED_STONE_BRICKS : h < 0.84 ? Material.MOSSY_STONE_BRICKS : h < 0.94 ? Material.ANDESITE : Material.COBBLESTONE;
    }

    /** What hangs under the island: roots under earth, dripstone from the points, glowing vines. */
    private void hanging(Island island, ChunkData data, int dx, int dz, int x, int z, int bottom, double reach) {
        Material skin = data.getType(dx, bottom, dz);
        if (skin == Material.ROOTED_DIRT && Island.hash(x, z, 37) < 0.5) {
            data.setBlock(dx, bottom - 1, dz, Material.HANGING_ROOTS);
            return;
        }
        if (reach > 0.82) {
            return;
        }
        // The lowest point of a spike gets a dripstone tip.
        boolean lowest = true;
        for (int[] n : new int[][] {{1, 0}, {-1, 0}, {0, 1}, {0, -1}}) {
            if (island.has(x + n[0], z + n[1]) && island.bottom(x + n[0], z + n[1]) <= bottom) {
                lowest = false;
            }
        }
        if (lowest && bottom < Island.GROUND - 30) {
            data.setBlock(dx, bottom, dz, Material.DRIPSTONE_BLOCK);
            data.setBlock(dx, bottom - 1, dz, dripstone(Speleothem.Thickness.FRUSTUM));
            data.setBlock(dx, bottom - 2, dz, dripstone(Speleothem.Thickness.TIP));
            return;
        }
        double h = Island.hash(x, z, 38);
        if (h < 0.018) {
            int length = 2 + (int) (Island.hash(x, z, 39) * 6);
            for (int i = 1; i <= length; i++) {
                boolean berries = Island.hash(x, z, 40 + i) < 0.35;
                if (i == length) {
                    CaveVines tip = (CaveVines) Material.CAVE_VINES.createBlockData();
                    tip.setBerries(berries);
                    tip.setAge(25);
                    data.setBlock(dx, bottom - i, dz, tip);
                } else {
                    CaveVinesPlant plant = (CaveVinesPlant) Material.CAVE_VINES_PLANT.createBlockData();
                    plant.setBerries(berries);
                    data.setBlock(dx, bottom - i, dz, plant);
                }
            }
        } else if (h < 0.03) {
            data.setBlock(dx, bottom - 1, dz, Material.HANGING_ROOTS);
        }
    }

    private static BlockData dripstone(Speleothem.Thickness thickness) {
        Speleothem d = (Speleothem) Material.POINTED_DRIPSTONE.createBlockData();
        d.setVerticalDirection(BlockFace.DOWN);
        d.setThickness(thickness);
        return d;
    }

    /** What stands on the ground: steps, crops, reeds and lilies, grass and flowers. */
    private void above(Island island, ChunkData data, int dx, int dz, int x, int z, int top, byte kind) {
        switch (kind) {
            case Island.PATH -> {
                Island.Facing climb = island.stair(x, z);
                if (climb != null) {
                    Stairs stairs = (Stairs) (Island.hash(x, z, 41) < 0.3 ? Material.MOSSY_COBBLESTONE_STAIRS : Material.COBBLESTONE_STAIRS).createBlockData();
                    stairs.setFacing(BlockFace.valueOf(climb.name()));
                    stairs.setHalf(Bisected.Half.BOTTOM);
                    data.setBlock(dx, top, dz, stairs);
                }
            }
            case Island.FARMLAND -> {
                Farmland soil = (Farmland) Material.FARMLAND.createBlockData();
                soil.setMoisture(soil.getMaximumMoisture());
                data.setBlock(dx, top, dz, soil);
                Material plant = switch (island.crop(x, z)) {
                    case Island.CARROTS -> Material.CARROTS;
                    case Island.POTATOES -> Material.POTATOES;
                    case Island.BEETROOTS -> Material.BEETROOTS;
                    default -> Material.WHEAT;
                };
                Ageable crop = (Ageable) plant.createBlockData();
                double h = Island.hash(x, z, 42);
                crop.setAge(Math.max(0, crop.getMaximumAge() - (h < 0.15 ? 2 : h < 0.3 ? 1 : 0)));
                data.setBlock(dx, top + 1, dz, crop);
            }
            case Island.WATER -> {
                if (island.depth(x, z) >= 2 && Island.hash(x, z, 43) < 0.07) {
                    data.setBlock(dx, top + 1, dz, Material.LILY_PAD);
                }
            }
            case Island.SAND -> {
                if (besideWater(island, x, z) && Island.hash(x, z, 44) < 0.4) {
                    int tall = 1 + (int) (Island.hash(x, z, 45) * 3);
                    for (int i = 1; i <= tall; i++) {
                        data.setBlock(dx, top + i, dz, Material.SUGAR_CANE);
                    }
                }
            }
            case Island.GRASS -> {
                if (!island.kept(x, z)) {
                    plant(data, dx, dz, x, z, top);
                }
            }
            default -> {
            }
        }
    }

    private static boolean besideWater(Island island, int x, int z) {
        for (Island.Facing f : Island.Facing.values()) {
            if (island.has(x + f.dx, z + f.dz) && island.kind(x + f.dx, z + f.dz) == Island.WATER) {
                return true;
            }
        }
        return false;
    }

    /** Grass everywhere, thicker in meadows, with flowers in drifts of one kind. */
    private void plant(ChunkData data, int dx, int dz, int x, int z, int top) {
        double m = meadow.at(x / 25.0, z / 25.0);
        double h = Island.hash(x, z, 46);
        double flowers = 0.015 + 0.09 * Island.smooth((m - 0.15) / 0.4);
        double grass = 0.2 + 0.35 * Island.smooth((m + 0.2) / 0.6);
        if (h < flowers) {
            int kind = (int) Math.floor((species.at(x / 18.0, z / 18.0) + 1) / 2 * FLOWERS.length);
            data.setBlock(dx, top + 1, dz, FLOWERS[Math.max(0, Math.min(FLOWERS.length - 1, kind))]);
        } else if (h < flowers + 0.03) {
            BlockData lower = Material.TALL_GRASS.createBlockData();
            ((Bisected) lower).setHalf(Bisected.Half.BOTTOM);
            BlockData upper = Material.TALL_GRASS.createBlockData();
            ((Bisected) upper).setHalf(Bisected.Half.TOP);
            data.setBlock(dx, top + 1, dz, lower);
            data.setBlock(dx, top + 2, dz, upper);
        } else if (h < flowers + 0.03 + grass) {
            data.setBlock(dx, top + 1, dz, Material.SHORT_GRASS);
        }
    }

    /** Vines down the island's sides, from the columns next to an empty one. */
    private void vines(Island island, ChunkData data, int dx, int dz, int x, int z) {
        List<int[]> hangs = new ArrayList<>();
        int high = Integer.MIN_VALUE;
        int low = Integer.MAX_VALUE;
        for (Island.Facing f : Island.Facing.values()) {
            int nx = x + f.dx;
            int nz = z + f.dz;
            if (!island.has(nx, nz) || Island.hash(x, z, 50 + f.ordinal()) > 0.3) {
                continue;
            }
            int from = island.top(nx, nz) - (island.kind(nx, nz) == Island.WATER ? island.depth(nx, nz) + 1 : 1);
            int length = 2 + (int) (Island.hash(x, z, 60 + f.ordinal()) * 12);
            int to = Math.max(island.bottom(nx, nz) + 1, from - length);
            if (to > from) {
                continue;
            }
            hangs.add(new int[] {f.ordinal(), from, to});
            high = Math.max(high, from);
            low = Math.min(low, to);
        }
        for (int y = high; y >= low && !hangs.isEmpty(); y--) {
            MultipleFacing vine = (MultipleFacing) Material.VINE.createBlockData();
            boolean any = false;
            for (int[] hang : hangs) {
                if (y <= hang[1] && y >= hang[2]) {
                    vine.setFace(BlockFace.valueOf(Island.Facing.values()[hang[0]].name()), true);
                    any = true;
                }
            }
            if (any) {
                data.setBlock(dx, y, dz, vine);
            }
        }
    }

    @Override
    public Location getFixedSpawnLocation(World world, Random random) {
        return new Location(world, 0.5, Island.GROUND + 1, -100.5);
    }

    @Override
    public BiomeProvider getDefaultBiomeProvider(WorldInfo info) {
        return new BiomeProvider() {
            @Override
            public Biome getBiome(WorldInfo worldInfo, int x, int y, int z) {
                return Biome.PLAINS;
            }

            @Override
            public List<Biome> getBiomes(WorldInfo worldInfo) {
                return List.of(Biome.PLAINS);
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
