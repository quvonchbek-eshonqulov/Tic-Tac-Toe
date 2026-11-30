const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const wrapper = document.getElementById('boardWrapper');

const statusText = document.getElementById('status');
const gameMode = document.getElementById('gameMode');
const difficulty = document.getElementById('difficulty');

const scoreX = document.getElementById('scoreX');
const scoreO = document.getElementById('scoreO');
const scoreDraw = document.getElementById('scoreDraw');

const xCard = document.getElementById('xCard');
const oCard = document.getElementById('oCard');

const modal = document.getElementById('resultModal');
const resultTitle = document.getElementById('resultTitle');
const resultMessage = document.getElementById('resultMessage');

const historyElement = document.getElementById('history');
const moveCountElement = document.getElementById('moveCount');
const zoomValue = document.getElementById('zoomValue');

const WIN_LENGTH = 5;
const CELL_SIZE = 42;

let stones = new Map();

let currentPlayer = 'X';
let gameActive = true;

let cameraX = 0;
let cameraY = 0;
let zoom = 1;

let scores = {
  X: 0,
  O: 0,
  draw: 0,
};

let history = [];
let winningLine = [];

let pointers = new Map();
let lastPointer = null;
let pointerStart = null;
let dragged = false;

let initialPinchDistance = 0;
let initialPinchZoom = 1;

let aiThinking = false;
let aiTimer = null;

const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function key(x, y) {
  return `${x},${y}`;
}

function getStone(x, y) {
  return stones.get(key(x, y)) || null;
}

// Canvas o'lchamlarini moslashtirish
function resizeCanvas() {
  const rect = wrapper.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawBoard();
}

// Ko'rinadigan cheksiz maydonni chizish
function drawBoard() {
  const width = wrapper.clientWidth;
  const height = wrapper.clientHeight;

  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#0d1120';
  ctx.fillRect(0, 0, width, height);

  const unit = CELL_SIZE * zoom;

  const left = cameraX - width / (2 * unit);
  const right = cameraX + width / (2 * unit);

  const top = cameraY - height / (2 * unit);
  const bottom = cameraY + height / (2 * unit);

  const startX = Math.floor(left);
  const endX = Math.ceil(right);

  const startY = Math.floor(top);
  const endY = Math.ceil(bottom);

  // Grid lines
  ctx.beginPath();

  ctx.strokeStyle = '#252b43';
  ctx.lineWidth = 1 / zoom;

  for (let x = startX; x <= endX; x++) {
    ctx.moveTo((x - cameraX) * unit + width / 2, 0);
    ctx.lineTo((x - cameraX) * unit + width / 2, height);
  }

  for (let y = startY; y <= endY; y++) {
    ctx.moveTo(0, (y - cameraY) * unit + height / 2);
    ctx.lineTo(width, (y - cameraY) * unit + height / 2);
  }

  ctx.stroke();

  // Markaz nuqtasi
  ctx.fillStyle = '#586080';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 2, 0, Math.PI * 2);
  ctx.fill();

  // Belgilar
  for (const [position, player] of stones) {
    const [x, y] = position.split(',').map(Number);

    const screenX = (x + 0.5 - cameraX) * unit + width / 2;
    const screenY = (y + 0.5 - cameraY) * unit + height / 2;

    if (
      screenX < -unit ||
      screenX > width + unit ||
      screenY < -unit ||
      screenY > height + unit
    ) {
      continue;
    }

    drawStone(screenX, screenY, player, unit);
  }

  // G'oliblik chizig'i
  if (winningLine.length > 0) {
    drawWinningLine(unit, width, height);
  }
}
// X va O belgilarini chizish
function drawStone(x, y, player, unit) {
  const radius = Math.min(unit * 0.34, 19);

  ctx.save();

  ctx.lineWidth = Math.max(2, unit * 0.075);
  ctx.lineCap = 'round';

  if (player === 'X') {
    ctx.strokeStyle = '#a58aff';
    ctx.shadowColor = '#a58aff';
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.moveTo(x - radius, y - radius);
    ctx.lineTo(x + radius, y + radius);
    ctx.moveTo(x + radius, y - radius);
    ctx.lineTo(x - radius, y + radius);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#39dce9';
    ctx.shadowColor = '#39dce9';
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// G'oliblik chizig'i
function drawWinningLine(unit, width, height) {
  if (winningLine.length < 2) return;

  const first = winningLine[0];
  const last = winningLine[winningLine.length - 1];

  const x1 = (first.x - cameraX) * unit + width / 2;
  const y1 = (first.y - cameraY) * unit + height / 2;

  const x2 = (last.x - cameraX) * unit + width / 2;
  const y2 = (last.y - cameraY) * unit + height / 2;

  ctx.save();

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 15;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.restore();
}

// Ekran koordinatasini o'yin koordinatasiga aylantirish
function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();

  const x = clientX - rect.left;
  const y = clientY - rect.top;

  return {
    x: Math.round(cameraX + (x - rect.width / 2) / (CELL_SIZE * zoom)),
    y: Math.round(cameraY + (y - rect.height / 2) / (CELL_SIZE * zoom)),
  };
}

// Tosh joylashtirish
function placeStone(x, y, player) {
  const position = key(x, y);

  if (!gameActive || stones.has(position)) return false;

  stones.set(position, player);

  history.push({
    x,
    y,
    player,
  });

  updateHistory();
  drawBoard();

  return true;
}

// O'yinchining yurishi
function getAIMove() {
  const candidates = getCandidates();

  if (candidates.length === 0) return null;

  // STUPID AI
  if (gameMode.value === 'stupid') {
    const randomIndex = Math.floor(Math.random() * candidates.length);

    return candidates[randomIndex];
  }

  // NORMAL COMPUTER AI

  const level = difficulty.value;

  if (level === 'easy') {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Computer o'zining g'alabasini qidiradi
  const winningMove = findWinningMove('O', candidates);

  if (winningMove) return winningMove;

  // Raqibni bloklaydi
  const blockingMove = findWinningMove('X', candidates);

  if (blockingMove) return blockingMove;

  let bestMove = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const { x, y } = candidate;

    const attackScore = evaluatePosition(x, y, 'O');
    const defenseScore = evaluatePosition(x, y, 'X');

    let score;

    if (level === 'medium') {
      score = attackScore;
    } else {
      score = attackScore + defenseScore * 1.1;
    }

    score += 10 / (1 + Math.abs(x) + Math.abs(y));

    if (score > bestScore) {
      bestScore = score;
      bestMove = candidate;
    }
  }

  return bestMove;
}

// G'olibni tekshirish
function checkWinner(x, y) {
  const player = getStone(x, y);

  for (const [dx, dy] of directions) {
    const line = [{ x, y }];

    // Oldinga
    let step = 1;

    while (getStone(x + dx * step, y + dy * step) === player) {
      line.push({
        x: x + dx * step,
        y: y + dy * step,
      });

      step++;
    }

    // Orqaga
    step = 1;

    while (getStone(x - dx * step, y - dy * step) === player) {
      line.unshift({
        x: x - dx * step,
        y: y - dy * step,
      });

      step++;
    }

    if (line.length >= WIN_LENGTH) {
      return line;
    }
  }

  return null;
}

// AI uchun mavjud yurishlarni aniqlash
function getCandidates() {
  const candidates = new Set();

  if (stones.size === 0) {
    return [{ x: 0, y: 0 }];
  }

  for (const position of stones.keys()) {
    const [x, y] = position.split(',').map(Number);

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        if (dx === 0 && dy === 0) continue;

        const nx = x + dx;
        const ny = y + dy;

        if (!getStone(nx, ny)) {
          candidates.add(key(nx, ny));
        }
      }
    }
  }

  return [...candidates].map((position) => {
    const [x, y] = position.split(',').map(Number);
    return { x, y };
  });
}

