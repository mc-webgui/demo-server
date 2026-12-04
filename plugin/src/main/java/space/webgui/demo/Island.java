package space.webgui.demo;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/**
 * Brightwater: the island in the sky the village stands on, worked out once as a plan. Where the
 * island is, how high its ground is and what covers it; the roads, the pond and its stream, the
 * fields, the plots the houses go on, the trees and the little islands round it.
 *
 * <p>It is plain arithmetic with nothing of the game in it, and comes out the same on every start:
 * {@link IslandGenerator} lays the ground from it as the chunks are asked for, and
 * {@link IslandBuilds} puts up the houses and the rest of the village on the first start.
 *
 * <p>The island is an oval round the origin, longer east to west. Players arrive at the pier on
 * its north tip; the square is in the middle, with the fields and the farm south of it and the
 * pond west of it; a hill rises at the east end with the observatory on top, and past the hill the
 * island stops in a cliff, beyond which the rift hangs in the sky.
 */
final class Island {

    /** The top blocks of the island's level ground; feet stand one above. */
    static final int GROUND = 227;

    static final int MIN_X = -200;
    static final int MAX_X = 200;
    static final int MIN_Z = -180;
    static final int MAX_Z = 180;
    private static final int SIZE_X = MAX_X - MIN_X + 1;
    private static final int SIZE_Z = MAX_Z - MIN_Z + 1;

    /** Half the main island's length east to west, and its depth north to south. */
    static final double A = 125;
    static final double B = 110;
    /** The hill at the east end, a round bump this high and this wide. */
    private static final double HILL_X = 104.5;
    private static final double HILL_Z = 0.5;
    private static final double HILL_HEIGHT = 30;
    private static final double HILL_SPREAD = 26;
    /** Where the rim is kept smooth: the pier's tip, due north, and the cliff under the rift. */
    private static final double[] CALM = {-Math.PI / 2, Math.atan2(12.5 / B, 1)};

    // What the top of a column is.
    static final byte NONE = 0;
    static final byte GRASS = 1;
    static final byte PATH = 2;
    static final byte PAVING = 3;
    static final byte FARMLAND = 4;
    static final byte WATER = 5;
    static final byte SAND = 6;
    /** Grass that is kept bare for a house, a pen or the like to go on. */
    static final byte PLOT = 7;

    // Crops on farmland.
    static final byte WHEAT = 1;
    static final byte CARROTS = 2;
    static final byte POTATOES = 3;
    static final byte BEETROOTS = 4;

    /** A way a thing faces, as a step on the grid. */
    enum Facing {
        NORTH(0, -1), EAST(1, 0), SOUTH(0, 1), WEST(-1, 0);

        final int dx;
        final int dz;

        Facing(int dx, int dz) {
            this.dx = dx;
            this.dz = dz;
        }

        /** The right hand of someone in front of a thing that faces this way, looking at it. */
        Facing right() {
            return switch (this) {
                case NORTH -> WEST;
                case EAST -> NORTH;
                case SOUTH -> EAST;
                case WEST -> SOUTH;
            };
        }

        Facing opposite() {
            return values()[(ordinal() + 2) % 4];
        }
    }

    /**
     * A house: {@code x}, {@code z} is the middle of its front wall, where the door is, and the
     * house reaches {@code depth} blocks back from there and {@code width} across. {@code level}
     * is the top of the ground it stands on.
     */
    record House(int x, int z, Facing front, int width, int depth, String style, int level) {

        /** The block {@code r} to the right of the door and {@code f} towards the front of it. */
        int[] at(int r, int f) {
            Facing right = front.right();
            return new int[] {x + right.dx * r + front.dx * f, z + right.dz * r + front.dz * f};
        }
    }

    /** A box on the grid, both corners included, with the ground in it levelled to {@code level}. */
    record Area(String id, int x0, int z0, int x1, int z1, int level) {

        boolean contains(int x, int z) {
            return x >= x0 && x <= x1 && z >= z0 && z <= z1;
        }
    }

    /** A road or a stream through points, {@code half} blocks either side of its middle. */
    record Road(String id, double[][] points, int half, boolean water) {
    }

    /** A tree to grow: the block it grows from and what kind it is. */
    record Tree(int x, int z, String type) {
    }

    /** One of the little islands round the big one: its middle, its top, its size. */
    record Islet(double x, double z, int top, double radius, double depth) {
    }

    /** A flat round place: the square, the pier's landing, the hilltop. */
    private record Pad(double x, double z, double radius, double blend, int level) {
    }

    // --- The plan ----------------------------------------------------------------------------------

