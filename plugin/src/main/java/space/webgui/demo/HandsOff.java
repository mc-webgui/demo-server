package space.webgui.demo;

import org.bukkit.Material;
import org.bukkit.Tag;
import org.bukkit.block.Block;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Hanging;
import org.bukkit.entity.Player;
import org.bukkit.entity.Projectile;
import org.bukkit.entity.Vehicle;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.hanging.HangingBreakByEntityEvent;
import org.bukkit.event.player.PlayerArmorStandManipulateEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.vehicle.VehicleDamageEvent;
import org.bukkit.inventory.InventoryHolder;

/**
 * Visitors look but do not touch: the worlds stay as everyone found them. No chest, barrel or
 * other store of things opens for them, nothing living is hurt by them, and nothing hung on a wall
 * or set on a stand comes away. Operators, who keep the place, are let be.
 */
final class HandsOff implements Listener {

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onBlock(PlayerInteractEvent event) {
        Block block = event.getClickedBlock();
        if (block == null || event.getPlayer().isOp()) {
            return;
        }
        if (event.getAction() == Action.PHYSICAL) {
            // Trampled crops and stamped-on eggs.
            if (block.getType() == Material.FARMLAND || block.getType() == Material.TURTLE_EGG) {
                event.setCancelled(true);
            }
            return;
        }
        if (event.getAction() == Action.RIGHT_CLICK_BLOCK && keeps(block)) {
            event.setUseInteractedBlock(PlayerInteractEvent.Result.DENY);
            event.setUseItemInHand(PlayerInteractEvent.Result.DENY);
        }
    }

    /** Whether a block holds things a click would change: a store of items, a pot, a cake. */
    private static boolean keeps(Block block) {
        Material type = block.getType();
        if (type == Material.ENDER_CHEST || type == Material.COMPOSTER || type == Material.CAKE
                || Tag.FLOWER_POTS.isTagged(type) || Tag.CANDLE_CAKES.isTagged(type)) {
            return true;
        }
        return block.getState(false) instanceof InventoryHolder;
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onEntity(PlayerInteractEntityEvent event) {
        Entity entity = event.getRightClicked();
        if (event.getPlayer().isOp()) {
            return;
        }
        // An item in a frame, and a cart or boat with a chest in it.
        if (entity instanceof Hanging || entity instanceof Vehicle && entity instanceof InventoryHolder) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onStand(PlayerArmorStandManipulateEvent event) {
        if (!event.getPlayer().isOp()) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onHit(EntityDamageByEntityEvent event) {
        // Animals, villagers, the district's people and anything else that is not a player.
        if (!(event.getEntity() instanceof Player) && visitor(event.getDamager())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onHanging(HangingBreakByEntityEvent event) {
        if (visitor(event.getRemover())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOW, ignoreCancelled = true)
    public void onVehicle(VehicleDamageEvent event) {
        if (visitor(event.getAttacker())) {
            event.setCancelled(true);
        }
    }

    /** Whether a player who is not an operator did it, by hand or with something they shot. */
    private static boolean visitor(Entity by) {
        if (by instanceof Projectile projectile && projectile.getShooter() instanceof Entity shooter) {
            by = shooter;
        }
        return by instanceof Player player && !player.isOp();
    }
}
