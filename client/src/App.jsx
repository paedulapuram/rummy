import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import './styles.css';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000';

function cardText(card) { return card?.isPrintedJoker ? '🃏' : `${card?.rank}${card?.suit}`; }
function sortHand(hand) {
  const suitOrder = { '♠': 1, '♥': 2, '♦': 3, '♣': 4, '🃏': 5 };
  return [...hand].sort((a,b) => (suitOrder[a.suit] - suitOrder[b.suit]) || (a.value - b.value));
}

function App() {
  const [socket, setSocket] = useState(null);
  const [name, setName] = useState(localStorage.getItem('rummyName') || '');
  const [roomInput, setRoomInput] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [room, setRoom] = useState(null);
  const [hand, setHand] = useState([]);
  const [playerId, setPlayerId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [groups, setGroups] = useState([[]]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const s = io(SERVER_URL, { transports: ['websocket', 'polling'] });
    setSocket(s);
    s.on('connect', () => setMessage('Connected'));
    s.on('game:error', setMessage);
    s.on('room:joined', ({ roomId, playerId }) => { setRoomInput(roomId); setPlayerId(playerId); localStorage.setItem('rummyName', name); });
    s.on('room:update', setRoom);
    s.on('player:state', ({ hand, playerId }) => { setHand(hand || []); setPlayerId(playerId); });
    s.on('declare:result', r => setMessage(`${r.valid ? '✅' : '❌'} ${r.reason}`));
    return () => s.disconnect();
  }, []);

  const me = room?.players?.find(p => p.id === playerId);
  const isHost = room?.hostId === playerId;
  const isMyTurn = me?.isTurn && room?.status === 'playing';
  const sortedHand = useMemo(() => sortHand(hand), [hand]);

  function createRoom() { socket.emit('room:create', { name, maxPlayers }); }
  function joinRoom() { socket.emit('room:join', { roomId: roomInput, name }); }
  function startGame() { socket.emit('game:start'); }
  function resetGame() { socket.emit('game:reset'); }
  function drawStock() { socket.emit('game:drawStock'); }
  function drawDiscard() { socket.emit('game:drawDiscard'); }
  function discard() { if (selected) socket.emit('game:discard', { cardId: selected }); }
  function addGroup() { setGroups([...groups, []]); }
  function clearGroups() { setGroups([[]]); }
  function toggleInGroup(groupIndex, cardId) {
    setGroups(groups.map((g, i) => i !== groupIndex ? g : g.includes(cardId) ? g.filter(id => id !== cardId) : [...g, cardId]));
  }
  function declareGame() { socket.emit('game:declare', { groups: groups.filter(g => g.length) }); }

  if (!room) {
    return <main className="shell auth">
      <section className="panel login-card">
        <h1>♣ Rummy Friends</h1>
        <p>Realtime 2–4 player Rummy web app. Create a room, share code, and play online.</p>
        <label>Your Name</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Enter nickname" />
        <label>Max Players</label>
        <select value={maxPlayers} onChange={e => setMaxPlayers(e.target.value)}>
          <option value="2">2 Players</option><option value="3">3 Players</option><option value="4">4 Players</option>
        </select>
        <button onClick={createRoom}>Create Room</button>
        <div className="divider">or join existing</div>
        <input value={roomInput} onChange={e => setRoomInput(e.target.value.toUpperCase())} placeholder="Room code" />
        <button className="secondary" onClick={joinRoom}>Join Room</button>
        <small>{message}</small>
      </section>
    </main>;
  }

  return <main className="shell">
    <header className="topbar">
      <div><h1>Rummy Friends</h1><p>Room <b>{room.id}</b> · Joker rank <b>{room.jokerRank || '-'}</b></p></div>
      <div className="actions">{isHost && room.status === 'waiting' && <button onClick={startGame}>Start Game</button>}{isHost && <button className="secondary" onClick={resetGame}>Reset</button>}</div>
    </header>

    <section className="grid">
      <aside className="panel">
        <h2>Players</h2>
        {room.players.map(p => <div className={`player ${p.isTurn ? 'active' : ''}`} key={p.id}>
          <span>{p.name}{p.isHost ? ' 👑' : ''}</span><span>{p.handCount} cards</span>
        </div>)}
        <h2>Game</h2>
        <p>Status: <b>{room.status}</b></p><p>Stock: {room.stockCount}</p><p>Discard Top: <b>{cardText(room.topDiscard)}</b></p><p>{room.lastAction}</p>
        {room.winner && <div className="winner"><h3>Winner: {room.winner}</h3>{Object.entries(room.scores || {}).map(([n,s]) => <p key={n}>{n}: {s} pts</p>)}</div>}
      </aside>

      <section className="panel table">
        <h2>{isMyTurn ? 'Your Turn' : `Waiting for ${room.players[room.turnIndex]?.name}`}</h2>
        <div className="pile-row">
          <button disabled={!isMyTurn} onClick={drawStock}>Draw Stock<br/><span>{room.stockCount} cards</span></button>
          <button disabled={!isMyTurn || !room.topDiscard} onClick={drawDiscard}>Pick Discard<br/><span>{cardText(room.topDiscard)}</span></button>
          <button disabled={!isMyTurn || !selected} onClick={discard}>Discard Selected</button>
        </div>
        <h2>Your Hand</h2>
        <div className="hand">
          {sortedHand.map(card => <button key={card.id} className={`card ${selected === card.id ? 'selected' : ''} ${card.suit === '♥' || card.suit === '♦' ? 'red' : ''}`} onClick={() => setSelected(card.id)}>
            <span>{cardText(card)}</span>{(card.rank === room.jokerRank || card.isPrintedJoker) && <em>Joker</em>}
          </button>)}
        </div>
      </section>

      <section className="panel declare">
        <h2>Declare / Finish</h2>
        <p>Create valid groups using all 13 cards. Rules checked: one pure sequence, two total sequences, valid sets, jokers, and scoring.</p>
        {groups.map((g, i) => <div className="group" key={i}>
          <h3>Group {i + 1}</h3>
          <div className="mini-hand">{sortedHand.map(card => <button key={card.id} className={g.includes(card.id) ? 'mini on' : 'mini'} onClick={() => toggleInGroup(i, card.id)}>{cardText(card)}</button>)}</div>
          <p>{g.map(id => cardText(hand.find(c => c.id === id))).join(' ') || 'Select cards for this group'}</p>
        </div>)}
        <div className="actions"><button className="secondary" onClick={addGroup}>Add Group</button><button className="secondary" onClick={clearGroups}>Clear</button><button onClick={declareGame}>Declare Rummy</button></div>
        <small>{message}</small>
      </section>
    </section>
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
