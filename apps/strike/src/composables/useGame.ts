import { reactive, computed, ref } from 'vue'
import confetti from 'canvas-confetti'
import { io, Socket } from 'socket.io-client'
import { useSound } from './useSound'
import {
  DIE_HALF,
  quaternionForFace,
  simulateLocalThrow,
  type DieLaunchState,
  type QuatLike,
  type Vec3Like
} from '../engine/physicsWorld'

export type DieFace = 2 | 3 | 4 | 5 | 6 | 'X'

export interface ArenaDie {
  id: string
  face: DieFace
  isNew?: boolean
  isBumped?: boolean
  isMatched?: boolean
  isDestroyed?: boolean
  pos?: Vec3Like
  quat?: QuatLike
}

export interface Player {
  id: string | number
  token?: string
  name: string
  diceCount: number
  isEliminated: boolean
  isHost?: boolean
  connected?: boolean
}

export interface GameLog {
  id: string
  text: string
}

export interface EmojiBubble {
  id: string
  playerId: string | number
  playerName: string
  emoji: string
}

export interface ThrowAnimationPayload {
  seq: number
  existingPoses: Array<{ id: string; pos: Vec3Like; quat: QuatLike; prevFace: DieFace }>
  launchStates: DieLaunchState[]
  strikeImpact: boolean
  settledDice: ArenaDie[]
}

export interface GameState {
  mode: 'local' | 'online' | 'ai'
  status: 'menu' | 'waiting_lobby' | 'playing' | 'gameover'
  players: Player[]
  currentPlayerIndex: number
  arenaDice: ArenaDie[]
  winner: Player | null
  message: string
  turnState: 'waiting_to_roll' | 'can_pass_or_roll' | 'rolling' | 'resolving'
  matchedFaces: DieFace[]
  floatingMsg: string
  roomCode: string
  maxPlayers: number
  strikeImpact: boolean
  myPlayerId: string | number
  hostId: string | number
  logs: GameLog[]
}

const SESSION_ROOM_KEY = 'strike-active-room'
const SESSION_TOKEN_KEY = 'strike-player-token'

