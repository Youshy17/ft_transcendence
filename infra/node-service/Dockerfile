# One image for the 6 back-end services.
# The code is not copied in: docker-compose mounts each folder on /app.
# After changing the code of a service: make restart s=<service>
FROM node:24-alpine
WORKDIR /app
COPY start.sh /start.sh
CMD ["sh", "/start.sh"]
