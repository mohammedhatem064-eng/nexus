FROM node:24-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY web ./web
ENV HOST=0.0.0.0 PORT=3000 NEXUS_DATABASE=/app/data/nexus.sqlite
EXPOSE 3000
CMD ["node", "src/server.js"]
