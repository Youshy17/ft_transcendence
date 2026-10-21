FROM node:20-alpine
WORKDIR /app
ENV NG_CLI_ANALYTICS=false
COPY placeholder.js /placeholder.js
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 4200
ENTRYPOINT ["/entrypoint.sh"]