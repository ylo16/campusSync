# Stage 1: build the React app
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: serve it with nginx and proxy /api to the backend
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# The nginx image runs envsubst on /etc/nginx/templates/*.template at start-up.
# Only the variables listed here are substituted, so nginx's own $variables survive.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
ENV NGINX_ENVSUBST_FILTER="PORT|BACKEND_URL|DNS_RESOLVER" \
    PORT=8080 \
    BACKEND_URL=http://backend:4000 \
    DNS_RESOLVER=127.0.0.11
EXPOSE 8080