    static final List<Road> ROADS = List.of(
            // From the pier through the gate down to the square.
            new Road("main", new double[][] {{0.5, -108}, {0.5, -90}, {-2.5, -72}, {-0.5, -54}, {0.5, -38}, {0.5, -30}}, 2, false),
            // East out of the square and up the hill to the observatory, coming at it from the north-west.
            new Road("hill", new double[][] {{13.5, -27.5}, {30, -29}, {48, -24}, {64, -15}, {78, -9}, {90, -7}, {97, -4.5}, {100, -3}}, 1, false),
            // Down the far side of the hilltop to the ledge over the cliff.
            new Road("ledge", new double[][] {{108.5, 4.5}, {112, 8}, {116, 11}, {119.5, 12.5}}, 1, false),
            // South past the farm to a lookout at the south rim.
            new Road("south", new double[][] {{0.5, -6}, {1.5, 12}, {0.5, 30}, {-0.5, 50}, {0.5, 72}, {0.5, 96}}, 1, false),
            // To the trial ground.
            new Road("yard", new double[][] {{10, -9}, {20, -4}, {30.5, 0}, {30.5, 3}}, 1, false),
            // West to the pond.
            new Road("pond", new double[][] {{-13.5, -27.5}, {-30, -24}, {-44, -14}, {-52, -9}}, 1, false),
            // The stream that runs from the pond over the west rim.
            new Road("stream", new double[][] {{-62, -8}, {-74, -6}, {-86, -1}, {-99, -5}, {-112, -2}, {-132, 0}}, 1, true));

    private static final Pad SQUARE = new Pad(0.5, -19.5, 20, 10, GROUND);
    private static final Pad POND = new Pad(-62, -8, 14, 6, Integer.MIN_VALUE);
    private static final List<Pad> PADS = List.of(
            new Pad(0.5, -104.5, 7, 6, GROUND),
            SQUARE,
            new Pad(104.5, 0.5, 7, 5, Integer.MIN_VALUE),
            new Pad(119.5, 12.5, 4, 3, Integer.MIN_VALUE),
            POND,
            new Pad(0.5, 98.5, 5, 4, Integer.MIN_VALUE));
    /** The paved part of the square, round its middle. */
    static final double SQUARE_RADIUS = 16;
    static final double POND_RADIUS = 8;

    /** Where the houses' doors are, which way they face, their size and their look. */
    private static final Object[][] HOUSES = {
        // Along the road from the gate.
        {-7, -92, Facing.EAST, 7, 9, "timber"},
        {8, -84, Facing.WEST, 7, 7, "stone"},
        {-10, -70, Facing.EAST, 7, 9, "tall"},
        {7, -62, Facing.WEST, 9, 7, "timber"},
        {-8, -50, Facing.EAST, 7, 7, "stone"},
        {9, -47, Facing.WEST, 7, 7, "tall"},
        // Off the roads west and east of the square.
        {-28, -30, Facing.SOUTH, 7, 9, "timber"},
        {-37, -12, Facing.NORTH, 7, 7, "stone"},
        {28, -33, Facing.SOUTH, 7, 9, "tall"},
        {46, -18, Facing.NORTH, 7, 7, "timber"},
        // Along the road south.
        {-5, 14, Facing.EAST, 7, 7, "timber"},
        {6, 26, Facing.WEST, 7, 7, "stone"},
        {-5, 40, Facing.EAST, 7, 9, "tall"},
        {6, 54, Facing.WEST, 9, 11, "barn"},
    };
    /** The fields, the farm's pens and the trial ground, levelled. */
    private static final int[][] FIELDS = {{-44, 24, -20, 68}, {38, 30, 60, 70}};
    private static final int[] PENS = {20, 46, 34, 62};
    private static final int[] YARD = {22, 0, 38, 20};

    static final List<Islet> ISLETS = List.of(
            new Islet(-162, -38, 236, 9, 18),
            new Islet(152, -78, 244, 7, 14),
            new Islet(-122, 130, 222, 8, 16),
            new Islet(166, 72, 232, 6, 12),
            new Islet(40, -152, 214, 5, 9),
            new Islet(-72, -142, 250, 6, 11),
            new Islet(96, 136, 238, 5, 10),
            new Islet(-178, 60, 210, 4, 7));

    // --- The worked-out island ---------------------------------------------------------------------

    private static Island plan;

    /** The island, worked out on first use. */
    static synchronized Island get() {
        if (plan == null) {
            plan = new Island();
        }
        return plan;
    }

