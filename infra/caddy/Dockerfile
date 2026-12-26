# build the React front into plain HTML CSS and JavaScript files
FROM node:24-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

# Caddy plus the built files.
FROM caddy:2.11-alpine
COPY --from=build /app/dist /srv
