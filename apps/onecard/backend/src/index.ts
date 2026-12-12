import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import fs from 'fs'
import path from 'path'
import { GameManager } from './game'

const app = express()
app.use(cors())

const staticDir = fs.existsSync(path.join(__dirname, '../public'))
  ? path.join(__dirname, '../public')
  : path.join(__dirname, '../../frontend/dist')

app.use('/onecard', express.static(staticDir))
app.use(express.static(staticDir))

const httpServer = createServer(app)
const io = new Server(httpServer, {
  path: '/onecard/socket.io/',
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
})

const gameManager = new GameManager()

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id)

  socket.on('joinRoom', ({ roomId, playerName }) => {
    try {
      const game = gameManager.joinGame(roomId, socket.id, playerName)
      socket.join(roomId)
      io.to(roomId).emit('gameState', game)
    } catch (e: any) {
      socket.emit('error', e.message)
    }
  })

  socket.on('startGame', (roomId) => {
    try {
      const game = gameManager.startGame(roomId)
      io.to(roomId).emit('gameState', game)
    } catch (e: any) {
      socket.emit('error', e.message)
    }
  })

  socket.on('playCard', ({ roomId, cardId, declaredSuit }) => {
    try {
      const game = gameManager.playCard(roomId, socket.id, cardId, declaredSuit)
      io.to(roomId).emit('gameState', game)
    } catch (e: any) {
      socket.emit('error', e.message)
    }
  })

  socket.on('drawCard', (roomId) => {
    try {
      const game = gameManager.drawCard(roomId, socket.id)
      io.to(roomId).emit('gameState', game)
    } catch (e: any) {
      socket.emit('error', e.message)
    }
  })

  socket.on('disconnecting', () => {
    console.log('Client disconnecting:', socket.id)
    // Find rooms and leave
    socket.rooms.forEach(roomId => {
      if (roomId !== socket.id) {
        gameManager.leaveGame(roomId, socket.id)
        const game = gameManager.getGame(roomId)
        if (game) io.to(roomId).emit('gameState', game)
      }
    })
  })

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id)
  })
})

app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/onecard/socket.io')) {
    return res.sendFile(path.join(staticDir, 'index.html'))
  }
  next()
})

const PORT = process.env.PORT || 8004
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})
