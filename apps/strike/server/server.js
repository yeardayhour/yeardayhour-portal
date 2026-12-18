import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import { DIE_HALF, quaternionForFace, simulateServerThrow } from './physicsSim.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  path: '/strike/socket.io'
});

const PORT = Number(process.env.PORT) || 80;

// Dice faces: 2, 3, 4, 5, 6, 'X'
const FACES = [2, 3, 4, 5, 6, 'X'];
const rollRandomDie = () => FACES[Math.floor(Math.random() * FACES.length)];

let dieSeq = 0;
function createArenaDie(face, opts = {}) {
  dieSeq = (dieSeq + 1) % 1000000;
  return {
    id: `d-${Date.now().toString(36)}-${dieSeq}`,
    face,
    isNew: Boolean(opts.isNew),
    isBumped: Boolean(opts.isBumped),
    isMatched: false,
    isDestroyed: false,
    pos: opts.pos || null,
    quat: opts.quat || null
  };
}

function getStartingDiceCount(playerCount) {
  if (playerCount <= 2) return 8;
  if (playerCount === 3) return 7;
  if (playerCount === 4) return 6;
  return 5;
}

// Rooms memory store & non-serialized timers
const rooms = new Map();
const roomTimers = new Map();
const disconnectTimers = new Map();

function clearRoomTimer(roomCode) {
  const t = roomTimers.get(roomCode);
  if (t) {
    clearTimeout(t);
    roomTimers.delete(roomCode);
  }
}

function scheduleRoomTimer(roomCode, fn, delay) {
  clearRoomTimer(roomCode);
  const t = setTimeout(() => {
    roomTimers.delete(roomCode);
    fn();
  }, delay);
  roomTimers.set(roomCode, t);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const code = `STRIKE-${suffix}`;
  return rooms.has(code) ? generateRoomCode() : code;
}

function pushLog(room, text) {
  if (!room.logs) room.logs = [];
  room.logs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text
  });
  if (room.logs.length > 8) {
    room.logs.length = 8;
  }
}

function sanitizeName(raw, fallback) {
  const cleaned = typeof raw === 'string' ? raw.trim().slice(0, 16) : '';
  return cleaned || fallback;
}

function cleanArenaFlags(room) {
  room.arenaDice.forEach((d) => {
    d.isNew = false;
    d.isBumped = false;
    d.isMatched = false;
    d.isDestroyed = false;
  });
}

function setupRoundState(room) {
  clearRoomTimer(room.code);
  const dicePerPlayer = getStartingDiceCount(room.players.length);

  room.players.forEach((p) => {
    p.diceCount = dicePerPlayer;
    p.isEliminated = false;
  });

  room.currentPlayerIndex = 0;
  room.status = 'playing';
  room.winner = null;
  room.matchedFaces = [];
  room.floatingMsg = '';
  room.logs = [];

  // Initial Arena Die (2..6, never X)
  let initialFace = rollRandomDie();
  while (initialFace === 'X') {
    initialFace = rollRandomDie();
  }
  room.arenaDice = [
    createArenaDie(initialFace, {
      isNew: true,
      pos: { x: 0, y: DIE_HALF + 0.01, z: 0 },
      quat: quaternionForFace(initialFace, 0.35)
    })
  ];
  room.turnState = 'waiting_to_roll';
  room.message = `${room.players[0].name} 님의 순서입니다. 주사위를 굴리세요!`;
  pushLog(room, `라운드 시작 · 초기 주사위 [${initialFace}]`);
}

