FROM postgres:16-alpine
COPY backup.sh /usr/local/bin/backup.sh
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /usr/local/bin/backup.sh /entrypoint.sh && mkdir -p /backups
ENTRYPOINT ["/entrypoint.sh"]