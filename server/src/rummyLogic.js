export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const VALUE_MAP = { A: 1, J: 11, Q: 12, K: 13 };
const POINT_MAP = { A: 10, J: 10, Q: 10, K: 10 };

export function rankValue(rank) { return VALUE_MAP[rank] || Number(rank); }
export function cardPoints(card, jokerRank) {
  if (!card) return 0;
  if (card.isPrintedJoker || card.rank === jokerRank) return 0;
  return POINT_MAP[card.rank] || Number(card.rank);
}

export function createDeck() {
  const deck = [];
  for (let deckNo = 1; deckNo <= 2; deckNo++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ id: `${deckNo}-${suit}-${rank}`, suit, rank, value: rankValue(rank), isPrintedJoker: false });
      }
    }
    deck.push({ id: `${deckNo}-JOKER-1`, suit: '🃏', rank: 'JOKER', value: 0, isPrintedJoker: true });
  }
  return shuffle(deck);
}

export function shuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function chooseJokerRank(stock) {
  const normal = stock.find(c => !c.isPrintedJoker);
  return normal?.rank || 'A';
}

export function dealCards(players, cardsEach = 13) {
  const stock = createDeck();
  const jokerRank = chooseJokerRank(stock);
  const updated = players.map(p => ({ ...p, hand: [] }));
  for (let r = 0; r < cardsEach; r++) {
    for (const p of updated) p.hand.push(stock.pop());
  }
  const firstDiscard = stock.pop();
  return { players: updated, stock, discardPile: [firstDiscard], jokerRank };
}

export function publicRoom(room) {
  return {
    id: room.id,
    status: room.status,
    hostId: room.hostId,
    maxPlayers: room.maxPlayers,
    turnIndex: room.turnIndex,
    jokerRank: room.jokerRank,
    lastAction: room.lastAction,
    winner: room.winner,
    scores: room.scores,
    stockCount: room.stock.length,
    topDiscard: room.discardPile.at(-1),
    players: room.players.map((p, idx) => ({ id: p.id, name: p.name, handCount: p.hand.length, isHost: p.id === room.hostId, isTurn: idx === room.turnIndex, connected: p.connected }))
  };
}

export function privateState(room, playerId) {
  const player = room.players.find(p => p.id === playerId);
  return { room: publicRoom(room), hand: player?.hand || [], playerId };
}

export function canAct(room, playerId) {
  return room.status === 'playing' && room.players[room.turnIndex]?.id === playerId && !room.winner;
}

export function drawFromStock(room, playerId) {
  if (!canAct(room, playerId)) throw new Error('Not your turn');
  if (room.phase !== 'draw') throw new Error('You already drew. Discard one card.');
  if (room.stock.length === 0) recycleDiscard(room);
  const card = room.stock.pop();
  room.players[room.turnIndex].hand.push(card);
  room.phase = 'discard';
  room.lastAction = `${room.players[room.turnIndex].name} drew from stock`;
}

export function drawFromDiscard(room, playerId) {
  if (!canAct(room, playerId)) throw new Error('Not your turn');
  if (room.phase !== 'draw') throw new Error('You already drew. Discard one card.');
  if (room.discardPile.length === 0) throw new Error('Discard pile is empty');
  const card = room.discardPile.pop();
  room.players[room.turnIndex].hand.push(card);
  room.phase = 'discard';
  room.lastAction = `${room.players[room.turnIndex].name} picked ${label(card)} from discard`;
}

export function discardCard(room, playerId, cardId) {
  if (!canAct(room, playerId)) throw new Error('Not your turn');
  if (room.phase !== 'discard') throw new Error('Draw first, then discard');
  const player = room.players[room.turnIndex];
  const index = player.hand.findIndex(c => c.id === cardId);
  if (index < 0) throw new Error('Card not found in your hand');
  const [card] = player.hand.splice(index, 1);
  room.discardPile.push(card);
  room.phase = 'draw';
  room.turnIndex = (room.turnIndex + 1) % room.players.length;
  room.lastAction = `${player.name} discarded ${label(card)}`;
}

function recycleDiscard(room) {
  if (room.discardPile.length <= 1) throw new Error('No cards left to draw');
  const top = room.discardPile.pop();
  room.stock = shuffle(room.discardPile);
  room.discardPile = [top];
}