    private final double[] height = new double[SIZE_X * SIZE_Z];
    private final int[] top = new int[SIZE_X * SIZE_Z];
    private final int[] bottom = new int[SIZE_X * SIZE_Z];
    private final float[] reach = new float[SIZE_X * SIZE_Z];
    private final byte[] kind = new byte[SIZE_X * SIZE_Z];
    private final byte[] stair = new byte[SIZE_X * SIZE_Z];
    private final byte[] crop = new byte[SIZE_X * SIZE_Z];
    private final byte[] depth = new byte[SIZE_X * SIZE_Z];
    /** Kept clear of trees and plants: roads and what is built. */
    private final boolean[] kept = new boolean[SIZE_X * SIZE_Z];

    final List<House> houses = new ArrayList<>();
    final List<Area> areas = new ArrayList<>();
    final List<Tree> trees = new ArrayList<>();
    final List<int[]> lamps = new ArrayList<>();
    /** The levels pads came out at, by where they are, for the builds that stand on them. */
    private final int pondLevel;

    private final Noise rolling = new Noise(11);
    private final Noise bumps = new Noise(12);
    private final Noise ragged = new Noise(13);
    private final Noise thick = new Noise(14);
    private final Noise spikes = new Noise(15);
    private final Noise grain = new Noise(16);
    private final Noise woods = new Noise(17);

    private Island() {
        Arrays.fill(height, Double.NaN);
        Arrays.fill(top, Integer.MIN_VALUE);
        Arrays.fill(reach, Float.NaN);

        // The main island's ground, before anything is levelled or cut into it.
        for (int x = MIN_X; x <= MAX_X; x++) {
            for (int z = MIN_Z; z <= MAX_Z; z++) {
                double cx = x + 0.5;
                double cz = z + 0.5;
                double angle = angle(cx, cz);
                double q = Math.hypot(cx / A, cz / B) / edge(angle);
                if (q < 1 + 0.016 * ragged.at(cx / 6, cz / 6) * calm(angle)) {
                    int i = index(x, z);
                    reach[i] = (float) q;
                    height[i] = natural(cx, cz, q);
                }
            }
        }

        // Level ground for everything that needs it.
        List<Pad> pads = new ArrayList<>();
        for (Pad pad : PADS) {
            pads.add(pad.level == Integer.MIN_VALUE ? new Pad(pad.x, pad.z, pad.radius, pad.blend, levelAt(pad.x, pad.z)) : pad);
        }
        pondLevel = pads.get(PADS.indexOf(POND)).level;
        for (Pad pad : pads) {
            level(pad.x, pad.z, pad.x, pad.z, pad.radius, pad.blend, pad.level);
        }
        for (int[] f : FIELDS) {
            areas.add(area("field", f, 4));
        }
        areas.add(area("pens", PENS, 4));
        areas.add(area("yard", YARD, 5));
        for (Object[] h : HOUSES) {
            int x = (int) h[0];
            int z = (int) h[1];
            Facing front = (Facing) h[2];
            int width = (int) h[3];
            int deep = (int) h[4];
            House probe = new House(x, z, front, width, deep, (String) h[5], 0);
            int[] a = probe.at(-(width / 2) - 2, 2);
            int[] b = probe.at(width / 2 + 2, -deep - 1);
            int[] mid = probe.at(0, -deep / 2);
            int level = levelAt(mid[0] + 0.5, mid[1] + 0.5);
            int x0 = Math.min(a[0], b[0]);
            int x1 = Math.max(a[0], b[0]);
            int z0 = Math.min(a[1], b[1]);
            int z1 = Math.max(a[1], b[1]);
            level(x0, z0, x1 + 1, z1 + 1, 0, 4, level);
            areas.add(new Area("house", x0, z0, x1, z1, level));
            houses.add(new House(x, z, front, width, deep, (String) h[5], level));
        }

        // Roads and the stream, with the ground either side brought to them.
        for (Road road : ROADS) {
            road(road);
        }
        for (int i = 0; i < height.length; i++) {
            if (!Double.isNaN(height[i]) && kind[i] == NONE) {
                top[i] = (int) Math.round(height[i]);
                kind[i] = GRASS;
            }
        }

        cover();
        for (House house : houses) {
            doorPath(house);
        }
        steps();
        islets();
        underside();
        keepClear();
        plantTrees();
        placeLamps();
    }

    // --- Shape -------------------------------------------------------------------------------------

    private static double angle(double x, double z) {
        return Math.atan2(z / B, x / A);
    }

    /** How far out the rim is in a direction, as a share of the plain oval. */
    static double edge(double angle) {
        double wobble = 0.075 * Math.sin(3 * angle + 1.3) + 0.045 * Math.sin(5 * angle + 0.4)
                + 0.025 * Math.sin(11 * angle + 2.1) + 0.012 * Math.sin(17 * angle + 0.7);
        return 1 + wobble * calm(angle);
    }

