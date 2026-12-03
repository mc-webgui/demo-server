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
            Map.entry("goal.cliff", "Leap off the cliff"),
            Map.entry("goal.finale", "Back to the square"));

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
            Map.entry("goal.cliff", "Прыжок с обрыва"),
            Map.entry("goal.finale", "Назад на площадь"));

    private Messages() {
    }

    static String get(Player player, String key, Object... args) {
        Locale locale = player.locale();
        Map<String, String> table = "ru".equals(locale.getLanguage()) ? RU : EN;
        String text = table.getOrDefault(key, EN.getOrDefault(key, key));
        return args.length == 0 ? text : String.format(text, args);
    }
}
