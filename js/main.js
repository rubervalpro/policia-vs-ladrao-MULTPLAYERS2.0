import { CONFIG, TILE_TYPES } from './config.js';
import { MapGrid } from './world/MapGrid.js';
import { Renderer } from './world/Renderer.js';
import { PowerUpSystem } from './world/PowerUpSystem.js';
import { BombSystem } from './world/BombSystem.js';
import { BotController } from './ai/BotController.js';
import { CHARACTERS, drawCharacter } from './world/Characters.js';
import { MultiplayerManager } from './net/MultiplayerManager.js';

const lobbyEl = document.getElementById('lobby');
const telaJogoEl = document.getElementById('tela-jogo');
const canvasEl = document.getElementById('game-canvas');
const btnVsBot = document.getElementById('btn-vs-bot');
const btnCriarSalaOnline = document.getElementById('btn-criar-sala-online');
const boxCodigoGeradoEl = document.getElementById('box-codigo-gerado');
const codigoSalaTextoEl = document.getElementById('codigo-sala-texto');
const btnCopiarCodigo = document.getElementById('btn-copiar-codigo');
const statusHostEl = document.getElementById('status-host');
const inputCodigoSala = document.getElementById('input-codigo-sala');
const btnEntrarSala = document.getElementById('btn-entrar-sala');
const statusClienteEl = document.getElementById('status-cliente');
const infoJogadorEl = document.getElementById('info-jogador');
const infoPlacarEl = document.getElementById('info-placar');
const selecaoEl = document.getElementById('selecao-personagens');
const nomeEscolhidoEl = document.getElementById('nome-escolhido');

const mapGrid = new MapGrid();
const renderer = new Renderer(canvasEl);
const powerUpSystem = new PowerUpSystem();
const bombSystem = new BombSystem(mapGrid, powerUpSystem);
const botController = new BotController(mapGrid, bombSystem, powerUpSystem);
const net = new MultiplayerManager();

const keysPressed = new Set();
let gameMode = 'bot'; // 'bot' | 'online-host' | 'online-guest'
let gameActive = false;
let roundOver = false;
let statusOverride = '';
let lastTime = 0;
let loopToken = 0;
let syncAccumulator = 0;

// Estado de entrada remoto (usado quando somos online-host)
let guestInput = { dx: 0, dy: 0 };

// ----- Escolha de personagem -----
let selectedIndex = 0;
let p1Character = CHARACTERS[0];
let p2Character = CHARACTERS.find((c) => c.role !== p1Character.role);
const previews = [];

function selectCharacter(index) {
  selectedIndex = (index + CHARACTERS.length) % CHARACTERS.length;
  previews.forEach((p, i) => p.card.classList.toggle('ativo', i === selectedIndex));
  nomeEscolhidoEl.textContent = `Você vai jogar de: ${CHARACTERS[selectedIndex].name}`;
}

function buildCharacterSelect() {
  CHARACTERS.forEach((ch, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card-personagem';

    const preview = document.createElement('canvas');
    preview.width = 96;
    preview.height = 96;

    const nome = document.createElement('span');
    nome.className = 'nome';
    nome.textContent = ch.name;

    const papel = document.createElement('span');
    papel.className = 'papel';
    papel.textContent = ch.role === 'police' ? 'Polícia' : 'Ladrão';

    card.append(preview, nome, papel);
    card.addEventListener('click', () => selectCharacter(i));
    selecaoEl.appendChild(card);
    previews.push({ card, preview });
  });

  selectCharacter(0);
  requestAnimationFrame(menuLoop);
}

function menuLoop(time) {
  if (gameActive) return;

  previews.forEach(({ preview }, i) => {
    const c = preview.getContext('2d');
    c.clearRect(0, 0, preview.width, preview.height);
    drawCharacter(c, 0, 0, preview.width, CHARACTERS[i], { dx: 0, dy: 1 }, {
      moving: i === selectedIndex,
      time
    });
  });

  requestAnimationFrame(menuLoop);
}

