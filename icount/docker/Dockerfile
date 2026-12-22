FROM node:24.24.0-bookworm-slim AS n24
FROM node:22.24.0-bookworm-slim AS n22
FROM node:26.15.1-bookworm-slim AS n26
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends valgrind gcc libc6-dev libstdc++6 libatomic1 ca-certificates libc6-dbg && rm -rf /var/lib/apt/lists/*
COPY --from=n22 /usr/local/bin/node /opt/node22
COPY --from=n24 /usr/local/bin/node /opt/node24
COPY --from=n26 /usr/local/bin/node /opt/node26
COPY --from=n24 /usr/local/include/node /opt/include/node
COPY cg.c /opt/cg.c
RUN gcc -O2 -shared -fPIC -I/opt/include/node /opt/cg.c -o /opt/cg.node