    /** 0 where the rim has to be just so, rising to 1 a little way off. */
    static double calm(double angle) {
        double c = 1;
        for (double keep : CALM) {
            double d = Math.abs(Math.IEEEremainder(angle - keep, 2 * Math.PI));
            c = Math.min(c, smooth((d - 0.04) / 0.3));
        }
        return c;
    }

    /** The ground as it would be with nothing done to it. */
    private double natural(double x, double z, double q) {
        double h = GROUND + 2.4 * rolling.at(x / 46, z / 46) + 0.9 * bumps.at(x / 17, z / 17);
        double dx = x - HILL_X;
        double dz = z - HILL_Z;
        h += HILL_HEIGHT * Math.exp(-(dx * dx + dz * dz) / (2 * HILL_SPREAD * HILL_SPREAD));
        // The ground dips a little towards the rim.
        h -= 3 * smooth((q - 0.92) / 0.08);
        return h;
    }

    private int levelAt(double x, double z) {
        double q = Math.hypot(x / A, z / B) / edge(angle(x, z));
        return (int) Math.round(natural(x, z, q));
    }

    private Area area(String id, int[] box, double blend) {
        int level = levelAt((box[0] + box[2]) / 2.0 + 0.5, (box[1] + box[3]) / 2.0 + 0.5);
        level(box[0], box[1], box[2] + 1, box[3] + 1, 0, blend, level);
        return new Area(id, box[0], box[1], box[2], box[3], level);
    }

    /**
     * Brings the ground to {@code level} within {@code radius} of the box from x0, z0 to x1, z1
     * (a point for a round pad), and part of the way there for {@code blend} blocks round it.
     */
    private void level(double x0, double z0, double x1, double z1, double radius, double blend, int level) {
        int from = (int) Math.floor(Math.min(x0, x1) - radius - blend);
        int to = (int) Math.ceil(Math.max(x0, x1) + radius + blend);
        int fromZ = (int) Math.floor(Math.min(z0, z1) - radius - blend);
        int toZ = (int) Math.ceil(Math.max(z0, z1) + radius + blend);
        for (int x = from; x <= to; x++) {
            for (int z = fromZ; z <= toZ; z++) {
                int i = indexOrNeg(x, z);
                if (i < 0 || Double.isNaN(height[i])) {
                    continue;
                }
                double cx = x + 0.5;
                double cz = z + 0.5;
                double dx = Math.max(0, Math.max(x0 - cx, cx - x1));
                double dz = Math.max(0, Math.max(z0 - cz, cz - z1));
                double d = Math.hypot(dx, dz) - radius;
                double w = d <= 0 ? 1 : 1 - smooth(d / blend);
                height[i] += (level - height[i]) * w;
            }
        }
    }

    // --- Roads -------------------------------------------------------------------------------------