// ----- Jogadores -----
function createPlayers() {
  return [
    {
      id: 'p1',
      role: p1Character.role,
      character: p1Character,
      x: 1 * CONFIG.TILE_SIZE,
      y: 1 * CONFIG.TILE_SIZE,
      facing: { dx: 0, dy: 1 },
      moving: false,
      speed: CONFIG.PLAYER_SPEED,
      blastRange: CONFIG.INITIAL_BLAST_RANGE,
      maxBombs: CONFIG.INITIAL_MAX_BOMBS,
      hasGlove: false,
      hasSkate: false,
      alive: true
    },
    {
      id: 'p2',
      role: p2Character.role,
      character: p2Character,
      x: (CONFIG.COLS - 2) * CONFIG.TILE_SIZE,
      y: (CONFIG.ROWS - 2) * CONFIG.TILE_SIZE,
      facing: { dx: 0, dy: -1 },
      moving: false,
      speed: CONFIG.PLAYER_SPEED,
      blastRange: CONFIG.INITIAL_BLAST_RANGE,
      maxBombs: CONFIG.INITIAL_MAX_BOMBS,
      hasGlove: false,
      hasSkate: false,
      alive: true
    }
  ];
}

let players = createPlayers();

function getLocalPlayer() {
  return gameMode === 'online-guest' ? players[1] : players[0];
}

function updateHud() {
  const me = getLocalPlayer();
  if (!me) return;

  const poderes = [
    me.hasGlove ? 'Luva(E)' : null,
    me.hasSkate ? 'Skate' : null
  ]
    .filter(Boolean)
    .join(', ') || 'Nenhum';

  infoJogadorEl.textContent = `${me.character.name} | Fogo: ${me.blastRange} | Bombas: ${me.maxBombs} | Vel: ${Math.round(me.speed)} | Poderes: ${poderes}`;
  infoPlacarEl.textContent = statusOverride || 'Espaço: Bomba | E: Murro | R: Reiniciar | Esc: Menu';
}

function handlePlayerEliminated(eliminatedPlayer) {
  roundOver = true;
  const localId = gameMode === 'online-guest' ? 'p2' : 'p1';
  const opponent = players.find((p) => p.id !== localId);

  if (eliminatedPlayer.id === localId) {
    statusOverride = `Você morreu na bomba! ${opponent.character.name} venceu (aperte R)`;
  } else {
    statusOverride = `Você venceu! ${eliminatedPlayer.character.name} foi eliminado (aperte R)`;
  }
  updateHud();
}

function isPlayerOverlappingTile(px, py, size, row, col) {
  const tileLeft = col * CONFIG.TILE_SIZE;
  const tileRight = tileLeft + CONFIG.TILE_SIZE;
  const tileTop = row * CONFIG.TILE_SIZE;
  const tileBottom = tileTop + CONFIG.TILE_SIZE;

  return (
    px + size > tileLeft &&
    px < tileRight &&
    py + size > tileTop &&
    py < tileBottom
  );
}

function isWalkableForPlayer(nextX, nextY, player) {
  const padding = 7;
  const size = CONFIG.TILE_SIZE - padding * 2;

  const currLeft = player.x + padding;
  const currTop = player.y + padding;
  const targetLeft = nextX + padding;
  const targetTop = nextY + padding;

  const corners = [
    { px: targetLeft, py: targetTop },
    { px: targetLeft + size, py: targetTop },
    { px: targetLeft, py: targetTop + size },
    { px: targetLeft + size, py: targetTop + size }
  ];

  const currentlyTouchingBombs = new Set(
    bombSystem.bombs
      .filter((b) => isPlayerOverlappingTile(currLeft, currTop, size, b.row, b.col))
      .map((b) => b)
  );

  return corners.every(({ px, py }) => {
    const col = Math.floor(px / CONFIG.TILE_SIZE);
    const row = Math.floor(py / CONFIG.TILE_SIZE);

    if (mapGrid.getTile(row, col) !== TILE_TYPES.EMPTY) {
      return false;
    }

    const bombAtTarget = bombSystem.bombs.find((b) => b.row === row && b.col === col);
    if (bombAtTarget) {
      if (!currentlyTouchingBombs.has(bombAtTarget)) {
        return false;
      }
    }

    return true;
  });
}

