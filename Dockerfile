FROM node:20-alpine AS base
RUN npm i -g pnpm
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY prisma ./prisma
RUN npx prisma generate

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS production
RUN apk add --no-cache tini
WORKDIR /app
RUN addgroup -g 1001 -S reos && adduser -S reos -u 1001
COPY --chown=reos:reos --from=build /app/dist ./dist
COPY --chown=reos:reos --from=build /app/node_modules ./node_modules
COPY --chown=reos:reos --from=build /app/prisma ./prisma
COPY --chown=reos:reos --from=build /app/package.json ./
USER reos
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/src/main"]