export function registerStrikeSockets(ioInstance) {
  ioInstance.on('connection', (socket) => {
    // Create Online Room
    socket.on('create_room', ({ playerName, maxPlayers = 4, strikeImpact = true, playerToken }) => {
      const clampedMax = Math.min(5, Math.max(2, Number(maxPlayers) || 4));
      const roomCode = generateRoomCode();
      const token = playerToken || socket.id;

      const roomState = {
        code: roomCode,
        status: 'waiting', // waiting, playing, gameover
        hostId: socket.id,
        maxPlayers: clampedMax,
        strikeImpact: Boolean(strikeImpact),
        players: [
          {
            id: socket.id,
            token,
            name: sanitizeName(playerName, 'Player 1'),
            diceCount: 0,
            isEliminated: false,
            isHost: true,
            connected: true
          }
        ],
        currentPlayerIndex: 0,
        arenaDice: [],
        turnState: 'waiting_to_roll',
        matchedFaces: [],
        floatingMsg: '',
        logs: [],
        message: '새로운 방이 생성되었습니다. 친구를 초대해 보세요!',
        winner: null
      };

      rooms.set(roomCode, roomState);
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.playerToken = token;

      socket.emit('room_created', { roomCode, roomState, myPlayerId: socket.id });
    });

    // Join Room
    socket.on('join_room', ({ roomCode, playerName, playerToken }) => {
      const code = typeof roomCode === 'string' ? roomCode.toUpperCase().trim() : '';
      const room = rooms.get(code);

      if (!room) {
        return socket.emit('error_msg', '존재하지 않는 방 코드입니다.');
      }

      const token = playerToken || socket.id;
      const existingPlayer = room.players.find((p) => p.token === token);

      if (existingPlayer) {
        const dtKey = `${code}:${token}`;
        const pendingDisconnect = disconnectTimers.get(dtKey);
        if (pendingDisconnect) {
          clearTimeout(pendingDisconnect);
          disconnectTimers.delete(dtKey);
        }

        const wasHost = room.hostId === existingPlayer.id || existingPlayer.isHost;
        existingPlayer.id = socket.id;
        existingPlayer.connected = true;
        if (playerName) {
          existingPlayer.name = sanitizeName(playerName, existingPlayer.name);
        }
        if (wasHost) {
          room.hostId = socket.id;
          existingPlayer.isHost = true;
        }

        socket.join(code);
        socket.data.roomCode = code;
        socket.data.playerToken = token;
        socket.emit('room_rejoined', { roomCode: code, roomState: room, myPlayerId: socket.id });
        ioInstance.to(code).emit('room_updated', room);
        return;
      }

      if (room.status !== 'waiting') {
        return socket.emit('error_msg', '이미 게임이 진행 중인 방입니다.');
      }
      if (room.players.length >= room.maxPlayers) {
        return socket.emit('error_msg', `방 정원(${room.maxPlayers}명)이 가득 찼습니다.`);
      }

      const newPlayer = {
        id: socket.id,
        token,
        name: sanitizeName(playerName, `Player ${room.players.length + 1}`),
        diceCount: 0,
        isEliminated: false,
        isHost: false,
        connected: true
      };

      room.players.push(newPlayer);
      socket.join(code);
      socket.data.roomCode = code;
      socket.data.playerToken = token;

      socket.emit('room_joined', { roomCode: code, roomState: room, myPlayerId: socket.id });
      ioInstance.to(code).emit('room_updated', room);
    });

    // Update Room Settings (Host only, in waiting lobby)
    socket.on('update_room_settings', ({ roomCode, maxPlayers, strikeImpact }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id || room.status !== 'waiting') return;

      if (typeof maxPlayers !== 'undefined') {
        const clamped = Math.min(5, Math.max(Math.max(2, room.players.length), Number(maxPlayers) || 4));
        room.maxPlayers = clamped;
      }
      if (typeof strikeImpact !== 'undefined') {
        room.strikeImpact = Boolean(strikeImpact);
      }

      ioInstance.to(roomCode).emit('room_updated', room);
    });

    // Kick Player (Host only, in waiting lobby)
    socket.on('kick_player', ({ roomCode, targetId }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id || room.status !== 'waiting') return;
      if (targetId === socket.id) return;

      const idx = room.players.findIndex((p) => p.id === targetId);
      if (idx === -1) return;

      const [removed] = room.players.splice(idx, 1);
      const targetSocket = ioInstance.sockets.sockets.get(removed.id);
      if (targetSocket) {
        targetSocket.leave(roomCode);
        targetSocket.emit('kicked_from_room', '방장에 의해 대기실에서 내보내졌습니다.');
      }
      ioInstance.to(roomCode).emit('room_updated', room);
    });

    // Start Game (Host only)
    socket.on('start_game', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;
      if (room.players.length < 2) {
        return socket.emit('error_msg', '최소 2명 이상의 플레이어가 필요합니다.');
      }

      setupRoundState(room);
      ioInstance.to(roomCode).emit('game_started', room);
    });

    // Restart Game in Same Room (Host only)
    socket.on('restart_game', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;
      if (room.players.length < 2) {
        return socket.emit('error_msg', '게임을 시작하려면 최소 2명이 필요합니다.');
      }

      setupRoundState(room);
      ioInstance.to(roomCode).emit('game_started', room);
    });

    // Return to Waiting Lobby (Host only)
    socket.on('back_to_lobby', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;
      clearRoomTimer(roomCode);
      room.status = 'waiting';
      room.arenaDice = [];
      room.matchedFaces = [];
      room.floatingMsg = '';
      room.winner = null;
      room.players.forEach((p) => {
        p.diceCount = 0;
        p.isEliminated = false;
      });
      room.message = '대기실로 돌아왔습니다.';
      ioInstance.to(roomCode).emit('returned_to_lobby', room);
    });

    // Roll Die Action (real cannon-es physics simulation)
    socket.on('roll_action', ({ roomCode, targetX, targetZ, power, aimAngle }) => {
      const room = rooms.get(roomCode);
      if (!room || room.status !== 'playing') return;
      if (room.turnState === 'rolling' || room.turnState === 'resolving') return;

      const activePlayer = room.players[room.currentPlayerIndex];
      if (!activePlayer || activePlayer.id !== socket.id) {
        return socket.emit('error_msg', '당신의 턴이 아닙니다!');
      }
      if (activePlayer.diceCount <= 0) return;

      cleanArenaFlags(room);
      room.matchedFaces = [];
      room.floatingMsg = '';

      const isAllIn = room.arenaDice.length === 0;
      const throwCount = isAllIn ? activePlayer.diceCount : 1;
      activePlayer.diceCount = isAllIn ? 0 : activePlayer.diceCount - 1;

      const newDiceIds = Array.from({ length: throwCount }).map(() => {
        dieSeq = (dieSeq + 1) % 1000000;
        return `d-${Date.now().toString(36)}-${dieSeq}`;
      });

      const resolvedPower = Number.isFinite(Number(power))
        ? Math.max(0.15, Math.min(1.0, Number(power)))
        : 0.68;

      let resolvedX = 0;
      let resolvedZ = 0;
      if (Number.isFinite(Number(targetX)) && Number.isFinite(Number(targetZ))) {
        resolvedX = Number(targetX);
        resolvedZ = Number(targetZ);
      } else if (Number.isFinite(Number(aimAngle))) {
        const a = Number(aimAngle);
        const reach = (resolvedPower - 0.15) * 1.45;
        resolvedX = Math.cos(a) * reach;
        resolvedZ = Math.sin(a) * reach;
      }

      const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;

      const sim = simulateServerThrow({
        existingDice: room.arenaDice,
        newDiceIds,
        targetX: resolvedX,
        targetZ: resolvedZ,
        power: resolvedPower,
        strikeImpact: room.strikeImpact,
        seed
      });

      room.arenaDice = sim.settledDice;
      room.turnState = 'rolling';
      room.message = isAllIn
        ? `${activePlayer.name} 님이 남은 주사위 ${throwCount}개를 모두 던졌습니다! (ALL IN)`
        : `${activePlayer.name} 님이 주사위를 투기장에 던졌습니다!`;

      ioInstance.to(roomCode).emit('dice_rolled', {
        roomState: room,
        physics: {
          launchStates: sim.launchStates,
          existingPoses: sim.existingPoses,
          strikeImpact: room.strikeImpact,
          settleMs: sim.settleMs
        },
        isAllIn,
        hasImpact: sim.bumpedEvents.length > 0
      });

      scheduleRoomTimer(
        roomCode,
        () => evaluateServerArena(ioInstance, room, roomCode, activePlayer, sim.bumpedEvents, isAllIn, throwCount),
        sim.settleMs
      );
    });

    // Pass Turn Action
    socket.on('pass_turn', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room || room.status !== 'playing') return;

      const activePlayer = room.players[room.currentPlayerIndex];
      if (!activePlayer || activePlayer.id !== socket.id) return;
      if (room.turnState !== 'can_pass_or_roll') return;

      room.message = `${activePlayer.name} 님이 턴을 넘겼습니다.`;
      pushLog(room, `⏭️ ${activePlayer.name} 턴 넘김`);
      serverNextTurn(ioInstance, room, roomCode);
    });

    // Reaction / Quick Emoji
    socket.on('send_emoji', ({ roomCode, emoji }) => {
      const room = rooms.get(roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === socket.id);
      if (player && typeof emoji === 'string' && emoji.length <= 8) {
        ioInstance.to(roomCode).emit('emoji_received', {
          playerId: socket.id,
          playerName: player.name,
          emoji
        });
      }
    });

    // Intentional Leave Room
    socket.on('leave_room', ({ roomCode }) => {
      const code = roomCode || socket.data.roomCode;
      if (!code) return;
      removePlayerFromRoom(ioInstance, socket, code, true);
    });

    // Disconnect (grace period so mobile tab switches don't immediately drop players)
    socket.on('disconnect', () => {
      const code = socket.data.roomCode;
      if (!code) return;
      const room = rooms.get(code);
      if (!room) return;

      const player = room.players.find((p) => p.id === socket.id);
      if (!player) return;

      player.connected = false;
      ioInstance.to(code).emit('room_updated', room);

      const graceMs = room.status === 'playing' ? 45000 : 12000;
      const dtKey = `${code}:${player.token}`;
      const timer = setTimeout(() => {
        disconnectTimers.delete(dtKey);
        const currentRoom = rooms.get(code);
        if (!currentRoom) return;
        const p = currentRoom.players.find((item) => item.token === player.token);
        if (p && !p.connected) {
          removePlayerFromRoom(ioInstance, { id: p.id, leave: () => {} }, code, false);
        }
      }, graceMs);
      disconnectTimers.set(dtKey, timer);
    });
  });
}

