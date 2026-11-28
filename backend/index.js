require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const { sequelize } = require('./src/models');
const { initSocket } = require('./src/utils/socket');

const authRoutes = require('./src/routes/auth');
const consultationRoutes = require('./src/routes/consultations');
const prescriptionRoutes = require('./src/routes/prescriptions');
const adminRoutes = require('./src/routes/admin');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:3000', methods: ['GET', 'POST'] },
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'src/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

initSocket(io);

const PORT = process.env.PORT || 5000;

sequelize.sync({ alter: true })
  .then(() => {
    server.listen(PORT, () => {
      console.log(`\n🏥 Telemedicine backend running on port ${PORT}`);
      console.log(`📡 Socket.IO ready`);
      console.log(`🗄️  Database synced\n`);
    });
  })
  .catch((err) => {
    console.error('Database sync failed:', err);
    process.exit(1);
  });