    private void road(Road road) {
        // Points every half block along it.
        List<double[]> at = new ArrayList<>();
        double[][] p = road.points;
        for (int k = 0; k + 1 < p.length; k++) {
            double len = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
            int n = Math.max(1, (int) Math.ceil(len / 0.5));
            for (int j = 0; j < n; j++) {
                double t = j / (double) n;
                at.add(new double[] {p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t});
            }
        }
        at.add(p[p.length - 1]);
        int n = at.size();

        // Its height: the ground's, evened out, never steeper than a step a block (a stream only
        // ever runs down).
        double[] ground = new double[n];
        double last = GROUND;
        for (int i = 0; i < n; i++) {
            int c = indexOrNeg((int) Math.floor(at.get(i)[0]), (int) Math.floor(at.get(i)[1]));
            double h = c >= 0 && !Double.isNaN(height[c]) ? height[c] : last;
            ground[i] = h;
            last = h;
        }
        double[] level = new double[n];
        for (int i = 0; i < n; i++) {
            double sum = 0;
            int count = 0;
            for (int j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) {
                sum += ground[j];
                count++;
            }
            level[i] = sum / count;
        }
        if (road.water) {
            level[0] = pondLevel;
            for (int i = 1; i < n; i++) {
                level[i] = Math.min(level[i], level[i - 1]);
            }
        } else {
            double most = 0.42;
            for (int i = 1; i < n; i++) {
                level[i] = Math.max(level[i - 1] - most, Math.min(level[i - 1] + most, level[i]));
            }
            for (int i = n - 2; i >= 0; i--) {
                level[i] = Math.max(level[i + 1] - most, Math.min(level[i + 1] + most, level[i]));
            }
        }

        // Each block takes the height of the nearest point on the road; the ground beside it is
        // brought towards it over a few blocks.
        double bank = 4;
        double reachOut = road.half + 0.5 + bank;
        int cells = (int) Math.ceil(reachOut) + 1;
        double[] nearest = new double[SIZE_X * SIZE_Z];
        int[] nearestLevel = new int[SIZE_X * SIZE_Z];
        double[] nearestRaw = new double[SIZE_X * SIZE_Z];
        boolean[] seen = new boolean[SIZE_X * SIZE_Z];
        List<Integer> touched = new ArrayList<>();
        for (int s = 0; s < n; s++) {
            double sx = at.get(s)[0];
            double sz = at.get(s)[1];
            for (int x = (int) Math.floor(sx) - cells; x <= (int) Math.floor(sx) + cells; x++) {
                for (int z = (int) Math.floor(sz) - cells; z <= (int) Math.floor(sz) + cells; z++) {
                    int i = indexOrNeg(x, z);
                    if (i < 0 || Double.isNaN(height[i])) {
                        continue;
                    }
                    double d = Math.hypot(x + 0.5 - sx, z + 0.5 - sz);
                    if (d > reachOut) {
                        continue;
                    }
                    if (!seen[i]) {
                        seen[i] = true;
                        touched.add(i);
                        nearest[i] = Double.MAX_VALUE;
                    }
                    if (d < nearest[i]) {
                        nearest[i] = d;
                        nearestLevel[i] = (int) Math.round(level[s]);
                        nearestRaw[i] = level[s];
                    }
                }
            }
        }
        for (int i : touched) {
            double d = nearest[i];
            if (d <= road.half + 0.5) {
                if (kind[i] == PATH || kind[i] == WATER) {
                    continue;
                }
                kind[i] = road.water ? WATER : PATH;
                top[i] = nearestLevel[i];
                height[i] = nearestLevel[i];
                if (road.water) {
                    depth[i] = 1;
                }
            } else if (kind[i] == NONE) {
                double t = smooth((d - road.half - 0.5) / bank);
                double h = nearestRaw[i] + (height[i] - nearestRaw[i]) * t;
                // A stream's banks are never lower than its water, or it would spill.
                height[i] = road.water && d <= road.half + 1.6 ? Math.max(nearestLevel[i], h) : h;
            }
        }
    }

    /** A path from a house's door out to the nearest road in front of it. */
    private void doorPath(House house) {
        List<Integer> path = new ArrayList<>();
        for (int f = 1; f <= 14; f++) {
            int[] c = house.at(0, f);
            int i = indexOrNeg(c[0], c[1]);
            if (i < 0 || top[i] == Integer.MIN_VALUE) {
                return;
            }
            if (kind[i] == PATH || kind[i] == PAVING) {
                for (int j : path) {
                    kind[j] = PATH;
                }
                return;
            }
            path.add(i);
        }
    }

    /**
     * Where a path goes up a block it gets a stair, so nobody has to jump: first any rise of more
     * than one is taken down, then each block a step above a neighbour on the path faces away
     * from it.
     */
    private void steps() {
        boolean changed = true;
        while (changed) {
            changed = false;
            for (int x = MIN_X; x <= MAX_X; x++) {
                for (int z = MIN_Z; z <= MAX_Z; z++) {
                    int i = index(x, z);
                    if (!walkway(i)) {
                        continue;
                    }
                    for (Facing f : Facing.values()) {
                        int j = indexOrNeg(x + f.dx, z + f.dz);
                        if (j >= 0 && walkway(j) && top[i] - top[j] > 1 && kind[i] == PATH) {
                            top[i] = top[j] + 1;
                            changed = true;
                        }
                    }
                }
            }
        }
        for (int x = MIN_X; x <= MAX_X; x++) {
            for (int z = MIN_Z; z <= MAX_Z; z++) {
                int i = index(x, z);
                if (kind[i] != PATH) {
                    continue;
                }
                for (Facing f : Facing.values()) {
                    int j = indexOrNeg(x - f.dx, z - f.dz);
                    if (j >= 0 && walkway(j) && top[j] == top[i] - 1) {
                        stair[i] = (byte) (f.ordinal() + 1);
                        break;
                    }
                }
            }
        }
    }

    private boolean walkway(int i) {
        return kind[i] == PATH || kind[i] == PAVING;
    }

    // --- What covers the ground ----------------------------------------------------------------------