function getLocalMoveInput() {
  let dx = 0;
  let dy = 0;

  if (keysPressed.has('ArrowUp') || keysPressed.has('KeyW')) dy -= 1;
  if (keysPressed.has('ArrowDown') || keysPressed.has('KeyS')) dy += 1;
  if (keysPressed.has('ArrowLeft') || keysPressed.has('KeyA')) dx -= 1;
  if (keysPressed.has('ArrowRight') || keysPressed.has('KeyD')) dx += 1;

  return { dx, dy };
}

function applyPlayerMovement(player, rawDx, rawDy, dt) {
  player.moving = false;
  if (!player.alive || roundOver) return;

  let dx = rawDx;
  let dy = rawDy;

  if (dx !== 0 || dy !== 0) {
    player.facing = {
      dx: dx !== 0 ? Math.sign(dx) : 0,
      dy: dy !== 0 ? Math.sign(dy) : 0
    };
    player.moving = true;
  }

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  if (dx === 0 && dy === 0) return;

  bombSystem.tryPushBombWithSkate(player, dx, dy, players);

  const moveX = player.x + dx * player.speed * dt;
  const moveY = player.y + dy * player.speed * dt;

  if (isWalkableForPlayer(moveX, player.y, player)) {
    player.x = moveX;
  }
  if (isWalkableForPlayer(player.x, moveY, player)) {
    player.y = moveY;
  }
}

// ----- Sincronização Online (Host -> Guest) -----
function buildNetworkState() {
  return {
    type: 'state',
    grid: mapGrid.grid,
    roundOver,
    players: players.map((p) => ({
      id: p.id,
      role: p.role,
      characterId: p.character.id,
      x: p.x,
      y: p.y,
      facing: p.facing,
      moving: p.moving,
      speed: p.speed,
      blastRange: p.blastRange,
      maxBombs: p.maxBombs,
      hasGlove: p.hasGlove,
      hasSkate: p.hasSkate,
      alive: p.alive
    })),
    items: powerUpSystem.items,
    bombs: bombSystem.bombs.map((b) => ({
      row: b.row,
      col: b.col,
      x: b.x,
      y: b.y,
      jumpProgress: b.jumpProgress,
      timer: b.timer
    })),
    explosions: bombSystem.explosions
  };
}

function applyNetworkState(state) {
  if (state.grid) {
    mapGrid.grid = state.grid;
  }

  if (Array.isArray(state.players)) {
    state.players.forEach((sp, idx) => {
      const ch = CHARACTERS.find((c) => c.id === sp.characterId) || CHARACTERS[idx];
      if (!players[idx]) {
        players[idx] = { ...sp, character: ch };
      } else {
        Object.assign(players[idx], sp, { character: ch });
      }
    });
  }

  powerUpSystem.items = state.items || [];
  bombSystem.bombs = (state.bombs || []).map((b) => ({
    ...b,
    jumpProgress: b.jumpProgress ?? 1
  }));
  bombSystem.explosions = state.explosions || [];

  if (state.roundOver && !roundOver) {
    const dead = players.find((p) => !p.alive);
    if (dead) {
      handlePlayerEliminated(dead);
    } else {
      roundOver = true;
    }
  } else if (!state.roundOver && roundOver) {
    roundOver = false;
    statusOverride = '';
  }

  updateHud();
}

function resetMatch() {
  mapGrid.generate();
  powerUpSystem.initForMap();
  bombSystem.reset();
  botController.reset();
  players = createPlayers();
  guestInput = { dx: 0, dy: 0 };
  roundOver = false;
  statusOverride = '';
  lastTime = 0;
  updateHud();

  if (gameMode === 'online-host') {
    net.send(buildNetworkState());
  }
}

