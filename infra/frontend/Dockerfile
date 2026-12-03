FROM node:22-alpine
WORKDIR /app
COPY placeholder.js /placeholder.js
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 4200
ENTRYPOINT ["/entrypoint.sh"]