    private void cover() {
        // The square's paving.
        for (int x = -20; x <= 21; x++) {
            for (int z = -40; z <= 1; z++) {
                int i = index(x, z);
                if (Math.hypot(x + 0.5 - SQUARE.x, z + 0.5 - SQUARE.z) <= SQUARE_RADIUS && kind[i] != WATER) {
                    kind[i] = PAVING;
                    top[i] = GROUND;
                }
            }
        }
        // Fields: strips of crops, a channel of water down every ninth row.
        for (Area area : areas) {
            if (!area.id.equals("field")) {
                if (!area.id.equals("yard")) {
                    mark(area, PLOT);
                }
                continue;
            }
            for (int x = area.x0; x <= area.x1; x++) {
                for (int z = area.z0; z <= area.z1; z++) {
                    int i = index(x, z);
                    if (kind[i] == PATH || top[i] == Integer.MIN_VALUE) {
                        continue;
                    }
                    int col = x - area.x0;
                    top[i] = area.level;
                    if (col % 9 == 4 && z > area.z0 && z < area.z1) {
                        kind[i] = WATER;
                        depth[i] = 1;
                    } else {
                        kind[i] = FARMLAND;
                        crop[i] = (byte) ((col / 9 * 2 + (col % 9 > 4 ? 1 : 0)) % 4 + 1);
                    }
                }
            }
        }
        // The pond, with a ring of sand.
        for (int x = (int) POND.x - 12; x <= POND.x + 12; x++) {
            for (int z = (int) POND.z - 12; z <= POND.z + 12; z++) {
                int i = index(x, z);
                double dx = x + 0.5 - POND.x;
                double dz = z + 0.5 - POND.z;
                double d = Math.hypot(dx, dz);
                double a = Math.atan2(dz, dx);
                double r = POND_RADIUS + 1.3 * Math.sin(3 * a + 0.5) + 0.8 * Math.sin(5 * a + 2);
                if (d < r) {
                    kind[i] = WATER;
                    top[i] = pondLevel;
                    depth[i] = (byte) (1 + Math.round(2.2 * (1 - d / r)));
                } else if (d < r + 1.6 && kind[i] != PATH && kind[i] != WATER) {
                    kind[i] = SAND;
                    top[i] = pondLevel;
                }
            }
        }
    }

    private void mark(Area area, byte k) {
        for (int x = area.x0; x <= area.x1; x++) {
            for (int z = area.z0; z <= area.z1; z++) {
                int i = index(x, z);
                if (kind[i] == GRASS) {
                    kind[i] = k;
                    top[i] = area.level;
                }
            }
        }
    }

    // --- Underneath ----------------------------------------------------------------------------------

    private void islets() {
        for (Islet islet : ISLETS) {
            int r = (int) Math.ceil(islet.radius * 1.3);
            for (int x = (int) islet.x - r; x <= islet.x + r; x++) {
                for (int z = (int) islet.z - r; z <= islet.z + r; z++) {
                    int i = indexOrNeg(x, z);
                    if (i < 0) {
                        continue;
                    }
                    double dx = x + 0.5 - islet.x;
                    double dz = z + 0.5 - islet.z;
                    double a = Math.atan2(dz, dx);
                    double edge = islet.radius * (1 + 0.18 * Math.sin(3 * a + islet.x) + 0.08 * Math.sin(5 * a + islet.z));
                    double q = Math.hypot(dx, dz) / edge;
                    if (q >= 1) {
                        continue;
                    }
                    top[i] = islet.top + (int) Math.round(1.5 * (1 - q * q) + 0.6 * bumps.at(x / 5.0, z / 5.0));
                    kind[i] = GRASS;
                    reach[i] = (float) q;
                    double hang = islet.depth * Math.pow(1 - q, 0.7) + 2 * grain.at(x / 4.0, z / 4.0);
                    bottom[i] = Math.min(top[i] - 2, top[i] - 2 - (int) Math.round(hang));
                }
            }
        }
    }

    /** How deep the island goes under each column: deepest in the middle, hanging in points. */
    private void underside() {
        for (int x = MIN_X; x <= MAX_X; x++) {
            for (int z = MIN_Z; z <= MAX_Z; z++) {
                int i = index(x, z);
                if (Double.isNaN(height[i]) || top[i] == Integer.MIN_VALUE) {
                    continue;
                }
                double q = Math.min(1, reach[i]);
                double inner = Math.pow(1 - q, 0.7);
                double d = 4 + 60 * inner * (0.85 + 0.2 * thick.at(x / 30.0, z / 30.0));
                double s = spikes.at(x / 8.0, z / 8.0);
                if (s > 0.25) {
                    d += (s - 0.25) / 0.45 * 18 * Math.pow(1 - q, 0.4);
                }
                d += 2 * grain.at(x / 4.0, z / 4.0);
                bottom[i] = Math.min(top[i] - 4 - depth[i], GROUND - (int) Math.round(d));
            }
        }
    }

    // --- Trees and lamps -------------------------------------------------------------------------------