// Bir yo'nishdagi kombinatsiya kuchini baholash
function evaluateDirection(x, y, player, dx, dy) {
  let count = 1;
  let openEnds = 0;

  for (const sign of [1, -1]) {
    let step = 1;

    while (getStone(x + dx * step * sign, y + dy * step * sign) === player) {
      count++;
      step++;
    }

    const nextStone = getStone(x + dx * step * sign, y + dy * step * sign);

    if (!nextStone) openEnds++;
  }

  if (count >= 5) return 1000000;

  if (count === 4) {
    return openEnds === 2 ? 100000 : 10000;
  }

  if (count === 3) {
    return openEnds === 2 ? 5000 : 500;
  }

  if (count === 2) {
    return openEnds === 2 ? 200 : 50;
  }

  return 10;
}

// Umumiy pozitsiya bahosi
function evaluatePosition(x, y, player) {
  let total = 0;

  for (const [dx, dy] of directions) {
    total += evaluateDirection(x, y, player, dx, dy);
  }

  return total;
}

// Shu yurish bilan yutish mumkinmi?
function findWinningMove(player, candidates) {
  for (const candidate of candidates) {
    const { x, y } = candidate;

    stones.set(key(x, y), player);

    const win = checkWinner(x, y);

    stones.delete(key(x, y));

    if (win) return candidate;
  }

  return null;
}

