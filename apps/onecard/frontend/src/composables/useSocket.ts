import { ref } from 'vue'
import { io, Socket } from 'socket.io-client'

export type Suit = 'S' | 'H' | 'D' | 'C' | 'J'
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'COLOR' | 'BLACK'

export interface Card {
  suit: Suit
  rank: Rank
  id: string
}

export interface Player {
  id: string
  name: string
  hand: Card[]
  isConnected: boolean
  isOneCardReady: boolean
}

export interface GameState {
  roomId: string
  status: 'waiting' | 'playing' | 'finished'
  players: Player[]
  currentPlayerIndex: number
  direction: 1 | -1
  deck: Card[]
  discardPile: Card[]
  currentSuit: Suit
  attackStack: number
  winner: string | null
  lastMessage: string
}

const socket = ref<Socket | null>(null)
const gameState = ref<GameState | null>(null)
const errorMsg = ref<string>('')
const playerId = ref<string>('')

export const useSocket = () => {
  if (!socket.value) {
    // In standalone Vite dev (5173), connect to localhost:8004. Otherwise connect to same host/origin
    const serverUrl = (window.location.hostname === 'localhost' && window.location.port === '5173') ? 'http://localhost:8004' : '/'
    socket.value = io(serverUrl, {
      path: '/onecard/socket.io/'
    })

    socket.value.on('connect', () => {
      playerId.value = socket.value!.id || ''
    })

    socket.value.on('gameState', (state: GameState) => {
      gameState.value = state
      errorMsg.value = '' // Clear errors on success
    })

    socket.value.on('error', (msg: string) => {
      errorMsg.value = msg
      setTimeout(() => errorMsg.value = '', 3000)
    })
  }

  const joinRoom = (roomId: string, playerName: string) => {
    socket.value?.emit('joinRoom', { roomId, playerName })
  }

  const startGame = (roomId: string) => {
    socket.value?.emit('startGame', roomId)
  }

  const playCard = (roomId: string, cardId: string, declaredSuit?: Suit) => {
    socket.value?.emit('playCard', { roomId, cardId, declaredSuit })
  }

  const drawCard = (roomId: string) => {
    socket.value?.emit('drawCard', roomId)
  }

  return {
    socket,
    gameState,
    errorMsg,
    playerId,
    joinRoom,
    startGame,
    playCard,
    drawCard
  }
}