function removePlayerFromRoom(ioInstance, socket, code, intentional) {
  const room = rooms.get(code);
  if (!room) return;

  const idx = room.players.findIndex((p) => p.id === socket.id);
  if (idx === -1) return;

  const [removed] = room.players.splice(idx, 1);
  if (typeof socket.leave === 'function') {
    socket.leave(code);
  }

  const dtKey = `${code}:${removed.token}`;
  const pending = disconnectTimers.get(dtKey);
  if (pending) {
    clearTimeout(pending);
    disconnectTimers.delete(dtKey);
  }

  if (room.players.length === 0) {
    clearRoomTimer(code);
    rooms.delete(code);
    return;
  }

  if (room.hostId === removed.id) {
    const nextHost = room.players.find((p) => p.connected) || room.players[0];
    room.hostId = nextHost.id;
    room.players.forEach((p) => {
      p.isHost = p.id === nextHost.id;
    });
  }

  if (room.status === 'playing') {
    if (idx < room.currentPlayerIndex) {
      room.currentPlayerIndex = Math.max(0, room.currentPlayerIndex - 1);
    } else if (room.currentPlayerIndex >= room.players.length) {
      room.currentPlayerIndex = 0;
    }

    pushLog(room, `${removed.name} 님이 방을 나갔습니다.`);

    const activePlayers = room.players.filter((p) => !p.isEliminated);
    if (activePlayers.length === 1) {
      clearRoomTimer(code);
      room.status = 'gameover';
      room.winner = activePlayers[0];
      room.message = `🏆 ${activePlayers[0].name} 님이 최종 우승하셨습니다!`;
      ioInstance.to(code).emit('game_over', room);
      return;
    }

    // If the active player left mid-turn, advance safely
    if (idx === room.currentPlayerIndex || room.players[room.currentPlayerIndex]?.isEliminated) {
      clearRoomTimer(code);
      let nextIdx = room.currentPlayerIndex % room.players.length;
      let guard = 0;
      while (room.players[nextIdx].isEliminated && guard < room.players.length) {
        nextIdx = (nextIdx + 1) % room.players.length;
        guard++;
      }
      room.currentPlayerIndex = nextIdx;
      room.turnState = 'waiting_to_roll';
      const nextP = room.players[nextIdx];
      room.message = room.arenaDice.length === 0
        ? `투기장이 비었습니다! ${nextP.name} 님은 올인(ALL IN)해야 합니다.`
        : `${nextP.name} 님의 차례입니다. 주사위를 굴리세요!`;
      ioInstance.to(code).emit('turn_changed', room);
      return;
    }
  } else if (intentional) {
    room.message = `${removed.name} 님이 퇴장했습니다.`;
  }

  ioInstance.to(code).emit('room_updated', room);
}

