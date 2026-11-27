import { CONFIG, TILE_TYPES } from '../config.js';

const DIRECTIONS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 }
];

// ----- Dificuldade (média) -----
// Mexa aqui para deixar o bot mais fácil ou mais difícil.
const DIFFICULTY = {
  SPEED_FACTOR: 0.85,          // velocidade do bot em relação à do jogador
  CHASE_CHANCE: 0.65,          // chance de entrar em modo perseguição a cada troca de modo
  MODE_TIME: [4, 7],           // quanto tempo (s) fica em cada modo
  BOMB_ON_TARGET_CHANCE: 0.7,  // chance de soltar bomba quando o jogador está na linha de fogo
  BOMB_CLOSE_CHANCE: 0.5,      // chance de soltar bomba quando está colado no jogador (modo perseguição)
  BOMB_COOLDOWN: [1.0, 2.2]    // intervalo (s) entre bombas do bot
};

/**
 * Bot que anda de casa em casa (tile a tile). Alterna entre:
 *  - perseguir o jogador e tentar prendê-lo com bombas;
 *  - abrir caminho quebrando blocos.
 * Sempre foge de explosões, pega power-ups e só solta bomba se tiver rota de fuga.
 */
export class BotController {
  constructor(mapGrid, bombSystem, powerUpSystem) {
    this.mapGrid = mapGrid;
    this.bombSystem = bombSystem;
    this.powerUpSystem = powerUpSystem;
    this.reset();
  }

  reset() {
    this.target = null;
    this.bombCooldown = 1.5;
    this.lastTile = null;
    this.mode = 'build';
    this.modeTimer = 2;
    this.tileMs = 400;
  }

  rand(min, max) {
    return min + Math.random() * (max - min);
  }

  updateMode(dt) {
    this.modeTimer -= dt;
    if (this.modeTimer <= 0) {
      this.mode = Math.random() < DIFFICULTY.CHASE_CHANCE ? 'chase' : 'build';
      this.modeTimer = this.rand(DIFFICULTY.MODE_TIME[0], DIFFICULTY.MODE_TIME[1]);
    }
  }