function enterArena() {
  lobbyEl.classList.add('oculto');
  telaJogoEl.classList.remove('oculto');
  keysPressed.clear();
  gameActive = true;
  renderer.render(mapGrid, players);

  const token = ++loopToken;
  requestAnimationFrame((t) => gameLoop(t, token));
}

function gameLoop(timestamp, token) {
  if (!gameActive || token !== loopToken) return;

  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  if (gameMode === 'online-guest') {
    // Convidado envia comandos contínuos de movimento ao Host e desenha o estado recebido
    const input = getLocalMoveInput();
    net.send({ type: 'input', dx: input.dx, dy: input.dy });

    renderer.render(mapGrid, players);
    powerUpSystem.draw(renderer.ctx, renderer.tileSize);
    bombSystem.draw(renderer.ctx, renderer.tileSize);

    requestAnimationFrame((t) => gameLoop(t, token));
    return;
  }

  // Modo 1vBot ou Online Host (autoridade da simulação)
  const p1 = players[0];
  const p2 = players[1];

  if (!roundOver) {
    const localInput = getLocalMoveInput();
    applyPlayerMovement(p1, localInput.dx, localInput.dy, dt);

    if (gameMode === 'bot') {
      botController.update(p2, dt, players);
      p2.moving = botController.target !== null;
    } else if (gameMode === 'online-host') {
      applyPlayerMovement(p2, guestInput.dx, guestInput.dy, dt);
    }

    powerUpSystem.updatePlayers(players);
    updateHud();
  } else {
    p1.moving = false;
    p2.moving = false;
  }

  bombSystem.update(dt, players, handlePlayerEliminated);

  if (gameMode === 'online-host') {
    syncAccumulator += dt;
    if (syncAccumulator >= 0.03) {
      syncAccumulator = 0;
      net.send(buildNetworkState());
    }
  }

  renderer.render(mapGrid, players);
  powerUpSystem.draw(renderer.ctx, renderer.tileSize);
  bombSystem.draw(renderer.ctx, renderer.tileSize);

  requestAnimationFrame((t) => gameLoop(t, token));
}

function iniciarPartidaVsBot() {
  net.disconnect();
  gameMode = 'bot';
  p1Character = CHARACTERS[selectedIndex];
  const opponents = CHARACTERS.filter((c) => c.role !== p1Character.role);
  p2Character = opponents[Math.floor(Math.random() * opponents.length)];

  resetMatch();
  enterArena();
}

function voltarAoMenu() {
  net.disconnect();
  gameActive = false;
  gameMode = 'bot';
  keysPressed.clear();
  boxCodigoGeradoEl.classList.add('oculto');
  statusHostEl.textContent = '';
  statusClienteEl.textContent = '';
  telaJogoEl.classList.add('oculto');
  lobbyEl.classList.remove('oculto');
  requestAnimationFrame(menuLoop);
}

// ----- Eventos de Rede (Multiplayer Online) -----
net.on('roomReady', ({ code }) => {
  boxCodigoGeradoEl.classList.remove('oculto');
  codigoSalaTextoEl.textContent = code;
  statusHostEl.textContent = 'Aguardando seu amigo colar o código...';
});

net.on('connected', ({ role }) => {
  if (role === 'host') {
    statusHostEl.textContent = 'Amigo conectado! Iniciando partida...';
    gameMode = 'online-host';
  } else {
    statusClienteEl.textContent = 'Conectado! Entrando na partida...';
    gameMode = 'online-guest';
  }
});

