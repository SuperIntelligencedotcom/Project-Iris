const { Message, Consultation, User } = require('../models');
const jwt = require('jsonwebtoken');

function initSocket(io) {
  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', async (socket) => {
    console.log(`🔌 User connected: ${socket.userId}`);

    // Mark user online
    await User.update({ isOnline: true }, { where: { id: socket.userId } });

    // Join a consultation room
    socket.on('join-room', ({ roomId }) => {
      socket.join(roomId);
      socket.to(roomId).emit('peer-joined', { userId: socket.userId });
      console.log(`👥 ${socket.userId} joined room ${roomId}`);
    });

    // WebRTC signalling
    socket.on('webrtc-offer', ({ roomId, offer }) => {
      socket.to(roomId).emit('webrtc-offer', { offer, from: socket.userId });
    });
    socket.on('webrtc-answer', ({ roomId, answer }) => {
      socket.to(roomId).emit('webrtc-answer', { answer, from: socket.userId });
    });
    socket.on('webrtc-ice', ({ roomId, candidate }) => {
      socket.to(roomId).emit('webrtc-ice', { candidate, from: socket.userId });
    });

    // Connection quality degradation
    socket.on('connection-quality', ({ roomId, quality }) => {
      // quality: 'good' | 'poor' | 'offline'
      socket.to(roomId).emit('peer-quality-changed', { userId: socket.userId, quality });
    });

    // Chat messages
    socket.on('send-message', async ({ consultationId, content, type = 'text', offlineId }) => {
      try {
        const consultation = await Consultation.findByPk(consultationId);
        if (!consultation) return;

        const message = await Message.create({
          consultationId,
          senderId: socket.userId,
          content,
          type,
          deliveredOffline: false,
        });

        io.to(consultation.roomId).emit('new-message', { ...message.toJSON(), offlineId });
      } catch (err) {
        socket.emit('message-error', { error: err.message });
      }
    });

    // Typing indicator
    socket.on('typing', ({ roomId }) => {
      socket.to(roomId).emit('peer-typing', { userId: socket.userId });
    });

    // Disconnect
    socket.on('disconnect', async () => {
      await User.update({ isOnline: false }, { where: { id: socket.userId } });
      console.log(`❌ User disconnected: ${socket.userId}`);
    });
  });
}

module.exports = { initSocket };
