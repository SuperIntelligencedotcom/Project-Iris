require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const { sequelize } = require('./src/models');
const { initSocket } = require('./src/utils/socket');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:3000', methods: ['GET','POST','PATCH'] },
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'src/uploads')));

app.use('/api/auth',          require('./src/routes/auth'));
app.use('/api/patients',      require('./src/routes/patients'));
app.use('/api/doctors',       require('./src/routes/doctors'));
app.use('/api/appointments',  require('./src/routes/appointments'));
app.use('/api/consultations', require('./src/routes/consultations'));
app.use('/api/prescriptions', require('./src/routes/prescriptions'));
app.use('/api/referrals',     require('./src/routes/referrals'));
app.use('/api/payments',      require('./src/routes/payments'));
app.use('/api/admin',         require('./src/routes/admin'));
app.use('/api/ai',            require('./src/routes/ai'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

initSocket(io);

const PORT = process.env.PORT || 5001;

sequelize.sync({ alter: false })
  .then(() => {
    server.listen(PORT, () => {
      console.log(`\n🏥 Telemedicine backend on port ${PORT}`);
    });
  })
  .catch((err) => { console.error('DB sync failed:', err.message); process.exit(1); });
