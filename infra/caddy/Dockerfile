# Step 1: build the React front-end into plain HTML, CSS and JavaScript files
FROM node:24-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

# Step 2: Caddy, plus the built files. Node and the source code stay behind in step 1
FROM caddy:2.11-alpine
COPY --from=build /app/dist /srv