export function label(card) { return card.isPrintedJoker ? 'Printed Joker' : `${card.rank}${card.suit}`; }

export function validateDeclaration(hand, groups, jokerRank) {
  const flat = groups.flat();
  const handIds = [...hand.map(c => c.id)].sort().join('|');
  const groupIds = [...flat].sort().join('|');
  if (handIds !== groupIds) return { valid: false, reason: 'Declaration must use every card in your hand exactly once.' };
  if (groups.length < 2) return { valid: false, reason: 'You need at least two groups.' };
  const byId = Object.fromEntries(hand.map(c => [c.id, c]));
  const results = groups.map(g => validateGroup(g.map(id => byId[id]), jokerRank));
  const invalid = results.find(r => !r.valid);
  if (invalid) return { valid: false, reason: invalid.reason, groups: results };
  const pureSequences = results.filter(r => r.type === 'pure-sequence').length;
  const sequences = results.filter(r => r.type.includes('sequence')).length;
  if (pureSequences < 1) return { valid: false, reason: 'At least one pure sequence is required.' };
  if (sequences < 2) return { valid: false, reason: 'At least two sequences are required.' };
  return { valid: true, reason: 'Valid Rummy declaration.', groups: results };
}

export function validateGroup(cards, jokerRank) {
  if (!cards || cards.length < 3) return { valid: false, reason: 'Each group needs at least 3 cards.' };
  if (cards.some(Boolean) === false) return { valid: false, reason: 'Invalid card in group.' };
  if (isPureSequence(cards)) return { valid: true, type: 'pure-sequence' };
  if (isImpureSequence(cards, jokerRank)) return { valid: true, type: 'impure-sequence' };
  if (isSet(cards, jokerRank)) return { valid: true, type: 'set' };
  return { valid: false, reason: `Invalid group: ${cards.map(label).join(', ')}` };
}

function isJoker(card, jokerRank) { return card.isPrintedJoker || card.rank === jokerRank; }

function isPureSequence(cards) {
  if (cards.some(c => c.isPrintedJoker)) return false;
  const suit = cards[0].suit;
  if (!cards.every(c => c.suit === suit && c.rank !== 'JOKER')) return false;
  return hasConsecutiveRanks(cards.map(c => c.value));
}

function isImpureSequence(cards, jokerRank) {
  const jokers = cards.filter(c => isJoker(c, jokerRank)).length;
  const normal = cards.filter(c => !isJoker(c, jokerRank));
  if (normal.length < 2) return false;
  const suit = normal[0].suit;
  if (!normal.every(c => c.suit === suit)) return false;
  return canFillSequence(normal.map(c => c.value), jokers);
}

function isSet(cards, jokerRank) {
  const normal = cards.filter(c => !isJoker(c, jokerRank));
  if (normal.length === 0) return true;
  const rank = normal[0].rank;
  const suits = new Set(normal.map(c => c.suit));
  return normal.every(c => c.rank === rank) && suits.size === normal.length && cards.length <= 4;
}

function variants(values) {
  const lists = [values];
  if (values.includes(1)) lists.push(values.map(v => v === 1 ? 14 : v));
  return lists;
}
function hasConsecutiveRanks(values) {
  for (const v of variants(values)) {
    const s = [...v].sort((a,b) => a-b);
    if (new Set(s).size !== s.length) continue;
    if (s.every((x, i) => i === 0 || x === s[i-1] + 1)) return true;
  }
  return false;
}
function canFillSequence(values, jokers) {
  for (const v of variants(values)) {
    const s = [...v].sort((a,b) => a-b);
    if (new Set(s).size !== s.length) continue;
    const gaps = s.slice(1).reduce((sum, x, i) => sum + Math.max(0, x - s[i] - 1), 0);
    if (gaps <= jokers) return true;
  }
  return false;
}

export function calculateDeadwood(hand, groups, jokerRank) {
  const used = new Set(groups.flat());
  return hand.filter(c => !used.has(c.id)).reduce((sum, c) => sum + cardPoints(c, jokerRank), 0);
}

export function scoreAfterWin(room, winnerId) {
  const scores = {};
  for (const p of room.players) {
    scores[p.name] = p.id === winnerId ? 0 : Math.min(80, p.hand.reduce((s, c) => s + cardPoints(c, room.jokerRank), 0));
  }
  return scores;
}