function getOrCreatePlayerToken(): string {
  try {
    let token = sessionStorage.getItem(SESSION_TOKEN_KEY)
    if (!token) {
      token = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `tk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    }
    return token
  } catch (_e) {
    return `tk-${Math.random().toString(36).slice(2, 10)}`
  }
}

let dieSeq = 0
function nextDieId(): string {
  dieSeq = (dieSeq + 1) % 1000000
  return `local-${Date.now().toString(36)}-${dieSeq}`
}

function createDie(face: DieFace, opts: Partial<ArenaDie> = {}): ArenaDie {
  return {
    id: nextDieId(),
    face,
    isNew: Boolean(opts.isNew),
    isBumped: Boolean(opts.isBumped),
    isMatched: false,
    isDestroyed: false,
    pos: opts.pos ?? { x: 0, y: DIE_HALF + 0.01, z: 0 },
    quat: opts.quat ?? quaternionForFace(face, 0.35)
  }
}

function getStartingDiceCount(playerCount: number): number {
  if (playerCount <= 2) return 8
  if (playerCount === 3) return 7
  if (playerCount === 4) return 6
  return 5
}

const state = reactive<GameState>({
  mode: 'local',
  status: 'menu',
  players: [],
  currentPlayerIndex: 0,
  arenaDice: [],
  winner: null,
  message: '',
  turnState: 'waiting_to_roll',
  matchedFaces: [],
  floatingMsg: '',
  roomCode: '',
  maxPlayers: 4,
  strikeImpact: true,
  myPlayerId: 1,
  hostId: 1,
  logs: []
})

const emojiBubbles = ref<EmojiBubble[]>([])
const toastBanner = ref('')
const socketConnected = ref(false)
const activeThrowAnimation = ref<ThrowAnimationPayload | null>(null)
const liveTelemetryMsg = ref('')
const currentAim = reactive<{
  targetX: number
  targetZ: number
  power: number
  lockedFace: DieFace | null
}>({
  targetX: 0,
  targetZ: 0,
  power: 0.68,
  lockedFace: null
})

let throwSeq = 0
let socket: Socket | null = null
let activeTimers: number[] = []
let toastTimer: number | undefined
let telemetryTimer: number | undefined

const sound = useSound()

const notify = (msg: string) => {
  toastBanner.value = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastBanner.value = ''
  }, 3000)
}

const setLiveTelemetry = (msg: string) => {
  liveTelemetryMsg.value = msg
  if (telemetryTimer) window.clearTimeout(telemetryTimer)
  telemetryTimer = window.setTimeout(() => {
    liveTelemetryMsg.value = ''
  }, 1500)
}

const scheduleLocal = (fn: () => void, ms: number) => {
  const id = window.setTimeout(fn, ms)
  activeTimers.push(id)
  return id
}

const clearAllLocalTimers = () => {
  activeTimers.forEach((id) => window.clearTimeout(id))
  activeTimers = []
}

const rollDie = (): DieFace => {
  const faces: DieFace[] = [2, 3, 4, 5, 6, 'X']
  return faces[Math.floor(Math.random() * faces.length)]
}

const pushLocalLog = (text: string) => {
  state.logs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text
  })
  if (state.logs.length > 8) state.logs.length = 8
}

const fireConfetti = () => {
  try {
    confetti({
      particleCount: 75,
      spread: 68,
      origin: { y: 0.62 }
    })
  } catch (_e) {}
}

const triggerHaptic = (pattern: number | number[] = 30) => {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern)
    }
  } catch (_e) {}
}

const addEmojiBubble = (playerId: string | number, playerName: string, emoji: string) => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  emojiBubbles.value.push({ id, playerId, playerName, emoji })
  window.setTimeout(() => {
    emojiBubbles.value = emojiBubbles.value.filter((b) => b.id !== id)
  }, 2400)
}

const checkWinCondition = (): boolean => {
  const activePlayers = state.players.filter((p) => !p.isEliminated)
  if (activePlayers.length === 1) {
    state.status = 'gameover'
    state.winner = activePlayers[0]
    state.message = `🏆 ${activePlayers[0].name} 님이 최종 우승했습니다!`
    pushLocalLog(state.message)
    sound.playVictory()
    fireConfetti()
    return true
  } else if (activePlayers.length === 0) {
    state.status = 'gameover'
    state.winner = null
    state.message = '무승부! 모든 플레이어가 탈락했습니다.'
    pushLocalLog(state.message)
    return true
  }
  return false
}

const getNextActivePlayerIndex = (currentIndex: number): number => {
  let nextIdx = (currentIndex + 1) % state.players.length
  let guard = 0
  while (state.players[nextIdx].isEliminated && guard < state.players.length) {
    nextIdx = (nextIdx + 1) % state.players.length
    guard++
  }
  return nextIdx
}

export const useGame = () => {
  const setAimParams = (
    targetX: number,
    targetZ: number,
    power?: number,
    lockedFace: DieFace | null = null
  ) => {
    currentAim.targetX = targetX
    currentAim.targetZ = targetZ
    if (typeof power === 'number') {
      currentAim.power = Math.max(0.15, Math.min(1.0, power))
    }
    currentAim.lockedFace = lockedFace
  }

  const setPower = (power: number) => {
    currentAim.power = Math.max(0.15, Math.min(1.0, power))
  }

  const nextTurn = () => {
    if (state.status !== 'playing') return

    const currentPlayer = state.players[state.currentPlayerIndex]
    if (currentPlayer && currentPlayer.diceCount <= 0 && !currentPlayer.isEliminated) {
      currentPlayer.isEliminated = true
      state.message = `${currentPlayer.name} 님이 모든 주사위를 잃고 탈락했습니다.`
      pushLocalLog(`💀 ${currentPlayer.name} 탈락`)
      sound.playEliminated()
    }

    if (checkWinCondition()) return

    state.currentPlayerIndex = getNextActivePlayerIndex(state.currentPlayerIndex)
    state.turnState = 'waiting_to_roll'
    state.matchedFaces = []
    state.floatingMsg = ''
    liveTelemetryMsg.value = ''
    currentAim.targetX = 0
    currentAim.targetZ = 0
    currentAim.lockedFace = null

    const nextPlayer = state.players[state.currentPlayerIndex]
    if (state.arenaDice.length === 0) {
      state.message = `투기장이 비었습니다! ${nextPlayer.name} 님은 남은 주사위를 모두 던져야 합니다 (ALL IN).`
    } else {
      state.message = `${nextPlayer.name} 님의 차례입니다. 조준점을 맞춰 던져보세요!`
    }

    if (state.mode === 'ai' && nextPlayer.name.startsWith('AI ') && !nextPlayer.isEliminated) {
      scheduleLocal(handleAiTurn, 850)
    } else if (state.mode === 'ai' && nextPlayer.id === 1) {
      sound.playTurnPing()
      triggerHaptic(25)
    }
  }

  const evaluateArena = (
    currentPlayer: Player,
    bumpedEvents: Array<{ id: string; prevFace: DieFace; nextFace: DieFace }> = [],
    wasAllIn = false,
    throwCount = 1
  ) => {
    if (state.status !== 'playing') return

    const newFaces = state.arenaDice.filter((d) => d.isNew).map((d) => d.face)
    if (wasAllIn) {
      pushLocalLog(`🔥 ${currentPlayer.name} ALL IN (${throwCount}개) → [${newFaces.join(', ')}]`)
    } else if (bumpedEvents.length > 0) {
      const first = bumpedEvents[0]
      const extra = bumpedEvents.length > 1 ? ` 외 ${bumpedEvents.length - 1}건` : ''
      pushLocalLog(`💥 ${currentPlayer.name} [${newFaces[0] ?? '?'}] · 충돌 ${first.prevFace}→${first.nextFace}${extra}`)
    } else {
      pushLocalLog(`🎲 ${currentPlayer.name} 투척 [${newFaces[0] ?? '?'}]`)
    }

    state.arenaDice.forEach((d) => {
      d.isNew = false
      d.isBumped = false
    })

    const counts: Record<string, number> = {}
    let xCount = 0
    state.arenaDice.forEach((d) => {
      if (d.face === 'X') {
        xCount++
      } else {
        counts[d.face] = (counts[d.face] || 0) + 1
      }
    })

    const matchedFacesList: DieFace[] = []
    let matchedDiceAmount = 0

    state.arenaDice.forEach((d) => {
      if (d.face === 'X') {
        d.isDestroyed = true
      } else if (counts[d.face] > 1) {
        d.isMatched = true
        matchedDiceAmount++
        if (!matchedFacesList.includes(d.face)) {
          matchedFacesList.push(d.face)
        }
      }
    })

    state.matchedFaces = matchedFacesList

    const commitEvaluation = () => {
      if (state.status !== 'playing') return

      state.arenaDice = state.arenaDice.filter((d) => !d.isDestroyed && !d.isMatched)
      state.matchedFaces = []

      if (matchedDiceAmount > 0) {
        currentPlayer.diceCount += matchedDiceAmount
        state.floatingMsg = `+${matchedDiceAmount} MATCH!`
        state.message = `🎉 ${currentPlayer.name} 님이 주사위 ${matchedDiceAmount}개를 회수했습니다!`
        pushLocalLog(`✨ ${currentPlayer.name} +${matchedDiceAmount}개 회수 (${matchedFacesList.join(', ')})`)
        fireConfetti()
        triggerHaptic([30, 40, 50])

        scheduleLocal(() => {
          nextTurn()
        }, 950)
      } else {
        if (xCount > 0) {
          state.floatingMsg = `✕ ${xCount}개 파괴`
          state.message = `'X' 주사위 ${xCount}개가 투기장에서 제거되었습니다.`
          pushLocalLog(`💥 'X' ${xCount}개 제거됨`)
        } else if (bumpedEvents.length > 0) {
          const b = bumpedEvents[0]
          state.message = `충돌 굴절 (${b.prevFace} → ${b.nextFace}) · 일치하는 숫자가 없습니다.`
        } else {
          state.message = '일치하는 숫자가 없습니다.'
        }

        if (currentPlayer.diceCount > 0) {
          state.turnState = 'can_pass_or_roll'
          if (state.mode === 'ai' && currentPlayer.name.startsWith('AI ')) {
            scheduleLocal(handleAiDecision, 820)
          }
        } else {
          state.turnState = 'resolving'
          scheduleLocal(() => {
            nextTurn()
          }, 900)
        }
      }
    }

    if (xCount > 0 || matchedDiceAmount > 0) {
      state.turnState = 'resolving'
      if (matchedDiceAmount > 0) {
        state.floatingMsg = `+${matchedDiceAmount} MATCH!`
        state.message = `매칭 성공! [${matchedFacesList.join(', ')}] 주사위 ${matchedDiceAmount}개를 회수합니다.`
        sound.playMatch(matchedDiceAmount)
      } else {
        state.floatingMsg = `✕ ${xCount}개 파괴`
        state.message = `'X' 주사위 ${xCount}개가 파괴됩니다!`
        sound.playXDestroy()
      }
      scheduleLocal(commitEvaluation, 720)
    } else {
      commitEvaluation()
    }
  }

  const handleAiTurn = () => {
    if (state.status !== 'playing') return
    const currentP = state.players[state.currentPlayerIndex]
    if (!currentP || !currentP.name.startsWith('AI ') || currentP.diceCount <= 0) return

    let targetX = (Math.random() - 0.5) * 0.65
    let targetZ = (Math.random() - 0.5) * 0.65
    let power = 0.58 + Math.random() * 0.34

    if (state.strikeImpact && state.arenaDice.length > 0 && Math.random() < 0.65) {
      const victim = state.arenaDice[Math.floor(Math.random() * state.arenaDice.length)]
      if (victim.pos) {
        targetX = victim.pos.x
        targetZ = victim.pos.z
        power = 0.78 + Math.random() * 0.20
      }
    }

    rollAction({ targetX, targetZ, power })
  }

  const handleAiDecision = () => {
    if (state.status !== 'playing' || state.turnState !== 'can_pass_or_roll') return
    const currentP = state.players[state.currentPlayerIndex]

    if (state.arenaDice.length === 0) {
      if (currentP.diceCount >= 4 && Math.random() < 0.5) {
        handleAiTurn()
      } else {
        passTurn()
      }
      return
    }

    const distinctFaces = new Set(state.arenaDice.map((d) => d.face).filter((f) => f !== 'X')).size
    const matchOdds = distinctFaces / 6
    const shouldPush =
      (matchOdds >= 0.5 && currentP.diceCount >= 2) ||
      (matchOdds >= 0.33 && currentP.diceCount >= 4 && Math.random() < 0.6)

    if (shouldPush) {
      handleAiTurn()
    } else {
      passTurn()
    }
  }

  // 1. Local Hotseat Game
  const startNewGame = (playerCount: number, customNames?: string[], strikeImpact = true) => {
    clearAllLocalTimers()
    activeThrowAnimation.value = null
    liveTelemetryMsg.value = ''
    state.mode = 'local'
    state.roomCode = ''
    state.strikeImpact = strikeImpact
    state.logs = []
    state.floatingMsg = ''
    state.matchedFaces = []

    const count = Math.min(5, Math.max(2, playerCount))
    const dicePerPlayer = getStartingDiceCount(count)
    state.players = Array.from({ length: count }).map((_, i) => ({
      id: i + 1,
      name: customNames?.[i]?.trim() || `플레이어 ${i + 1}`,
      diceCount: dicePerPlayer,
      isEliminated: false,
      connected: true
    }))

    state.currentPlayerIndex = 0
    state.winner = null
    state.status = 'playing'
    state.turnState = 'waiting_to_roll'

    let initialFace = rollDie()
    while (initialFace === 'X') initialFace = rollDie()
    state.arenaDice = [createDie(initialFace, { isNew: true })]
    state.message = `${state.players[0].name} 님의 차례입니다. 드래그해 조준하거나 던지세요!`
    pushLocalLog(`로컬 ${count}인 게임 시작 · 초기 주사위 [${initialFace}]`)
  }

  // 2. Single Player VS AI Game
  const startAiGame = (aiCount = 2, playerName = '나', strikeImpact = true) => {
    clearAllLocalTimers()
    activeThrowAnimation.value = null
    liveTelemetryMsg.value = ''
    state.mode = 'ai'
    state.roomCode = ''
    state.strikeImpact = strikeImpact
    state.logs = []
    state.floatingMsg = ''
    state.matchedFaces = []

    const clampedAi = Math.min(4, Math.max(1, aiCount))
    const totalPlayers = clampedAi + 1
    const dicePerPlayer = getStartingDiceCount(totalPlayers)

    state.players = [
      { id: 1, name: playerName.trim() || '나', diceCount: dicePerPlayer, isEliminated: false, connected: true },
      ...Array.from({ length: clampedAi }).map((_, i) => ({
        id: i + 2,
        name: `AI 봇 ${i + 1}`,
        diceCount: dicePerPlayer,
        isEliminated: false,
        connected: true
      }))
    ]

    state.myPlayerId = 1
    state.currentPlayerIndex = 0
    state.winner = null
    state.status = 'playing'
    state.turnState = 'waiting_to_roll'

    let initialFace = rollDie()
    while (initialFace === 'X') initialFace = rollDie()
    state.arenaDice = [createDie(initialFace, { isNew: true })]
    state.message = `${state.players[0].name} 님의 선공입니다. 드래그해 조준하거나 던지세요!`
    pushLocalLog(`AI 대전 (${totalPlayers}인) 시작 · 초기 주사위 [${initialFace}]`)
  }

  // 3. Roll Action (Physics-driven 3D launch)
  const rollAction = (opts?: { targetX?: number; targetZ?: number; power?: number }) => {
    if (state.status !== 'playing') return
    if (state.turnState === 'rolling' || state.turnState === 'resolving') return

    const targetX = typeof opts?.targetX === 'number' ? opts.targetX : currentAim.targetX
    const targetZ = typeof opts?.targetZ === 'number' ? opts.targetZ : currentAim.targetZ
    const power = typeof opts?.power === 'number'
      ? Math.max(0.15, Math.min(1.0, opts.power))
      : currentAim.power

    if (state.mode === 'online' && socket) {
      socket.emit('roll_action', {
        roomCode: state.roomCode,
        targetX,
        targetZ,
        power
      })
      return
    }

    const currentPlayer = state.players[state.currentPlayerIndex]
    if (!currentPlayer || currentPlayer.diceCount <= 0) return

    state.arenaDice.forEach((d) => {
      d.isNew = false
      d.isBumped = false
      d.isMatched = false
      d.isDestroyed = false
    })
    state.matchedFaces = []
    state.floatingMsg = ''
    liveTelemetryMsg.value = ''

    const isAllIn = state.arenaDice.length === 0
    const throwCount = isAllIn ? currentPlayer.diceCount : 1
    currentPlayer.diceCount = isAllIn ? 0 : currentPlayer.diceCount - 1

    const newDiceIds = Array.from({ length: throwCount }).map(() => nextDieId())
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0

    const sim = simulateLocalThrow({
      existingDice: state.arenaDice,
      newDiceIds,
      targetX,
      targetZ,
      power,
      strikeImpact: state.strikeImpact,
      seed
    })

    state.arenaDice = sim.settledDice
    state.turnState = 'rolling'
    state.message = isAllIn
      ? `${currentPlayer.name} 님이 남은 주사위 ${throwCount}개를 모두 던졌습니다! (ALL IN)`
      : `${currentPlayer.name} 님이 주사위를 투기장에 던졌습니다!`

    triggerHaptic(isAllIn ? 40 : 24)
    throwSeq++
    activeThrowAnimation.value = {
      seq: throwSeq,
      existingPoses: sim.existingPoses,
      launchStates: sim.launchStates,
      strikeImpact: state.strikeImpact,
      settledDice: sim.settledDice
    }

    scheduleLocal(() => {
      evaluateArena(currentPlayer, sim.bumpedEvents, isAllIn, throwCount)
    }, sim.settleMs)
  }

  // 4. Pass Turn Action
  const passTurn = () => {
    if (state.status !== 'playing' || state.turnState !== 'can_pass_or_roll') return

    if (state.mode === 'online' && socket) {
      socket.emit('pass_turn', { roomCode: state.roomCode })
      return
    }

    const currentPlayer = state.players[state.currentPlayerIndex]
    state.message = `${currentPlayer.name} 님이 턴을 넘겼습니다.`
    pushLocalLog(`⏭️ ${currentPlayer.name} 턴 넘김`)
    nextTurn()
  }

  // 5. Online Socket.IO Integration
  const updateFromOnlineRoom = (roomState: any) => {
    state.players = roomState.players || []
    state.currentPlayerIndex = roomState.currentPlayerIndex ?? 0
    state.arenaDice = roomState.arenaDice || []
    state.turnState = roomState.turnState || 'waiting_to_roll'
    state.matchedFaces = roomState.matchedFaces || []
    state.floatingMsg = roomState.floatingMsg || ''
    state.message = roomState.message || ''
    state.winner = roomState.winner || null
    state.maxPlayers = roomState.maxPlayers || 4
    state.strikeImpact = roomState.strikeImpact ?? true
    state.hostId = roomState.hostId || ''
    state.logs = roomState.logs || []
    if (roomState.code) {
      state.roomCode = roomState.code
    }
  }

  const initOnlineSocket = () => {
    if (socket) return socket
    socket = io({
      path: '/strike/socket.io'
    })

    socket.on('connect', () => {
      socketConnected.value = true
      if (socket?.id) {
        state.myPlayerId = socket.id
      }
      try {
        const savedRoom = sessionStorage.getItem(SESSION_ROOM_KEY)
        if (savedRoom && state.mode === 'online' && (state.status === 'waiting_lobby' || state.status === 'playing')) {
          socket?.emit('join_room', {
            roomCode: savedRoom,
            playerToken: getOrCreatePlayerToken()
          })
        }
      } catch (_e) {}
    })

    socket.on('disconnect', () => {
      socketConnected.value = false
    })

    socket.on('room_created', ({ roomCode, roomState, myPlayerId }) => {
      state.mode = 'online'
      state.roomCode = roomCode
      state.status = 'waiting_lobby'
      if (myPlayerId) state.myPlayerId = myPlayerId
      try {
        sessionStorage.setItem(SESSION_ROOM_KEY, roomCode)
      } catch (_e) {}
      updateFromOnlineRoom(roomState)
    })

    socket.on('room_joined', ({ roomCode, roomState, myPlayerId }) => {
      state.mode = 'online'
      state.roomCode = roomCode
      state.status = roomState.status === 'playing' ? 'playing' : 'waiting_lobby'
      if (myPlayerId) state.myPlayerId = myPlayerId
      try {
        sessionStorage.setItem(SESSION_ROOM_KEY, roomCode)
      } catch (_e) {}
      updateFromOnlineRoom(roomState)
    })

    socket.on('room_rejoined', ({ roomCode, roomState, myPlayerId }) => {
      state.mode = 'online'
      state.roomCode = roomCode
      state.status =
        roomState.status === 'playing'
          ? 'playing'
          : roomState.status === 'gameover'
            ? 'gameover'
            : 'waiting_lobby'
      if (myPlayerId) state.myPlayerId = myPlayerId
      updateFromOnlineRoom(roomState)
      notify(`방 ${roomCode}에 다시 연결되었습니다.`)
    })

    socket.on('room_updated', (roomState) => {
      updateFromOnlineRoom(roomState)
    })

    socket.on('returned_to_lobby', (roomState) => {
      activeThrowAnimation.value = null
      state.status = 'waiting_lobby'
      updateFromOnlineRoom(roomState)
    })

    socket.on('game_started', (roomState) => {
      activeThrowAnimation.value = null
      liveTelemetryMsg.value = ''
      state.status = 'playing'
      updateFromOnlineRoom(roomState)
      const firstPlayer = roomState.players?.[roomState.currentPlayerIndex]
      if (firstPlayer && firstPlayer.id === state.myPlayerId) {
        sound.playTurnPing()
        triggerHaptic(30)
      }
    })

    socket.on('dice_rolled', ({ roomState, physics }) => {
      liveTelemetryMsg.value = ''
      updateFromOnlineRoom(roomState)
      if (physics && Array.isArray(physics.launchStates)) {
        throwSeq++
        activeThrowAnimation.value = {
          seq: throwSeq,
          existingPoses: physics.existingPoses || [],
          launchStates: physics.launchStates,
          strikeImpact: Boolean(physics.strikeImpact),
          settledDice: roomState.arenaDice || []
        }
      }
    })

    socket.on('arena_resolving', ({ roomState, matchedCount, xCount }) => {
      updateFromOnlineRoom(roomState)
      if (matchedCount > 0) {
        sound.playMatch(matchedCount)
        fireConfetti()
        triggerHaptic([30, 40, 50])
      } else if (xCount > 0) {
        sound.playXDestroy()
      }
    })

    socket.on('arena_evaluated', ({ roomState }) => {
      updateFromOnlineRoom(roomState)
    })

    socket.on('turn_changed', (roomState) => {
      updateFromOnlineRoom(roomState)
      const nextP = roomState.players?.[roomState.currentPlayerIndex]
      if (nextP && nextP.id === state.myPlayerId) {
        sound.playTurnPing()
        triggerHaptic(25)
      }
    })

    socket.on('game_over', (roomState) => {
      state.status = 'gameover'
      updateFromOnlineRoom(roomState)
      if (roomState.winner) {
        sound.playVictory()
        fireConfetti()
      } else {
        sound.playEliminated()
      }
    })

    socket.on('emoji_received', ({ playerId, playerName, emoji }) => {
      addEmojiBubble(playerId, playerName, emoji)
    })

    socket.on('kicked_from_room', (msg: string) => {
      state.status = 'menu'
      state.roomCode = ''
      try {
        sessionStorage.removeItem(SESSION_ROOM_KEY)
      } catch (_e) {}
      notify(msg)
    })

    socket.on('error_msg', (msg: string) => {
      notify(msg)
    })

    return socket
  }

  const createOnlineRoom = (playerName: string, maxPlayers = 4, strikeImpact = true) => {
    const s = initOnlineSocket()
    state.mode = 'online'
    s.emit('create_room', {
      playerName,
      maxPlayers,
      strikeImpact,
      playerToken: getOrCreatePlayerToken()
    })
  }

  const joinOnlineRoom = (roomCode: string, playerName: string) => {
    const s = initOnlineSocket()
    state.mode = 'online'
    s.emit('join_room', {
      roomCode,
      playerName,
      playerToken: getOrCreatePlayerToken()
    })
  }

  const tryRejoinSavedRoom = (playerName?: string): boolean => {
    try {
      const savedRoom = sessionStorage.getItem(SESSION_ROOM_KEY)
      if (!savedRoom) return false
      const s = initOnlineSocket()
      state.mode = 'online'
      s.emit('join_room', {
        roomCode: savedRoom,
        playerName,
        playerToken: getOrCreatePlayerToken()
      })
      return true
    } catch (_e) {
      return false
    }
  }

  const updateRoomSettings = (settings: { maxPlayers?: number; strikeImpact?: boolean }) => {
    if (socket && state.roomCode) {
      socket.emit('update_room_settings', { roomCode: state.roomCode, ...settings })
    }
  }

  const kickPlayer = (targetId: string | number) => {
    if (socket && state.roomCode) {
      socket.emit('kick_player', { roomCode: state.roomCode, targetId })
    }
  }

  const startOnlineGame = () => {
    if (socket && state.roomCode) {
      socket.emit('start_game', { roomCode: state.roomCode })
    }
  }

  const restartOnlineGame = () => {
    if (socket && state.roomCode) {
      socket.emit('restart_game', { roomCode: state.roomCode })
    }
  }

  const backToOnlineLobby = () => {
    if (socket && state.roomCode) {
      socket.emit('back_to_lobby', { roomCode: state.roomCode })
    }
  }

  const sendEmoji = (emoji: string) => {
    if (state.mode === 'online' && socket && state.roomCode) {
      socket.emit('send_emoji', { roomCode: state.roomCode, emoji })
    }
  }

  const backToMenu = () => {
    clearAllLocalTimers()
    activeThrowAnimation.value = null
    liveTelemetryMsg.value = ''
    if (state.mode === 'online' && socket && state.roomCode) {
      socket.emit('leave_room', { roomCode: state.roomCode })
    }
    try {
      sessionStorage.removeItem(SESSION_ROOM_KEY)
    } catch (_e) {}
    state.status = 'menu'
    state.roomCode = ''
    state.arenaDice = []
    state.players = []
    state.winner = null
    state.logs = []
    state.floatingMsg = ''
    state.matchedFaces = []
  }

  const activePlayer = computed(() => state.players[state.currentPlayerIndex])
  const isAllIn = computed(() => state.arenaDice.length === 0)
  const isHost = computed(() => state.mode !== 'online' || state.hostId === state.myPlayerId)
  const isMyTurn = computed(() => {
    const active = state.players[state.currentPlayerIndex]
    if (!active || active.isEliminated) return false
    if (state.mode === 'online') {
      return active.id === state.myPlayerId
    }
    if (state.mode === 'ai') {
      return active.id === 1
    }
    return true
  })

  return {
    state,
    emojiBubbles,
    toastBanner,
    socketConnected,
    activeThrowAnimation,
    liveTelemetryMsg,
    currentAim,
    setAimParams,
    setPower,
    setLiveTelemetry,
    notify,
    startNewGame,
    startAiGame,
    rollAction,
    passTurn,
    backToMenu,
    createOnlineRoom,
    joinOnlineRoom,
    tryRejoinSavedRoom,
    updateRoomSettings,
    kickPlayer,
    startOnlineGame,
    restartOnlineGame,
    backToOnlineLobby,
    sendEmoji,
    activePlayer,
    isAllIn,
    isHost,
    isMyTurn
  }
}
