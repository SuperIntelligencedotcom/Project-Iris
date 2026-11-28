require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const { buildApp, allowedOrigin } = require('./src/app');
const { sequelize } = require('./src/models');
const { initSocket } = require('./src/utils/socket');
const worldHealth = require('./src/services/worldHealth');

const app = buildApp();
const server = http.createServer(app);
const io = new Server(server, {
  // The same rule as the HTTP app, so the socket never fails where the API
  // works. buildApp exports the check rather than duplicating the regex.
  cors: { origin: allowedOrigin, methods: ['GET', 'POST', 'PATCH'], credentials: true },
});

initSocket(io);

const PORT = process.env.PORT || 5001;

sequelize.sync({ alter: false })
  .then(() => {
    server.listen(PORT, () => {
      console.log(`\n◉ Iris backend on port ${PORT}`);
      // The world-health research loop. Nothing in a request path waits on
      // it; it fills a cache the priority engine reads.
      worldHealth.start();
    });
  })
  .catch((err) => {
    console.error('Database sync failed:', err);
    process.exit(1);
  });
