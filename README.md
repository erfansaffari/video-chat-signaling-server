# Video Chat Signaling Server

WebRTC signaling server for 1v1 video chat application. Handles user matching and WebRTC signal forwarding using Socket.io.

## 📦 Installation

```bash
npm install
```

## 🚀 Running Locally

```bash
# Development
npm start

# Or with environment variables
PORT=3001 npm start
```

## 📝 Environment Variables

Create a `.env` file:

```env
PORT=3001
NODE_ENV=development
```

## 🔌 Socket.io Events

### Client → Server

- **join-queue**: Add user to waiting queue
- **signal**: Forward WebRTC signal to peer
  ```javascript
  { to: 'socketId', signal: signalData }
  ```
- **next**: Skip to next person
- **leave**: Explicitly leave the session

### Server → Client

- **matched**: User has been paired
  ```javascript
  { partnerId: 'socketId', initiator: boolean, roomId: 'room-id' }
  ```
- **signal**: Receive WebRTC signal from peer
  ```javascript
  { from: 'socketId', signal: signalData }
  ```
- **peer-left**: Current partner disconnected

## 🏗️ Architecture

```
User A                  Server                  User B
  │                       │                       │
  ├──join-queue──────────►│◄──────join-queue─────┤
  │                       │                       │
  │◄─────matched──────────┤─────matched──────────►│
  │                       │                       │
  ├──signal(offer)───────►│──────signal(offer)───►│
  │                       │                       │
  │◄──signal(answer)──────┤◄─────signal(answer)───┤
  │                       │                       │
  │◄──────────────WebRTC Direct Connection──────►│
```

## 🌐 API Endpoints

### GET /
Health check with server stats
```json
{
  "status": "ok",
  "message": "Video Chat Signaling Server",
  "stats": {
    "waitingQueue": 2,
    "activePairs": 5,
    "totalConnections": 12
  }
}
```

### GET /health
Simple health check
```json
{
  "status": "healthy"
}
```

## 🐛 Debugging

The server logs detailed information about:
- New connections
- Queue operations
- User matching
- Signal forwarding
- Disconnections

Example console output:
```
🔌 New connection: abc123
→ abc123 added to queue. Queue length: 1
✓ Matched users: abc123 <-> def456 in room room-123456
📡 Forwarding signal from abc123 to def456
```

## 🔧 Configuration

### CORS

Default: Allows all origins
```javascript
cors: {
  origin: "*",
  methods: ["GET", "POST"]
}
```

For production, restrict to your frontend domain:
```javascript
cors: {
  origin: "https://your-frontend.onrender.com",
  methods: ["GET", "POST"]
}
```

## 🚢 Deployment

### Render

1. Push to GitHub
2. Create new Web Service on Render
3. Connect repository
4. Render auto-detects Node.js from `package.json`
5. Or use `render.yaml` for configuration

### Using render.yaml

```yaml
services:
  - type: web
    name: video-chat-signaling
    env: node
    buildCommand: npm install
    startCommand: npm start
```

### Using Dockerfile

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3001
CMD ["npm", "start"]
```

## 📊 Data Structures

### waitingQueue
Array of socket IDs waiting to be matched
```javascript
['socket-id-1', 'socket-id-2']
```

### activePairs
Map of socket IDs to their partner IDs
```javascript
Map {
  'socket-id-1' => 'socket-id-2',
  'socket-id-2' => 'socket-id-1'
}
```

### rooms
Map of room IDs to arrays of socket IDs
```javascript
Map {
  'room-123' => ['socket-id-1', 'socket-id-2']
}
```

## 🔒 Security Considerations

- Add rate limiting for production
- Implement connection limits per IP
- Add authentication if needed
- Monitor for abuse
- Log suspicious activity

## 📈 Scaling

For production with many users:
- Use Redis for shared state across multiple server instances
- Implement Redis Adapter for Socket.io
- Add load balancing
- Monitor memory usage and connection counts

## 🧪 Testing

Test with curl:
```bash
# Health check
curl http://localhost:3001/health

# Server stats
curl http://localhost:3001/
```

Test Socket.io connection:
```javascript
const io = require('socket.io-client');
const socket = io('http://localhost:3001');

socket.on('connect', () => {
  console.log('Connected:', socket.id);
  socket.emit('join-queue');
});

socket.on('matched', (data) => {
  console.log('Matched with:', data);
});
```

## 📝 License

MIT