    private void keepClear() {
        for (int x = MIN_X; x <= MAX_X; x++) {
            for (int z = MIN_Z; z <= MAX_Z; z++) {
                int i = index(x, z);
                byte k = kind[i];
                if (k == NONE) {
                    continue;
                }
                if (k != GRASS) {
                    kept[i] = true;
                }
                // A margin round roads, water and whatever is built, and the last blocks of the rim.
                if (k == PATH || k == PAVING || k == WATER || k == PLOT || k == FARMLAND) {
                    for (int dx = -1; dx <= 1; dx++) {
                        for (int dz = -1; dz <= 1; dz++) {
                            int j = indexOrNeg(x + dx, z + dz);
                            if (j >= 0) {
                                kept[j] = true;
                            }
                        }
                    }
                }
            }
        }
        // The pier's landing, the square, the hilltop and the ledge; the pond keeps its meadow.
        for (Pad pad : PADS) {
            if (pad != POND && pad.z < 90) {
                // The landing keeps the air round the airship clear too.
                keepRound(pad.x, pad.z, pad == SQUARE ? 17 : pad.z < -100 ? 15 : pad.radius);
            }
        }
        for (Area area : areas) {
            for (int x = area.x0 - 1; x <= area.x1 + 1; x++) {
                for (int z = area.z0 - 1; z <= area.z1 + 1; z++) {
                    kept[index(x, z)] = true;
                }
            }
        }
    }

    private void keepRound(double cx, double cz, double radius) {
        for (int x = (int) (cx - radius) - 1; x <= cx + radius + 1; x++) {
            for (int z = (int) (cz - radius) - 1; z <= cz + radius + 1; z++) {
                int i = indexOrNeg(x, z);
                if (i >= 0 && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= radius) {
                    kept[i] = true;
                }
            }
        }
    }

    private void plantTrees() {
        int cell = 5;
        for (int gx = MIN_X / cell; gx <= MAX_X / cell; gx++) {
            for (int gz = MIN_Z / cell; gz <= MAX_Z / cell; gz++) {
                int x = gx * cell + (int) (hash(gx, gz, 1) * cell);
                int z = gz * cell + (int) (hash(gx, gz, 2) * cell);
                int i = indexOrNeg(x, z);
                if (i < 0 || Double.isNaN(height[i]) || reach[i] > 0.93 || !treeRoom(x, z)) {
                    continue;
                }
                double density = 0.08 + 0.75 * smooth((woods.at(x / 45.0, z / 45.0) + 0.05) / 0.45);
                if (hash(gx, gz, 3) > density) {
                    continue;
                }
                double t = hash(gx, gz, 4);
                String type = t < 0.48 ? "oak" : t < 0.72 ? "birch" : t < 0.8 ? "big-oak" : t < 0.92 ? "cherry" : "azalea";
                trees.add(new Tree(x, z, type));
            }
        }
        for (Islet islet : ISLETS) {
            if (islet.radius >= 6) {
                double t = hash((int) islet.x, (int) islet.z, 5);
                trees.add(new Tree((int) Math.floor(islet.x), (int) Math.floor(islet.z), t < 0.4 ? "oak" : t < 0.7 ? "cherry" : "azalea"));
            }
        }
    }

    /** Whether a tree has room: grass with nothing kept clear within two blocks and level enough. */
    private boolean treeRoom(int x, int z) {
        int i = index(x, z);
        if (kind[i] != GRASS) {
            return false;
        }
        for (int dx = -2; dx <= 2; dx++) {
            for (int dz = -2; dz <= 2; dz++) {
                int j = indexOrNeg(x + dx, z + dz);
                if (j < 0 || kept[j] || top[j] == Integer.MIN_VALUE || Math.abs(top[j] - top[i]) > 2) {
                    return false;
                }
            }
        }
        return true;
    }

    /** Lamp posts along the roads, every so often on alternate sides. */
    private void placeLamps() {
        for (Road road : ROADS) {
            if (road.water) {
                continue;
            }
            double run = 6;
            int side = 1;
            double[][] p = road.points;
            for (int k = 0; k + 1 < p.length; k++) {
                double dx = p[k + 1][0] - p[k][0];
                double dz = p[k + 1][1] - p[k][1];
                double len = Math.hypot(dx, dz);
                for (double s = 0; s < len; s += 0.5) {
                    run += 0.5;
                    if (run < 15) {
                        continue;
                    }
                    double nx = -dz / len * side;
                    double nz = dx / len * side;
                    int x = (int) Math.floor(p[k][0] + dx * s / len + nx * (road.half + 1.6));
                    int z = (int) Math.floor(p[k][1] + dz * s / len + nz * (road.half + 1.6));
                    int i = indexOrNeg(x, z);
                    if (i >= 0 && kind[i] == GRASS && reach[i] < 0.97 && !nearLamp(x, z)) {
                        lamps.add(new int[] {x, z});
                        kept[i] = true;
                        run = 0;
                        side = -side;
                    }
                }
            }
        }
    }

