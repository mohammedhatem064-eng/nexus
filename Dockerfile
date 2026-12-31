FROM node:24-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY web ./web
ENV HOST=0.0.0.0 PORT=3000 NEXUS_DATABASE=/app/data/nexus.sqlite
# At runtime provide NEXUS_AUTH_USER and a strong NEXUS_AUTH_PASSWORD.
# The server refuses to start without both when bound to this non-loopback host.
EXPOSE 3000
CMD ["node", "src/server.js"]
