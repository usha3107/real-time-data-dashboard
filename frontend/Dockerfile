# Stage 1: Build the React application
FROM node:18-alpine AS build

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

# Build-time environment variable declarations passed via docker-compose
ARG VITE_API_URL
ARG VITE_POLL_INTERVAL_MS
ARG VITE_MAX_RETRIES
ARG VITE_BASE_DELAY_MS
ARG VITE_FAILURE_THRESHOLD
ARG VITE_RESET_TIMEOUT_MS

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_POLL_INTERVAL_MS=$VITE_POLL_INTERVAL_MS
ENV VITE_MAX_RETRIES=$VITE_MAX_RETRIES
ENV VITE_BASE_DELAY_MS=$VITE_BASE_DELAY_MS
ENV VITE_FAILURE_THRESHOLD=$VITE_FAILURE_THRESHOLD
ENV VITE_RESET_TIMEOUT_MS=$VITE_RESET_TIMEOUT_MS

RUN npm run build

# Stage 2: Serve the compiled SPA assets via Nginx
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
