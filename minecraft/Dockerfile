# The game server: Paper with WebGUI, ViaVersion and the demo's own plugin.

FROM eclipse-temurin:25-jdk AS plugin
WORKDIR /src
COPY plugin/ .
RUN ./gradlew build --no-daemon --console=plain -q

FROM itzg/minecraft-server:java25
# The image copies /plugins into the server's plugins folder on every start.
COPY --from=plugin /src/build/libs/webgui-demo-*.jar /plugins/
COPY minecraft/plugins/ /plugins/
