# Imagem do Toca (API + interface) e do simulador de tráfego.
#   docker build --target app -t toca .
#   docker build --target simulador -t toca-simulador .

FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY simulador/package.json simulador/

# ---- build da API e da interface ----
FROM base AS build
RUN npm ci
COPY tsconfig.base.json ./
COPY apps ./apps
RUN npm run build && npm prune --omit=dev

# ---- imagem final do Toca ----
FROM node:22-alpine AS app
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/servidor.js"]

# ---- simulador de tráfego ----
FROM base AS simulador
RUN npm ci --workspace simulador --include-workspace-root=false
COPY tsconfig.base.json ./
COPY simulador ./simulador
USER node
CMD ["npm", "start", "--workspace", "simulador"]