// Server Arena Evaluation Logic (2-phase: visual highlight -> commit)
function evaluateServerArena(ioInstance, room, roomCode, activePlayer, bumpedEvents = [], isAllIn = false, throwCount = 1) {
  if (room.status !== 'playing') return;

  const newFaces = room.arenaDice.filter((d) => d.isNew).map((d) => d.face);
  if (isAllIn) {
    pushLog(room, `🔥 ${activePlayer.name} ALL IN (${throwCount}개) → [${newFaces.join(', ')}]`);
  } else if (bumpedEvents.length > 0) {
    const first = bumpedEvents[0];
    const bumpExtra = bumpedEvents.length > 1 ? ` 외 ${bumpedEvents.length - 1}건` : '';
    pushLog(room, `💥 ${activePlayer.name} [${newFaces[0] ?? '?'}] · 충돌 ${first.prevFace}→${first.nextFace}${bumpExtra}`);
  } else {
    pushLog(room, `🎲 ${activePlayer.name} 투척 [${newFaces[0] ?? '?'}]`);
  }

  cleanArenaFlags(room);

  // Count matching numeric faces (2..6)
  const counts = {};
  let xRemovedCount = 0;
  room.arenaDice.forEach((d) => {
    if (d.face === 'X') {
      xRemovedCount++;
    } else {
      counts[d.face] = (counts[d.face] || 0) + 1;
    }
  });

  const matchedFacesList = [];
  let matchedDiceCount = 0;

  room.arenaDice.forEach((d) => {
    if (d.face === 'X') {
      d.isDestroyed = true;
    } else if (counts[d.face] > 1) {
      d.isMatched = true;
      matchedDiceCount++;
      if (!matchedFacesList.includes(d.face)) {
        matchedFacesList.push(d.face);
      }
    }
  });

  room.matchedFaces = matchedFacesList;

  const commitEvaluation = () => {
    if (room.status !== 'playing') return;

    room.arenaDice = room.arenaDice.filter((d) => !d.isDestroyed && !d.isMatched);
    room.matchedFaces = [];

    if (matchedDiceCount > 0) {
      activePlayer.diceCount += matchedDiceCount;
      room.floatingMsg = `+${matchedDiceCount} MATCH!`;
      room.message = `🎉 ${activePlayer.name} 님이 주사위 ${matchedDiceCount}개를 회수했습니다!`;
      pushLog(room, `✨ ${activePlayer.name} +${matchedDiceCount}개 회수 (${matchedFacesList.join(', ')})`);

      ioInstance.to(roomCode).emit('arena_evaluated', {
        roomState: room,
        matchedCount: matchedDiceCount,
        xCount: xRemovedCount
      });

      scheduleRoomTimer(roomCode, () => {
        serverNextTurn(ioInstance, room, roomCode);
      }, 1100);
    } else {
      if (xRemovedCount > 0) {
        room.floatingMsg = `✕ ${xRemovedCount}개 파괴`;
        room.message = `'X' 주사위 ${xRemovedCount}개가 투기장에서 제거되었습니다.`;
        pushLog(room, `💥 'X' ${xRemovedCount}개 제거됨`);
      } else {
        room.message = '일치하는 숫자가 없습니다.';
      }

      if (activePlayer.diceCount > 0) {
        room.turnState = 'can_pass_or_roll';
        ioInstance.to(roomCode).emit('arena_evaluated', {
          roomState: room,
          matchedCount: 0,
          xCount: xRemovedCount
        });
      } else {
        room.turnState = 'resolving';
        ioInstance.to(roomCode).emit('arena_evaluated', {
          roomState: room,
          matchedCount: 0,
          xCount: xRemovedCount
        });
        scheduleRoomTimer(roomCode, () => {
          serverNextTurn(ioInstance, room, roomCode);
        }, 1050);
      }
    }
  };

  if (xRemovedCount > 0 || matchedDiceCount > 0) {
    room.turnState = 'resolving';
    if (matchedDiceCount > 0) {
      room.floatingMsg = `+${matchedDiceCount} MATCH!`;
      room.message = `매칭 성공! [${matchedFacesList.join(', ')}] 주사위 ${matchedDiceCount}개를 회수합니다.`;
    } else {
      room.floatingMsg = `✕ ${xRemovedCount}개 파괴`;
      room.message = `'X' 주사위 ${xRemovedCount}개가 파괴됩니다!`;
    }
    ioInstance.to(roomCode).emit('arena_resolving', {
      roomState: room,
      matchedCount: matchedDiceCount,
      xCount: xRemovedCount
    });
    scheduleRoomTimer(roomCode, commitEvaluation, 750);
  } else {
    commitEvaluation();
  }
}