net.on('message', (msg) => {
  if (msg.type === 'hello') {
    const remoteChar = CHARACTERS.find((c) => c.id === msg.characterId);
    if (gameMode === 'online-host') {
      p1Character = CHARACTERS[selectedIndex];
      // Se o amigo escolheu o mesmo time, coloca ele no time oposto automaticamente
      if (remoteChar && remoteChar.role !== p1Character.role) {
        p2Character = remoteChar;
      } else {
        const opponents = CHARACTERS.filter((c) => c.role !== p1Character.role);
        p2Character = opponents[0];
      }
      resetMatch();
      enterArena();
    } else if (gameMode === 'online-guest') {
      p2Character = CHARACTERS[selectedIndex];
      p1Character = remoteChar || CHARACTERS[0];
      players = createPlayers();
      roundOver = false;
      statusOverride = '';
      enterArena();
    }
    return;
  }

  if (gameMode === 'online-host') {
    if (msg.type === 'input') {
      guestInput = { dx: msg.dx || 0, dy: msg.dy || 0 };
    } else if (msg.type === 'action' && !roundOver) {
      if (msg.action === 'bomb') bombSystem.placeBomb(players[1]);
      if (msg.action === 'punch') bombSystem.punchBomb(players[1], players[1].facing, players);
    } else if (msg.type === 'reset') {
      resetMatch();
    }
  } else if (gameMode === 'online-guest') {
    if (msg.type === 'state') {
      applyNetworkState(msg);
    }
  }
});

net.on('disconnected', () => {
  if (gameActive) {
    statusOverride = 'Seu amigo desconectou da sala (aperte Esc para voltar)';
    roundOver = true;
    updateHud();
  } else {
    statusHostEl.textContent = 'Conexão encerrada.';
    statusClienteEl.textContent = 'Conexão encerrada.';
  }
});

net.on('error', (message) => {
  statusHostEl.textContent = message;
  statusClienteEl.textContent = message;
});

// ----- Eventos de Botões e Teclado -----
btnVsBot.addEventListener('click', iniciarPartidaVsBot);

btnCriarSalaOnline.addEventListener('click', () => {
  statusClienteEl.textContent = '';
  boxCodigoGeradoEl.classList.remove('oculto');
  codigoSalaTextoEl.textContent = 'Gerando...';
  statusHostEl.textContent = 'Abrindo sala privada...';
  net.createRoom(CHARACTERS[selectedIndex].id);
});

btnCopiarCodigo.addEventListener('click', async () => {
  const code = codigoSalaTextoEl.textContent;
  try {
    await navigator.clipboard.writeText(code);
    btnCopiarCodigo.textContent = 'Copiado!';
    setTimeout(() => {
      btnCopiarCodigo.textContent = 'Copiar';
    }, 1500);
  } catch (_) {
    statusHostEl.textContent = `Código: ${code}`;
  }
});

btnEntrarSala.addEventListener('click', () => {
  statusHostEl.textContent = '';
  statusClienteEl.textContent = 'Conectando à sala do amigo...';
  net.joinRoom(inputCodigoSala.value, CHARACTERS[selectedIndex].id);
});

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }

  // Não captura setas enquanto o usuário digita o código no input
  if (document.activeElement === inputCodigoSala) {
    if (event.code === 'Enter') {
      btnEntrarSala.click();
    }
    return;
  }

  if (!gameActive) {
    if (event.code === 'ArrowLeft') selectCharacter(selectedIndex - 1);
    if (event.code === 'ArrowRight') selectCharacter(selectedIndex + 1);
    return;
  }

  if (event.code === 'Space' && !event.repeat && !roundOver) {
    if (gameMode === 'online-guest') {
      net.send({ type: 'action', action: 'bomb' });
    } else {
      bombSystem.placeBomb(players[0]);
    }
  }

  if (event.code === 'KeyE' && !event.repeat && !roundOver) {
    if (gameMode === 'online-guest') {
      net.send({ type: 'action', action: 'punch' });
    } else {
      bombSystem.punchBomb(players[0], players[0].facing, players);
    }
  }

  if (event.code === 'KeyR' && !event.repeat) {
    if (gameMode === 'online-guest') {
      net.send({ type: 'reset' });
    } else {
      resetMatch();
    }
  }

  if (event.code === 'Escape' && !event.repeat) {
    voltarAoMenu();
    return;
  }

  keysPressed.add(event.code);
});

window.addEventListener('keyup', (event) => {
  keysPressed.delete(event.code);
});

buildCharacterSelect();