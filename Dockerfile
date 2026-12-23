FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node server.js globals.js ./
COPY --chown=node:node ext ./ext
COPY --chown=node:node public ./public
COPY --chown=node:node server ./server
COPY --chown=node:node views ./views

RUN mkdir -p /data && chown node:node /data

USER node

ENV KUGELFUHR_DATA_DIR=/data
VOLUME ["/data"]

EXPOSE 3033

CMD ["node", "server.js"]
