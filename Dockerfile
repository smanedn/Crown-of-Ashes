FROM node:22-alpine
WORKDIR /app

COPY server/package*.json ./server/
RUN cd server && npm install --omit=dev --no-audit --no-fund

COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY client ./client
COPY scripts ./scripts
COPY tests ./tests

RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 8080
CMD ["node", "server/index.js"]