function serverNextTurn(ioInstance, room, roomCode) {
  if (room.status !== 'playing') return;

  const currentPlayer = room.players[room.currentPlayerIndex];
  if (currentPlayer && currentPlayer.diceCount <= 0 && !currentPlayer.isEliminated) {
    currentPlayer.isEliminated = true;
    room.message = `${currentPlayer.name} 님이 모든 주사위를 잃고 탈락했습니다.`;
    pushLog(room, `💀 ${currentPlayer.name} 탈락`);
  }

  const activePlayers = room.players.filter((p) => !p.isEliminated);
  if (activePlayers.length === 1) {
    room.status = 'gameover';
    room.winner = activePlayers[0];
    room.floatingMsg = '';
    room.message = `🏆 ${activePlayers[0].name} 님이 최종 우승했습니다!`;
    pushLog(room, `🏆 ${activePlayers[0].name} 최종 우승!`);
    return ioInstance.to(roomCode).emit('game_over', room);
  } else if (activePlayers.length === 0) {
    room.status = 'gameover';
    room.winner = null;
    room.floatingMsg = '';
    room.message = '무승부! 모든 플레이어가 탈락했습니다.';
    return ioInstance.to(roomCode).emit('game_over', room);
  }

  let nextIdx = (room.currentPlayerIndex + 1) % room.players.length;
  let guard = 0;
  while (room.players[nextIdx].isEliminated && guard < room.players.length) {
    nextIdx = (nextIdx + 1) % room.players.length;
    guard++;
  }

  room.currentPlayerIndex = nextIdx;
  room.turnState = 'waiting_to_roll';
  room.matchedFaces = [];
  room.floatingMsg = '';
  const nextPlayer = room.players[room.currentPlayerIndex];

  if (room.arenaDice.length === 0) {
    room.message = `투기장이 비었습니다! ${nextPlayer.name} 님은 남은 주사위를 모두 던져야 합니다 (ALL IN).`;
  } else {
    room.message = `${nextPlayer.name} 님의 차례입니다. 주사위를 굴리세요!`;
  }

  ioInstance.to(roomCode).emit('turn_changed', room);
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  registerStrikeSockets(io);

  const distPath = path.join(__dirname, '../dist');
  app.use('/strike', express.static(distPath));
  app.use(express.static(distPath));

  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Strike] Game Server running on port ${PORT}`);
  });
}
