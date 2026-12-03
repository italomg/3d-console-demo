# Static site + token echo endpoint for Aiven runtime applications.
# nginx-unprivileged runs as a non-root user; plain HTTP on 8080.
FROM docker.io/nginxinc/nginx-unprivileged:stable-alpine

COPY --chmod=644 nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=644 *.html *.js /usr/share/nginx/html/

# Scanned by Aiven Apps to suggest the HTTP port.
EXPOSE 8080
