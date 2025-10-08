const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// Enable CORS for all origins (will restrict in production)
app.use(cors());

const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3001;

// Data structures for managing connections
const waitingQueue = []; // Users waiting to be matched
const activePairs = new Map(); // socketId -> partnerId mapping
const rooms = new Map(); // roomId -> [socketId1, socketId2]

// Helper function to create a room ID
function createRoomId() {
  return `room-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Helper function to match two users
function matchUsers(userId1, userId2) {
  const roomId = createRoomId();
  
  // Store the pair
  activePairs.set(userId1, userId2);
  activePairs.set(userId2, userId1);
  rooms.set(roomId, [userId1, userId2]);
  
  // Join both sockets to the room
  io.sockets.sockets.get(userId1)?.join(roomId);
  io.sockets.sockets.get(userId2)?.join(roomId);
  
  console.log(`✓ Matched users: ${userId1} <-> ${userId2} in room ${roomId}`);
  
  // Notify both users they've been matched
  // First user is the initiator (creates WebRTC offer)
  io.to(userId1).emit('matched', { 
    partnerId: userId2, 
    initiator: true,
    roomId 
  });
  
  io.to(userId2).emit('matched', { 
    partnerId: userId1, 
    initiator: false,
    roomId 
  });
}

// Helper function to remove user from queue
function removeFromQueue(socketId) {
  const index = waitingQueue.indexOf(socketId);
  if (index > -1) {
    waitingQueue.splice(index, 1);
    console.log(`→ Removed ${socketId} from queue. Queue length: ${waitingQueue.length}`);
    return true;
  }
  return false;
}

// Helper function to cleanup user connection
function cleanupUser(socketId) {
  // Remove from queue
  removeFromQueue(socketId);
  
  // Check if user has a partner
  const partnerId = activePairs.get(socketId);
  if (partnerId) {
    console.log(`✗ User ${socketId} disconnected from partner ${partnerId}`);
    
    // Notify partner
    io.to(partnerId).emit('peer-left');
    
    // Clean up the pair
    activePairs.delete(socketId);
    activePairs.delete(partnerId);
    
    // Remove from rooms
    rooms.forEach((users, roomId) => {
      if (users.includes(socketId)) {
        rooms.delete(roomId);
      }
    });
  }
}

io.on('connection', (socket) => {
  console.log(`\n🔌 New connection: ${socket.id}`);
  
  // EVENT: User joins the waiting queue
  socket.on('join-queue', () => {
    console.log(`→ ${socket.id} joining queue`);
    
    // Don't add if already in queue
    if (waitingQueue.includes(socket.id)) {
      console.log(`⚠ ${socket.id} already in queue`);
      return;
    }
    
    // Don't add if already paired
    if (activePairs.has(socket.id)) {
      console.log(`⚠ ${socket.id} already paired`);
      return;
    }
    
    // Add to queue
    waitingQueue.push(socket.id);
    console.log(`✓ ${socket.id} added to queue. Queue length: ${waitingQueue.length}`);
    
    // Try to match if 2+ users waiting
    if (waitingQueue.length >= 2) {
      const user1 = waitingQueue.shift();
      const user2 = waitingQueue.shift();
      matchUsers(user1, user2);
    } else {
      console.log(`⏳ ${socket.id} waiting for a match...`);
    }
  });
  
  // EVENT: Forward WebRTC signals between peers
  socket.on('signal', (data) => {
    const { to, signal } = data;
    
    if (!to || !signal) {
      console.log(`⚠ Invalid signal data from ${socket.id}`);
      return;
    }
    
    console.log(`📡 Forwarding signal from ${socket.id} to ${to}`);
    io.to(to).emit('signal', {
      from: socket.id,
      signal: signal
    });
  });
  
  // EVENT: User wants to skip to next person
  socket.on('next', () => {
    console.log(`⏭ ${socket.id} clicked Next`);
    
    const partnerId = activePairs.get(socket.id);
    
    if (partnerId) {
      // Notify partner that user left
      io.to(partnerId).emit('peer-left');
      
      // Clean up the pair
      activePairs.delete(socket.id);
      activePairs.delete(partnerId);
      
      // Remove from rooms
      rooms.forEach((users, roomId) => {
        if (users.includes(socket.id)) {
          rooms.delete(roomId);
        }
      });
    }
    
    // Remove from queue if somehow still there
    removeFromQueue(socket.id);
    
    // Add back to queue to find new match
    waitingQueue.push(socket.id);
    console.log(`✓ ${socket.id} added back to queue. Queue length: ${waitingQueue.length}`);
    
    // Try to match with someone
    if (waitingQueue.length >= 2) {
      const user1 = waitingQueue.shift();
      const user2 = waitingQueue.shift();
      matchUsers(user1, user2);
    }
  });
  
  // EVENT: User disconnects
  socket.on('disconnect', () => {
    console.log(`\n🔌 Disconnected: ${socket.id}`);
    cleanupUser(socket.id);
    console.log(`Current queue length: ${waitingQueue.length}`);
    console.log(`Active pairs: ${activePairs.size / 2}`);
  });
  
  // EVENT: Explicit leave/stop
  socket.on('leave', () => {
    console.log(`👋 ${socket.id} explicitly left`);
    cleanupUser(socket.id);
  });
});

// Basic health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Video Chat Signaling Server',
    stats: {
      waitingQueue: waitingQueue.length,
      activePairs: activePairs.size / 2,
      totalConnections: io.engine.clientsCount
    }
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

server.listen(PORT, () => {
  console.log(`\n🚀 Signaling server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Ready to accept connections!\n`);
});

