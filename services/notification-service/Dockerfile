# Production image. In development docker-compose uses infra/node-service instead
# and mounts this folder on /app.
FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
USER node
EXPOSE 3006
CMD ["node", "src/index.js"]
