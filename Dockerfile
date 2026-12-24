FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci && VITE_CF_PLANS=1 npm run build && npm prune --omit=dev

FROM python:3.12-slim-bookworm
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends nginx libstdc++6 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY ai/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app /app
COPY deploy/railway/nginx.conf /etc/nginx/nginx.conf
EXPOSE 8080
CMD ["bash", "/app/deploy/railway/start.sh"]
