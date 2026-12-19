# One image for every Node container (the 6 services and the React front-end).
# The code is not copied in: docker-compose mounts each folder on /app, so edits apply live.
FROM node:24-alpine
WORKDIR /app
# NestJS "watch" mode: poll for file changes (inotify is unreliable through Docker mounts)
ENV TSC_WATCHFILE=PriorityPollingInterval TSC_WATCHDIRECTORY=DynamicPriorityPolling
# Install the libraries (fast when nothing changed), then start the "dev" script of package.json
CMD ["sh", "-c", "npm install --no-audit --no-fund && exec npm run dev"]