// Kompyuter yurishini hisoblash
function getAIMove() {
  const candidates = getCandidates();

  if (candidates.length === 0) return null;

  const level = difficulty.value;

  if (level === 'easy') {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  // Avval o'z g'alabasini tekshirish
  const winningMove = findWinningMove('O', candidates);

  if (winningMove) return winningMove;

  // Keyin raqib g'alabasini bloklash
  const blockingMove = findWinningMove('X', candidates);

  if (blockingMove) return blockingMove;

  let bestMove = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const { x, y } = candidate;

    const attackScore = evaluatePosition(x, y, 'O');
    const defenseScore = evaluatePosition(x, y, 'X');

    let score;

    if (level === 'medium') {
      score = attackScore;
    } else {
      score = attackScore + defenseScore * 1.1;
    }

    // Markazga yaqin yurishlarga kichik ustunlik
    score += 10 / (1 + Math.abs(x) + Math.abs(y));

    if (score > bestScore) {
      bestScore = score;
      bestMove = candidate;
    }
  }

  return bestMove;
}

// Kompyuterning yurishi
function computerMove() {
  if (!gameActive) return;

  let move = getAIMove();

  if (gameMode.value === 'stupid') {
    let i = -9;
    for (; i++; ) {
      const isPlaced = !placeStone(i, -6, 'O');
      if (isPlaced) {
        continue;
      }
      break;
    }

    move = {
      x: i,
      y: -6,
    };
  }

  if (!move) {
    aiThinking = false;
    return;
  }

  placeStone(move.x, move.y, 'O');

  const result = checkWinner(move.x, move.y);

  if (result) {
    finishGame('O', result);
    return;
  }

  if (stones.size >= 2000) {
    finishGame('draw');
    return;
  }

  aiThinking = false;
  currentPlayer = 'X';

  updateStatus();
}

// O'yinni tugatish
function finishGame(winner, line = []) {
  gameActive = false;
  aiThinking = false;

  clearTimeout(aiTimer);

  if (winner === 'draw') {
    scores.draw++;

    resultTitle.textContent = "IT'S A DRAW!";
    resultMessage.textContent = 'Nobody won this round.';
  } else {
    scores[winner]++;
    winningLine = line;

    resultTitle.textContent = `${winner} WINS!`;
    resultMessage.textContent = 'Five in a row! Congratulations!';
  }

  updateScores();
  drawBoard();

  statusText.textContent =
    winner === 'draw' ? 'Game ended in a draw' : `${winner} wins!`;

  setTimeout(() => {
    modal.classList.add('show');
  }, 350);
}

// Hisoblagich
function updateScores() {
  scoreX.textContent = scores.X;
  scoreO.textContent = scores.O;
  scoreDraw.textContent = scores.draw;
}

// Kimning navbati?
function updateStatus() {
  statusText.textContent = `Player ${currentPlayer}'s turn`;

  xCard.classList.toggle('active', currentPlayer === 'X');
  oCard.classList.toggle('active', currentPlayer === 'O');
}

// Yurishlar tarixini yangilash
function updateHistory() {
  moveCountElement.textContent = `${history.length} MOVES`;

  historyElement.innerHTML = '';

  if (history.length === 0) {
    historyElement.innerHTML =
      '<p class="empty-history">No moves yet. Start playing!</p>';
    return;
  }

  const recentMoves = history.slice(-12).reverse();

  recentMoves.forEach((move, index) => {
    const item = document.createElement('div');

    item.className = `history-item ${move.player.toLowerCase()}`;

    item.textContent = `${history.length - index}. ${move.player} (${move.x}, ${
      move.y
    })`;

    historyElement.appendChild(item);
  });
}

// Yangi round
function restartRound() {
  clearTimeout(aiTimer);

  stones.clear();
  history = [];
  winningLine = [];

  currentPlayer = 'X';
  gameActive = true;
  aiThinking = false;

  modal.classList.remove('show');

  updateHistory();
  updateStatus();
  drawBoard();
}

// Yangi o'yin
function newGame() {
  scores = {
    X: 0,
    O: 0,
    draw: 0,
  };

  updateScores();
  restartRound();

  cameraX = 0;
  cameraY = 0;
  zoom = 1;

  updateZoom();
  drawBoard();
}

// Kamerani markazga qaytarish
function centerBoard() {
  cameraX = 0;
  cameraY = 0;

  drawBoard();
}

// Zoom
function setZoom(newZoom) {
  zoom = Math.max(0.35, Math.min(2.5, newZoom));

  updateZoom();
  drawBoard();
}

function updateZoom() {
  zoomValue.textContent = `${Math.round(zoom * 100)}%`;
}

// Zoomni kursor joylashuviga nisbatan o'zgartirish
function zoomAt(clientX, clientY, newZoom) {
  const rect = canvas.getBoundingClientRect();

  const screenX = clientX - rect.left;
  const screenY = clientY - rect.top;

  const oldUnit = CELL_SIZE * zoom;

  const worldX = cameraX + (screenX - rect.width / 2) / oldUnit;

  const worldY = cameraY + (screenY - rect.height / 2) / oldUnit;

  setZoom(newZoom);

  const newUnit = CELL_SIZE * zoom;

  cameraX = worldX - (screenX - rect.width / 2) / newUnit;

  cameraY = worldY - (screenY - rect.height / 2) / newUnit;

  drawBoard();
}

