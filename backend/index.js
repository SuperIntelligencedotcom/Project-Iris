require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const { buildApp } = require('./src/app');
const { sequelize } = require('./src/models');
const { initSocket } = require('./src/utils/socket');
const worldHealth = require('./src/services/worldHealth');

const app = buildApp();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:3000', methods: ['GET', 'POST', 'PATCH'] },
});

initSocket(io);

const PORT = process.env.PORT || 5001;

// SQLite cannot `alter` a table that other tables reference: Sequelize works
// around it by creating a *_backup copy and dropping the original, which fails
// on foreign keys (and leaves a half-built backup behind on the next run).
// Plain sync() creates any missing tables and leaves a seeded database alone —
// which is exactly what the demo needs after `node seed.js`.
// Postgres tolerates alter, so keep it there for schema drift during the demo.
const syncOptions = process.env.DATABASE_URL ? { alter: true } : {};
sequelize.sync(syncOptions)
  .then(() => {
    server.listen(PORT, () => {
      console.log(`\n◉ Iris backend on port ${PORT}`);
      // The world-health research loop. Nothing in a request path waits on
      // it; it fills a cache the priority engine reads.
      worldHealth.start();
    });
  })
  .catch((err) => {
    console.error('Database sync failed:', err.message);
    console.error('If the local SQLite file is from an older schema, rebuild the demo world with: node seed.js');
    process.exit(1);
  });
