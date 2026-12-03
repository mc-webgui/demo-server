# The web side: the pages, built once, and the backend that serves them and runs the journey.
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
ENV PAGES_DIR=/app/dist DATA_DIR=/app/data
EXPOSE 8080
CMD ["node", "server/main.ts"]
