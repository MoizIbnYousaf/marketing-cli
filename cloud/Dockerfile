FROM oven/bun:1-alpine

WORKDIR /app

COPY cloud/package.json cloud/tsconfig.json ./
COPY cloud/migrations ./migrations
COPY cloud/src ./src

RUN printf '#!/bin/sh\nexec bun /app/src/index.ts "$@"\n' > /usr/local/bin/mktg-cloud \
  && chmod +x /usr/local/bin/mktg-cloud \
  && mkdir -p /var/data

ENV NODE_ENV=production
ENV PORT=8080
ENV MKTG_CLOUD_MODE=single-node
ENV STORAGE_BACKEND=sqlite
ENV SQLITE_PATH=/var/data/mktg-cloud.db

EXPOSE 8080

CMD ["/usr/local/bin/mktg-cloud", "serve"]