// Mouse va touch bilan harakatlanish
canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();

  canvas.setPointerCapture(event.pointerId);

  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
  });

  if (pointers.size === 1) {
    lastPointer = {
      x: event.clientX,
      y: event.clientY,
    };

    pointerStart = {
      x: event.clientX,
      y: event.clientY,
    };

    dragged = false;
  }

  if (pointers.size === 2) {
    const points = [...pointers.values()];

    initialPinchDistance = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );

    initialPinchZoom = zoom;
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!pointers.has(event.pointerId)) return;

  const previous = pointers.get(event.pointerId);

  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
  });

  if (pointers.size === 2) {
    const points = [...pointers.values()];

    const distance = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );

    if (initialPinchDistance > 0) {
      const centerX = (points[0].x + points[1].x) / 2;
      const centerY = (points[0].y + points[1].y) / 2;

      zoomAt(
        centerX,
        centerY,
        (initialPinchZoom * distance) / initialPinchDistance
      );
    }

    dragged = true;
    return;
  }

  if (pointers.size !== 1 || !lastPointer) return;

  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;

  if (
    Math.abs(event.clientX - pointerStart.x) > 5 ||
    Math.abs(event.clientY - pointerStart.y) > 5
  ) {
    dragged = true;
  }

  if (dragged) {
    cameraX -= dx / (CELL_SIZE * zoom);
    cameraY -= dy / (CELL_SIZE * zoom);

    drawBoard();
  }

  lastPointer = {
    x: event.clientX,
    y: event.clientY,
  };
});

function playerMove(x, y) {
  // O'yin tugagan yoki kompyuter o'ylayotgan bo'lsa
  if (!gameActive || aiThinking) return;

  // Kompyuter rejimida O inson tomonidan qo'yilmasin
  if (gameMode.value !== 'pvp' && currentPlayer === 'O') {
    return;
  }

  // X yoki O belgisini joylashtirish
  if (!placeStone(x, y, currentPlayer)) return;

  // G'olibni tekshirish
  const result = checkWinner(x, y);

  if (result) {
    finishGame(currentPlayer, result);
    return;
  }

  // Player vs Player
  if (gameMode.value === 'pvp') {
    currentPlayer = currentPlayer === 'X' ? 'O' : 'X';

    updateStatus();
  } else {
    // Player vs Computer yoki Player vs Stupid
    currentPlayer = 'O';
    aiThinking = true;

    updateStatus();

    aiTimer = setTimeout(() => {
      computerMove();
    }, 400);
  }
}

function pointerEnd(event) {
  if (!pointers.has(event.pointerId)) return;

  const position = pointers.get(event.pointerId);

  pointers.delete(event.pointerId);

  if (pointers.size === 0) {
    if (
      !dragged &&
      pointerStart &&
      Math.hypot(position.x - pointerStart.x, position.y - pointerStart.y) < 8
    ) {
      const world = screenToWorld(position.x, position.y);

      playerMove(world.x, world.y);
    }

    lastPointer = null;
    pointerStart = null;
    initialPinchDistance = 0;
  } else {
    lastPointer = null;
    pointerStart = null;
    dragged = true;
    initialPinchDistance = 0;
  }
}

canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);

// Touchpad va mouse scroll
canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();

    const factor = event.deltaY < 0 ? 1.12 : 0.89;

    zoomAt(event.clientX, event.clientY, zoom * factor);
  },
  { passive: false }
);

// Tugmalar
document.getElementById('zoomIn').addEventListener('click', () => {
  setZoom(zoom * 1.2);
});

document.getElementById('zoomOut').addEventListener('click', () => {
  setZoom(zoom / 1.2);
});

document.getElementById('centerBtn').addEventListener('click', centerBoard);

document.getElementById('restartBtn').addEventListener('click', restartRound);

document.getElementById('newGameBtn').addEventListener('click', newGame);

document.getElementById('playAgainBtn').addEventListener('click', restartRound);

// O'yin rejimi
gameMode.addEventListener('change', () => {
  difficulty.disabled = gameMode.value !== 'ai';

  document.getElementById('oName').textContent =
    gameMode.value === 'ai'
      ? 'COMPUTER'
      : gameMode.value === 'stupid'
      ? 'STUPID AI'
      : 'PLAYER O';

  restartRound();
});

// Qiyinlik
difficulty.addEventListener('change', restartRound);

// Ekran o'lchami o'zgarganda
const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(wrapper);

// Boshlash
difficulty.disabled = true;

updateScores();
updateHistory();
updateStatus();
resizeCanvas();
