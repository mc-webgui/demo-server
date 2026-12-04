package space.webgui.demo;

import java.util.Locale;
import java.util.Map;
import org.bukkit.entity.Player;

/**
 * What the plugin itself says to players, in their game's language: Russian for a {@code ru_*}
 * client, English for everyone else. The pages translate themselves the same way.
 */
final class Messages {

    // A toast fits about twenty characters on a line, so these stay short.
    private static final Map<String, String> EN = Map.ofEntries(
            Map.entry("next", "Next step"),
            Map.entry("complete", "Journey complete"),
            Map.entry("complete.title", "Journey complete"),
            Map.entry("time", "Your time: %s"),
            Map.entry("place", "#%d on the board"),
            Map.entry("goal.board", "Sign the board"),
            Map.entry("goal.market", "Buy a spyglass"),
            Map.entry("goal.workshop", "Show it to Brann"),
            Map.entry("goal.observatory", "Climb the peak"),
            Map.entry("goal.rift", "Step into the rift"),
            Map.entry("goal.fixer", "Find Juno"),
            Map.entry("goal.exchange", "Change your coins"),
            Map.entry("goal.hack", "Crack the lift gate"),
            Map.entry("goal.elevator", "Ride the lift"),
            Map.entry("goal.iris", "Meet Iris"),
            Map.entry("goal.transmit", "Send a message home"),
            Map.entry("goal.cryo", "Lie in the open pod"),
            Map.entry("goal.finale", "Back to the square"),
            Map.entry("gate.locked", "Access denied: the gate is locked"),
            Map.entry("gate.denied", "Access denied"),
            Map.entry("item.decryptor", "Decryptor"),
            Map.entry("item.decryptor.lore", "Opens what it shouldn't"),
            Map.entry("item.noodles", "Noodles"),
            Map.entry("item.noodles.lore", "Hot, from Kai's pot"),
            Map.entry("item.volt", "Volt"),
            Map.entry("item.volt.lore", "Tastes like a battery"),
            Map.entry("item.glowstick", "Glowstick"),
            Map.entry("item.glowstick.lore", "Shake it"));

    private static final Map<String, String> RU = Map.ofEntries(
            Map.entry("next", "Следующий шаг"),
            Map.entry("complete", "Путь пройден"),
            Map.entry("complete.title", "Путешествие пройдено"),
            Map.entry("time", "Ваше время: %s"),
            Map.entry("place", "№%d на доске"),
            Map.entry("goal.board", "Запись на доске"),
            Map.entry("goal.market", "Купите трубу"),
            Map.entry("goal.workshop", "Покажите Бранну"),
            Map.entry("goal.observatory", "К обсерватории"),
            Map.entry("goal.rift", "Шагните в разлом"),
            Map.entry("goal.fixer", "Найдите Джуно"),
            Map.entry("goal.exchange", "Обменяйте монеты"),
            Map.entry("goal.hack", "Взломайте шлюз"),
            Map.entry("goal.elevator", "Подъём на лифте"),
            Map.entry("goal.iris", "Встреча с Ирис"),
            Map.entry("goal.transmit", "Весточка домой"),
            Map.entry("goal.cryo", "В открытую капсулу"),
            Map.entry("goal.finale", "Назад на площадь"),
            Map.entry("gate.locked", "Доступ закрыт: шлюз заблокирован"),
            Map.entry("gate.denied", "Доступ закрыт"),
            Map.entry("item.decryptor", "Дешифратор"),
            Map.entry("item.decryptor.lore", "Открывает то, что не стоило бы"),
            Map.entry("item.noodles", "Лапша"),
            Map.entry("item.noodles.lore", "Горячая, из котла Кая"),
            Map.entry("item.volt", "Вольт"),
            Map.entry("item.volt.lore", "На вкус как батарейка"),
            Map.entry("item.glowstick", "Светопалочка"),
            Map.entry("item.glowstick.lore", "Встряхните"));

    private Messages() {
    }

    static String get(Player player, String key, Object... args) {
        Locale locale = player.locale();
        Map<String, String> table = "ru".equals(locale.getLanguage()) ? RU : EN;
        String text = table.getOrDefault(key, EN.getOrDefault(key, key));
        return args.length == 0 ? text : String.format(text, args);
    }
}
