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
  currentSuit: Suit // Important for when a '7' is played
  attackStack: number // How many cards the next player must draw
  winner: string | null
  lastMessage: string
}

const createDeck = (): Card[] => {
  const suits: Suit[] = ['S', 'H', 'D', 'C']
  const ranks: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
  const deck: Card[] = []
  
  suits.forEach(suit => {
    ranks.forEach(rank => {
      deck.push({ suit, rank, id: `${suit}-${rank}` })
    })
  })
  
  deck.push({ suit: 'J', rank: 'COLOR', id: 'J-COLOR' })
  deck.push({ suit: 'J', rank: 'BLACK', id: 'J-BLACK' })
  
  return deck.sort(() => Math.random() - 0.5)
}

export class GameManager {
  private games: Map<string, GameState> = new Map()

  public createGame(roomId: string): GameState {
    const game: GameState = {
      roomId,
      status: 'waiting',
      players: [],
      currentPlayerIndex: 0,
      direction: 1,
      deck: [],
      discardPile: [],
      currentSuit: 'S',
      attackStack: 0,
      winner: null,
      lastMessage: 'Waiting for players...'
    }
    this.games.set(roomId, game)
    return game
  }

  public getGame(roomId: string): GameState | undefined {
    return this.games.get(roomId)
  }

  public joinGame(roomId: string, playerId: string, playerName: string) {
    let game = this.getGame(roomId)
    if (!game) game = this.createGame(roomId)
    
    if (game.status === 'playing') {
      const existing = game.players.find(p => p.id === playerId)
      if (existing) {
        existing.isConnected = true
        return game
      }
      throw new Error("Game already in progress")
    }

    if (!game.players.find(p => p.id === playerId)) {
      game.players.push({
        id: playerId,
        name: playerName,
        hand: [],
        isConnected: true,
        isOneCardReady: false
      })
    }
    return game
  }

  public leaveGame(roomId: string, playerId: string) {
    const game = this.getGame(roomId)
    if (!game) return
    const player = game.players.find(p => p.id === playerId)
    if (player) {
      player.isConnected = false
    }
    
    // If all disconnected, clean up
    if (game.players.every(p => !p.isConnected)) {
      console.log(`Room deleted (Garbage Collected): ${roomId}`)
      this.games.delete(roomId)
    }
  }

  public startGame(roomId: string) {
    const game = this.getGame(roomId)
    if (!game || game.players.length < 2) throw new Error("Need at least 2 players")
    
    game.status = 'playing'
    game.deck = createDeck()
    game.discardPile = []
    game.attackStack = 0
    game.direction = 1
    
    // Deal 7 cards to each
    game.players.forEach(p => {
      p.hand = game.deck.splice(0, 7)
      p.isOneCardReady = false
    })
    
    // Initial card
    let firstCard = game.deck.pop()!
    while (['2', '3', '7', 'J', 'Q', 'K', 'COLOR', 'BLACK', 'A'].includes(firstCard.rank)) {
      game.deck.unshift(firstCard)
      firstCard = game.deck.pop()!
    }
    game.discardPile.push(firstCard)
    game.currentSuit = firstCard.suit
    game.currentPlayerIndex = 0
    game.lastMessage = "Game started!"
    
    return game
  }

  private nextTurn(game: GameState, skip: boolean = false) {
    let steps = skip ? 2 : 1
    game.currentPlayerIndex = (game.currentPlayerIndex + (game.direction * steps) + game.players.length) % game.players.length
  }

  public playCard(roomId: string, playerId: string, cardId: string, declaredSuit?: Suit) {
    const game = this.getGame(roomId)
    if (!game || game.status !== 'playing') throw new Error("Game not active")
    
    const player = game.players[game.currentPlayerIndex]
    if (player.id !== playerId) throw new Error("Not your turn")
    
    const cardIndex = player.hand.findIndex(c => c.id === cardId)
    if (cardIndex === -1) throw new Error("Card not in hand")
    
    const card = player.hand[cardIndex]
    const topCard = game.discardPile[game.discardPile.length - 1]
    
    // Validation
    if (game.attackStack > 0) {
      // Must defend with same or higher attack
      if (card.rank === '3' && topCard.rank === '2' && card.suit === topCard.suit) {
        // Defend logic (usually 3 of same suit defends 2)
      } else if (card.rank === '2' || card.rank === 'A' || card.suit === 'J') {
        // Can chain attacks
      } else {
        throw new Error("You must defend the attack or draw cards")
      }
    } else {
      // Normal play
      if (card.suit !== 'J' && card.suit !== game.currentSuit && card.rank !== topCard.rank) {
        throw new Error("Card does not match suit or rank")
      }
    }
    
    // Process play
    player.hand.splice(cardIndex, 1)
    game.discardPile.push(card)
    game.currentSuit = card.suit === 'J' ? (declaredSuit || 'S') : card.suit
    
    if (player.hand.length === 0) {
      game.status = 'finished'
      game.winner = player.id
      game.lastMessage = `${player.name} won!`
      return game
    }
    
    // Process special effects
    let skip = false
    let extraTurn = false
    
    if (card.rank === '2') game.attackStack += 2
    else if (card.rank === 'A') game.attackStack += 3
    else if (card.rank === 'COLOR') game.attackStack += 5
    else if (card.rank === 'BLACK') game.attackStack += 7
    else if (card.rank === '3' && topCard.rank === '2') {
      game.attackStack = 0
      game.lastMessage = `${player.name} defended!`
    }
    else if (card.rank === 'Q') game.direction *= -1
    else if (card.rank === 'J') skip = true
    else if (card.rank === 'K') extraTurn = true
    else if (card.rank === '7') game.currentSuit = declaredSuit || 'S'
    
    if (!extraTurn) {
      this.nextTurn(game, skip)
    }
    
    game.lastMessage = `${player.name} played ${card.rank} of ${card.suit}`
    return game
  }

  public drawCard(roomId: string, playerId: string) {
    const game = this.getGame(roomId)
    if (!game || game.status !== 'playing') throw new Error("Game not active")
    
    const player = game.players[game.currentPlayerIndex]
    if (player.id !== playerId) throw new Error("Not your turn")
    
    let drawCount = game.attackStack > 0 ? game.attackStack : 1
    
    for (let i = 0; i < drawCount; i++) {
      if (game.deck.length === 0) {
        const top = game.discardPile.pop()!
        game.deck = game.discardPile.sort(() => Math.random() - 0.5)
        game.discardPile = [top]
      }
      if (game.deck.length > 0) {
        player.hand.push(game.deck.pop()!)
      }
    }
    
    game.attackStack = 0
    game.lastMessage = `${player.name} drew ${drawCount} card(s)`
    this.nextTurn(game)
    return game
  }
}
