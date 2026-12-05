# Single-container build of the whole app (frontend + API) for docker run and Cloud Run.
# Stage 1: build the React app
FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: API that also serves the built frontend from ./public
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY --from=frontend /frontend/dist ./public
USER node
EXPOSE 8080
ENV PORT=8080
CMD ["node", "src/index.js"]
