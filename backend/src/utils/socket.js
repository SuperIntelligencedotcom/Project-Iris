const { Message, Consultation, User } = require('../models');
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../services/secret');

// Held so routes can push to clients without threading `io` through every
// handler. A queue that only updates on refresh is a queue a doctor stops
// trusting.
let ioRef = null;

function initSocket(io) {
  ioRef = io;
  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const decoded = jwt.verify(token, jwtSecret);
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

    // A personal room, so a call offer reaches one patient and not the whole
    // platform, and a role room so queue changes reach every clinician.
    socket.join(`user:${socket.userId}`);
    if (['doctor', 'nurse', 'health_worker', 'admin'].includes(socket.userRole)) {
      socket.join('clinicians');
    }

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

/**
 * Push an event out of a route.
 *
 * @param {string} event
 * @param {object} payload
 * @param {object} [opts]
 * @param {string} [opts.toUser]   a single user id
 * @param {boolean} [opts.toClinicians]  every connected clinician
 * When neither target is given, clinicians get it — every event defined so
 * far is queue news.
 */
function emit(event, payload, opts = {}) {
  if (!ioRef) return;
  const { toUser, toClinicians } = opts;
  if (toUser) ioRef.to(`user:${toUser}`).emit(event, payload);
  if (toClinicians || !toUser) ioRef.to('clinicians').emit(event, payload);
}

module.exports = { initSocket, emit };
