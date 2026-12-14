# syntax=docker/dockerfile:1

# Static site served by Caddy over plain HTTP. HTTPS is handled by the Caddy of the
# E-J-success stack, which proxies celianhamon.fr to this container.
FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile

# Only what is listed here becomes public. Adding a folder (img/ for a portrait, say)
# means adding a COPY line for it.
COPY index.html sw.js CV_Celian_Hamon_FR.pdf /srv/
COPY css /srv/css
COPY js /srv/js

USER nobody
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