    private boolean nearLamp(int x, int z) {
        for (int[] lamp : lamps) {
            if (Math.abs(lamp[0] - x) + Math.abs(lamp[1] - z) < 8) {
                return true;
            }
        }
        return false;
    }

    // --- Reading it ----------------------------------------------------------------------------------

    private static int index(int x, int z) {
        return (x - MIN_X) * SIZE_Z + (z - MIN_Z);
    }

    private static int indexOrNeg(int x, int z) {
        return x < MIN_X || x > MAX_X || z < MIN_Z || z > MAX_Z ? -1 : index(x, z);
    }

    /** Whether there is ground at a column, on the island or one of the islets. */
    boolean has(int x, int z) {
        int i = indexOrNeg(x, z);
        return i >= 0 && top[i] != Integer.MIN_VALUE;
    }

    /** The top block of a column. */
    int top(int x, int z) {
        return top[index(x, z)];
    }

    /** The lowest block of a column. */
    int bottom(int x, int z) {
        return bottom[index(x, z)];
    }

    byte kind(int x, int z) {
        return kind[index(x, z)];
    }

    /** For a step on a path, the way it climbs; null for none. */
    Facing stair(int x, int z) {
        byte s = stair[index(x, z)];
        return s == 0 ? null : Facing.values()[s - 1];
    }

    byte crop(int x, int z) {
        return crop[index(x, z)];
    }

    /** How deep the water of a column is. */
    int depth(int x, int z) {
        return depth[index(x, z)];
    }

    /** Whether plants stay off a column. */
    boolean kept(int x, int z) {
        return kept[index(x, z)];
    }

    /** How far out from the middle a column is, 1 at the rim. */
    double reach(int x, int z) {
        return reach[index(x, z)];
    }

    /** The level ground of an area by its id, the first of them. */
    Area area(String id) {
        for (Area area : areas) {
            if (area.id.equals(id)) {
                return area;
            }
        }
        return null;
    }

    // --- Arithmetic ----------------------------------------------------------------------------------

    static double smooth(double t) {
        t = Math.max(0, Math.min(1, t));
        return t * t * (3 - 2 * t);
    }

    /** A number from 0 to 1 that is the same every time for the same arguments. */
    static double hash(int x, int z, int salt) {
        long h = x * 0x9E3779B97F4A7C15L ^ z * 0xC2B2AE3D27D4EB4FL ^ salt * 0x165667B19E3779F9L;
        h ^= h >>> 33;
        h *= 0xff51afd7ed558ccdL;
        h ^= h >>> 33;
        h *= 0xc4ceb9fe1a85ec53L;
        h ^= h >>> 33;
        return (h >>> 11) * 0x1.0p-53;
    }

    /** Smooth gradient noise in two dimensions, from about -1 to 1. */
    static final class Noise {
        private final int[] perm = new int[512];

        Noise(long seed) {
            int[] p = new int[256];
            for (int i = 0; i < 256; i++) {
                p[i] = i;
            }
            Random random = new Random(seed);
            for (int i = 255; i > 0; i--) {
                int j = random.nextInt(i + 1);
                int t = p[i];
                p[i] = p[j];
                p[j] = t;
            }
            for (int i = 0; i < 512; i++) {
                perm[i] = p[i & 255];
            }
        }

        double at(double x, double y) {
            int xi = (int) Math.floor(x);
            int yi = (int) Math.floor(y);
            double xf = x - xi;
            double yf = y - yi;
            int a = xi & 255;
            int b = yi & 255;
            double u = fade(xf);
            double v = fade(yf);
            double x1 = lerp(u, grad(perm[perm[a] + b], xf, yf), grad(perm[perm[a + 1] + b], xf - 1, yf));
            double x2 = lerp(u, grad(perm[perm[a] + b + 1], xf, yf - 1), grad(perm[perm[a + 1] + b + 1], xf - 1, yf - 1));
            return lerp(v, x1, x2);
        }

        private static double fade(double t) {
            return t * t * t * (t * (t * 6 - 15) + 10);
        }

        private static double lerp(double t, double a, double b) {
            return a + t * (b - a);
        }

        private static double grad(int hash, double x, double y) {
            return switch (hash & 7) {
                case 0 -> x + y;
                case 1 -> -x + y;
                case 2 -> x - y;
                case 3 -> -x - y;
                case 4 -> x;
                case 5 -> -x;
                case 6 -> y;
                default -> -y;
            };
        }
    }
}
