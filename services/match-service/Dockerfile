FROM node:24-alpine
WORKDIR /app

# Dependencies first: Docker caches this layer until package.json changes
COPY package*.json ./
RUN npm install

COPY src ./src
COPY migrations ./migrations

USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