  update(bot, dt, players) {
    if (!bot.alive) return;

    this.bombCooldown -= dt;
    this.updateMode(dt);

    const speed = (bot.speed ?? CONFIG.PLAYER_SPEED) * DIFFICULTY.SPEED_FACTOR;
    this.tileMs = (CONFIG.TILE_SIZE / speed) * 1000;
    let budget = speed * dt;
    let guard = 0;

    while (budget > 0 && guard++ < 4) {
      // O destino ficou bloqueado (bomba nova)? Cancela e decide de novo.
      if (this.target && !this.isEnterable(this.target.row, this.target.col)) {
        this.target = null;
      }

      if (!this.target) {
        const tile = this.getTileUnderPlayer(bot);
        bot.x = tile.col * CONFIG.TILE_SIZE;
        bot.y = tile.row * CONFIG.TILE_SIZE;
        this.target = this.decide(bot, tile, players);
        this.lastTile = tile;
        if (!this.target) return;
        // vira o personagem para onde vai andar
        bot.facing = {
          dx: Math.sign(this.target.col - tile.col),
          dy: Math.sign(this.target.row - tile.row)
        };
      }

      const tx = this.target.col * CONFIG.TILE_SIZE;
      const ty = this.target.row * CONFIG.TILE_SIZE;
      const dx = tx - bot.x;
      const dy = ty - bot.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= budget) {
        bot.x = tx;
        bot.y = ty;
        budget -= dist;
        this.target = null;
      } else {
        bot.x += (dx / dist) * budget;
        bot.y += (dy / dist) * budget;
        budget = 0;
      }
    }
  }

  getTileUnderPlayer(player) {
    const col = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
    const row = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
    return { row, col };
  }

  isEnterable(row, col) {
    return (
      this.mapGrid.getTile(row, col) === TILE_TYPES.EMPTY &&
      !this.bombSystem.isTileBlockedByBomb(row, col)
    );
  }

  key(row, col) {
    return row * this.mapGrid.cols + col;
  }

  manhattan(a, b) {
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  }

  // Casas atingidas por uma bomba hipotética em (row, col)
  blastTiles(row, col, range) {
    const result = [{ row, col }];
    for (const d of DIRECTIONS) {
      for (let step = 1; step <= range; step++) {
        const r = row + d.dy * step;
        const c = col + d.dx * step;
        const tile = this.mapGrid.getTile(r, c);
        if (tile === TILE_TYPES.SOLID_WALL) break;
        result.push({ row: r, col: c });
        if (tile === TILE_TYPES.DESTRUCTIBLE) break;
      }
    }
    return result;
  }

  // Mapa casa -> janelas de perigo [início, fim] em ms a partir de agora.
  // Considera a reação em cadeia (uma bomba atingida explode junto).
  getDangerMap(extraBomb = null) {
    const bombs = this.bombSystem.bombs.map((b) => ({
      row: b.row,
      col: b.col,
      range: b.blastRange,
      time: b.timer
    }));
    if (extraBomb) {
      bombs.push({ row: extraBomb.row, col: extraBomb.col, range: extraBomb.range, time: CONFIG.BOMB_TIMER });
    }

    for (const b of bombs) {
      b.tiles = this.blastTiles(b.row, b.col, b.range);
    }

    // Propaga a reação em cadeia
    for (let round = 0; round < bombs.length; round++) {
      for (const a of bombs) {
        for (const b of bombs) {
          if (a === b) continue;
          if (a.tiles.some((t) => t.row === b.row && t.col === b.col) && a.time < b.time) {
            b.time = a.time;
          }
        }
      }
    }

    const map = new Map();
    const add = (row, col, start, end) => {
      const k = this.key(row, col);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push([start, end]);
    };

    for (const b of bombs) {
      for (const t of b.tiles) {
        add(t.row, t.col, b.time, b.time + CONFIG.EXPLOSION_TIME);
      }
    }
    for (const e of this.bombSystem.explosions) {
      add(e.row, e.col, 0, e.timer);
    }
    return map;
  }

  getDangerTiles(extraBomb = null) {
    return new Set(this.getDangerMap(extraBomb).keys());
  }

  // Pode passar por essa casa (chegando no passo "depth") sem estar lá na hora da explosão?
  canPassTimed(dangerMap) {
    const margin = 180;
    return (row, col, depth) => {
      const windows = dangerMap.get(this.key(row, col));
      if (!windows) return true;
      const arrive = depth * this.tileMs;
      const leave = arrive + this.tileMs;
      return windows.every(([s, e]) => leave + margin < s || arrive - margin > e);
    };
  }

  // BFS: devolve o primeiro passo do caminho até a casa que satisfaz isGoal
  findStep(start, isGoal, canEnter, maxDepth = 30) {
    const visited = new Set([this.key(start.row, start.col)]);
    const queue = [{ row: start.row, col: start.col, first: null, depth: 0 }];

    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i];
      if (cur.first && isGoal(cur.row, cur.col)) return cur.first;
      if (cur.depth >= maxDepth) continue;

      for (const d of DIRECTIONS) {
        const r = cur.row + d.dy;
        const c = cur.col + d.dx;
        const k = this.key(r, c);
        if (visited.has(k)) continue;
        if (!this.isEnterable(r, c)) continue;
        if (!canEnter(r, c, cur.depth + 1)) continue;
        visited.add(k);
        queue.push({
          row: r,
          col: c,
          first: cur.first || { row: r, col: c },
          depth: cur.depth + 1
        });
      }
    }
    return null;
  }

  // BFS: todas as casas alcançáveis (com o primeiro passo e a distância)
  reachable(start, canEnter, maxDepth = 25) {
    const visited = new Set([this.key(start.row, start.col)]);
    const queue = [{ row: start.row, col: start.col, first: null, depth: 0 }];
    const results = [];

    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i];
      if (cur.first) results.push(cur);
      if (cur.depth >= maxDepth) continue;

      for (const d of DIRECTIONS) {
        const r = cur.row + d.dy;
        const c = cur.col + d.dx;
        const k = this.key(r, c);
        if (visited.has(k)) continue;
        if (!this.isEnterable(r, c)) continue;
        if (!canEnter(r, c, cur.depth + 1)) continue;
        visited.add(k);
        queue.push({
          row: r,
          col: c,
          first: cur.first || { row: r, col: c },
          depth: cur.depth + 1
        });
      }
    }
    return results;
  }

  decide(bot, tile, players) {
    let danger = this.getDangerTiles();

    // 1) Está em perigo: foge para a casa segura mais próxima
    if (danger.has(this.key(tile.row, tile.col))) {
      return this.flee(tile);
    }

    const enemy = players.find((p) => p !== bot && p.alive);
    const range = bot.blastRange ?? CONFIG.INITIAL_BLAST_RANGE;
    const maxBombs = bot.maxBombs ?? CONFIG.INITIAL_MAX_BOMBS;

    // 2) Tenta colocar bomba (só se tiver rota de fuga)
    if (
      this.bombCooldown <= 0 &&
      this.bombSystem.countBombsFrom(bot.id) < maxBombs &&
      this.shouldPlaceBomb(tile, enemy, range) &&
      this.hasEscape(tile, range)
    ) {
      this.bombSystem.placeBomb(bot);
      this.bombCooldown = this.rand(DIFFICULTY.BOMB_COOLDOWN[0], DIFFICULTY.BOMB_COOLDOWN[1]);
      danger = this.getDangerTiles();
      return this.flee(tile);
    }

    const safe = (r, c) => !danger.has(this.key(r, c));

    // 3) Power-up por perto: pega
    if (this.powerUpSystem.items.length > 0) {
      const step = this.findStep(
        tile,
        (r, c) => this.powerUpSystem.items.some((it) => it.row === r && it.col === c),
        safe,
        7
      );
      if (step) return step;
    }

    // 4) Modo perseguição: aproxima do jogador
    if (enemy && this.mode === 'chase') {
      const step = this.chaseStep(tile, this.getTileUnderPlayer(enemy), safe);
      if (step) return step;
    }

    // 5) Modo construção (ou sem caminho até o jogador): vai quebrar blocos
    if (Math.random() < 0.85) {
      const step = this.findStep(tile, (r, c) => this.touchesDestructible(r, c), safe, 30);
      if (step) return step;
    }

    return this.wander(tile, safe);
  }

  // Escolhe, entre as casas alcançáveis, a que deixa o bot mais perto do jogador
  chaseStep(tile, enemyTile, safe) {
    let bestScore = this.manhattan(tile, enemyTile);
    let bestFirst = null;

    for (const cand of this.reachable(tile, safe, 25)) {
      const score = this.manhattan(cand, enemyTile) + 0.15 * cand.depth;
      if (score < bestScore) {
        bestScore = score;
        bestFirst = cand.first;
      }
    }
    return bestFirst;
  }

  touchesDestructible(row, col) {
    return DIRECTIONS.some(
      (d) => this.mapGrid.getTile(row + d.dy, col + d.dx) === TILE_TYPES.DESTRUCTIBLE
    );
  }

  shouldPlaceBomb(tile, enemy, range) {
    // Perto de um bloco: abre caminho
    if (this.touchesDestructible(tile.row, tile.col)) return true;

    if (enemy) {
      const et = this.getTileUnderPlayer(enemy);

      // Jogador na linha de fogo desta bomba
      const inBlast = this.blastTiles(tile.row, tile.col, range).some(
        (t) => t.row === et.row && t.col === et.col
      );
      if (inBlast && Math.random() < DIFFICULTY.BOMB_ON_TARGET_CHANCE) return true;

      // Colado no jogador durante a perseguição
      if (
        this.mode === 'chase' &&
        this.manhattan(tile, et) <= 2 &&
        Math.random() < DIFFICULTY.BOMB_CLOSE_CHANCE
      ) {
        return true;
      }
    }
    return false;
  }

  // Existe caminho para fora da explosão, a tempo?
  hasEscape(tile, range) {
    const map = this.getDangerMap({ row: tile.row, col: tile.col, range });
    const step = this.findStep(
      tile,
      (r, c) => !map.has(this.key(r, c)),
      this.canPassTimed(map),
      6
    );
    return step !== null;
  }

  flee(tile) {
    const map = this.getDangerMap();
    const goal = (r, c) => !map.has(this.key(r, c));

    // Primeiro tenta uma rota que chega a tempo; se não houver, tenta qualquer uma
    return (
      this.findStep(tile, goal, this.canPassTimed(map), 8) ||
      this.findStep(tile, goal, () => true, 8)
    );
  }

  wander(tile, safe) {
    const options = DIRECTIONS.map((d) => ({ row: tile.row + d.dy, col: tile.col + d.dx }))
      .filter((t) => this.isEnterable(t.row, t.col) && safe(t.row, t.col));

    if (options.length === 0) return null;

    const forward = options.filter(
      (t) => !(this.lastTile && t.row === this.lastTile.row && t.col === this.lastTile.col)
    );
    const pool = forward.length > 0 ? forward : options;
    return pool[Math.floor(Math.random() * pool.length)];
  }
}