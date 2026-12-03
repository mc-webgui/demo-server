package space.webgui.demo;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.function.Consumer;
import java.util.logging.Logger;

/**
 * The plugin's line to the web backend: a WebSocket that reconnects on its own.
 *
 * <p>Messages are JSON objects with a {@code type}. What arrives is handed to {@code onMessage}
 * on the server thread; what is sent while the line is down is dropped, because everything the
 * plugin says is either repeated (positions) or sent again on connect (joins, stations).
 */
final class Bridge implements WebSocket.Listener {

    private final DemoPlugin plugin;
    private final URI uri;
    private final String secret;
    private final Consumer<JsonObject> onMessage;
    private final Runnable onConnect;
    private final Logger log;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private volatile WebSocket socket;
    private volatile boolean closed;
    private final StringBuilder partial = new StringBuilder();
    private boolean warned;

    Bridge(DemoPlugin plugin, URI uri, String secret, Consumer<JsonObject> onMessage, Runnable onConnect) {
        this.plugin = plugin;
        this.uri = uri;
        this.secret = secret;
        this.onMessage = onMessage;
        this.onConnect = onConnect;
        this.log = plugin.getLogger();
    }

    void connect() {
        if (closed) {
            return;
        }
        http.newWebSocketBuilder()
                .header("Authorization", "Bearer " + secret)
                .buildAsync(uri, this)
                .whenComplete((ws, error) -> {
                    if (error != null) {
                        if (!warned) {
                            log.warning("Cannot reach the web backend at " + uri + " (" + error.getMessage()
                                    + "); retrying every 5 seconds");
                            warned = true;
                        }
                        retry();
                    }
                });
    }

    private void retry() {
        if (!closed) {
            plugin.getServer().getAsyncScheduler().runDelayed(plugin, task -> connect(), 5, java.util.concurrent.TimeUnit.SECONDS);
        }
    }

    boolean connected() {
        return socket != null;
    }

    /** Queues a message; a WebSocket takes one send at a time, so each waits for the one before. */
    synchronized void send(JsonObject message) {
        WebSocket ws = socket;
        if (ws != null) {
            String text = message.toString();
            sending = sending.handle((ok, error) -> null).thenCompose(ignored -> ws.sendText(text, true));
        }
    }

    private CompletableFuture<?> sending = CompletableFuture.completedFuture(null);

    void close() {
        closed = true;
        WebSocket ws = socket;
        if (ws != null) {
            ws.sendClose(WebSocket.NORMAL_CLOSURE, "shutting down");
        }
    }

    @Override
    public void onOpen(WebSocket webSocket) {
        socket = webSocket;
        warned = false;
        log.info("Connected to the web backend at " + uri);
        plugin.getServer().getGlobalRegionScheduler().execute(plugin, onConnect);
        webSocket.request(1);
    }

    @Override
    public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
        partial.append(data);
        if (last) {
            String text = partial.toString();
            partial.setLength(0);
            try {
                JsonObject message = JsonParser.parseString(text).getAsJsonObject();
                plugin.getServer().getGlobalRegionScheduler().execute(plugin, () -> onMessage.accept(message));
            } catch (RuntimeException malformed) {
                log.warning("Malformed message from the web backend: " + malformed.getMessage());
            }
        }
        webSocket.request(1);
        return CompletableFuture.completedFuture(null);
    }

    @Override
    public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
        lost("closed (" + statusCode + ")");
        return null;
    }

    @Override
    public void onError(WebSocket webSocket, Throwable error) {
        lost(error.getMessage());
    }

    private void lost(String why) {
        if (socket != null) {
            log.warning("Lost the web backend: " + why + "; reconnecting");
        }
        socket = null;
        retry();
    }
}
