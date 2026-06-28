FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json tsconfig.json ./

RUN npm install

COPY server.ts ./

EXPOSE 5000

CMD ["npm", "start"]
