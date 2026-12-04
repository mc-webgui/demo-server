# The game server: Paper with WebGUI, ViaVersion and the demo's own plugin and datapack.

FROM eclipse-temurin:25-jdk AS plugin
WORKDIR /src
COPY plugin/ .
RUN ./gradlew build --no-daemon --console=plain -q
# The datapack goes in as a zip: the image copies a zip over the old one on every start.
COPY minecraft/datapack/ /datapack/
RUN cd /datapack && jar --create --no-manifest --file /webgui-demo-datapack.zip .

FROM itzg/minecraft-server:java25
# The image copies /plugins into the server's plugins folder on every start.
COPY --from=plugin /src/build/libs/webgui-demo-*.jar /plugins/
COPY --from=plugin /webgui-demo-datapack.zip /datapacks/webgui-demo.zip
COPY minecraft/plugins/ /plugins/
