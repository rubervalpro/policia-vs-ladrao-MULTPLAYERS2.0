import { CONFIG, POWERUP_TYPES } from '../config.js';

export class PowerUpSystem {
  constructor() {
    this.items = [];
    this.destroyedCount = 0;
    this.cycleIndex = 0;
    this.deck = [];
  }

  reset() {
    this.items = [];
    this.destroyedCount = 0;
    this.cycleIndex = 0;
    this.deck = [];
  }

  shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Lista com cada tipo repetido conforme POWERUP_COUNTS
  buildPool() {
    const pool = [];
    for (const [type, count] of Object.entries(CONFIG.POWERUP_COUNTS)) {
      for (let i = 0; i < count; i++) {
        pool.push(type);
      }
    }
    return pool;
  }

  initForMap() {
    this.reset();
    this.deck = this.shuffle(this.buildPool());
  }

  drawNextPowerUpType() {
    if (this.deck.length > 0) {
      return this.deck.pop();
    }

    // Baralho acabou: sorteia respeitando os mesmos pesos
    const pool = this.buildPool();
    return pool[Math.floor(Math.random() * pool.length)];
  }

  revealAtTile(row, col) {
    const cycle = CONFIG.DESTROY_CYCLE;
    const targetCount = cycle[this.cycleIndex % cycle.length];

    this.destroyedCount++;

    if (this.destroyedCount >= targetCount) {
      this.destroyedCount = 0;
      this.cycleIndex++;

      const alreadyExists = this.items.some((item) => item.row === row && item.col === col);
      if (!alreadyExists) {
        this.items.push({
          row,
          col,
          type: this.drawNextPowerUpType()
        });
      }
    }
  }

  removeAt(row, col) {
    this.items = this.items.filter((item) => !(item.row === row && item.col === col));
  }

  updatePlayers(players) {
    for (const player of players) {
      if (!player.alive) continue;

      const col = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
      const row = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);

      const index = this.items.findIndex((item) => item.row === row && item.col === col);
      if (index !== -1) {
        const [picked] = this.items.splice(index, 1);
        this.applyPowerUp(player, picked.type);
      }
    }
  }

  applyPowerUp(player, type) {
    if (type === POWERUP_TYPES.FIRE) {
      player.blastRange = Math.min(CONFIG.MAX_BLAST_RANGE, player.blastRange + 1);
    } else if (type === POWERUP_TYPES.BOMB) {
      const current = player.maxBombs ?? CONFIG.INITIAL_MAX_BOMBS;
      player.maxBombs = Math.min(CONFIG.MAX_BOMBS, current + 1);
    } else if (type === POWERUP_TYPES.BOOT) {
      player.speed = Math.min(CONFIG.MAX_PLAYER_SPEED, player.speed + CONFIG.SPEED_BOOST);
    } else if (type === POWERUP_TYPES.GLOVE) {
      player.hasGlove = true;
    } else if (type === POWERUP_TYPES.SKATE) {
      player.hasSkate = true;
    }
  }

  draw(ctx, tileSize) {
    for (const item of this.items) {
      const x = item.col * tileSize;
      const y = item.row * tileSize;

      ctx.fillStyle = '#182030';
      ctx.fillRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
      ctx.lineWidth = 2;

      if (item.type === POWERUP_TYPES.FIRE) {
        ctx.strokeStyle = '#fb923c';
        ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
        this.drawFlameIcon(ctx, x, y, tileSize);
      } else if (item.type === POWERUP_TYPES.BOMB) {
        ctx.strokeStyle = '#f472b6';
        ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
        this.drawBombIcon(ctx, x, y, tileSize);
      } else if (item.type === POWERUP_TYPES.BOOT) {
        ctx.strokeStyle = '#38bdf8';
        ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
        this.drawBootIcon(ctx, x, y);
      } else if (item.type === POWERUP_TYPES.GLOVE) {
        ctx.strokeStyle = '#60a5fa';
        ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
        this.drawGloveIcon(ctx, x, y);
      } else if (item.type === POWERUP_TYPES.SKATE) {
        ctx.strokeStyle = '#a3e635';
        ctx.strokeRect(x + 5, y + 5, tileSize - 10, tileSize - 10);
        this.drawSkateIcon(ctx, x, y);
      }
    }
  }

  drawBombIcon(ctx, x, y, size) {
    const cx = x + size / 2 - 1;
    const cy = y + size / 2 + 3;

    // corpo da bomba
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0e14';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#f472b6';
    ctx.stroke();

    // brilho
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fill();

    // pavio
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 6);
    ctx.quadraticCurveTo(cx + 8, cy - 11, cx + 11, cy - 9);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#d6d3d1';
    ctx.stroke();

    // faísca
    ctx.beginPath();
    ctx.arc(cx + 11, cy - 9, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
  }

  drawFlameIcon(ctx, x, y, size) {
    const cx = x + size / 2;
    const cy = y + size / 2 + 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.quadraticCurveTo(cx + 9, cy - 3, cx + 6, cy + 6);
    ctx.quadraticCurveTo(cx, cy + 11, cx - 6, cy + 6);
    ctx.quadraticCurveTo(cx - 9, cy - 3, cx, cy - 11);
    ctx.fillStyle = '#f97316';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy - 4);
    ctx.quadraticCurveTo(cx + 4, cy + 1, cx + 3, cy + 6);
    ctx.quadraticCurveTo(cx, cy + 9, cx - 3, cy + 6);
    ctx.quadraticCurveTo(cx - 4, cy + 1, cx, cy - 4);
    ctx.fillStyle = '#fde047';
    ctx.fill();
  }

  drawBootIcon(ctx, x, y) {
    const bx = x + 11;
    const by = y + 10;

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(bx, by, 7, 11, 2);
    ctx.roundRect(bx, by + 8, 17, 7, 3);
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(bx + 1, by + 13, 15, 2);
  }

  drawGloveIcon(ctx, x, y) {
    const gx = x + 11;
    const gy = y + 11;

    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(gx + 1, gy - 2, 3, 5);
    ctx.fillRect(gx + 5, gy - 3, 3, 6);
    ctx.fillRect(gx + 9, gy - 2, 3, 5);
    ctx.fillRect(gx + 13, gy - 1, 3, 4);

    ctx.beginPath();
    ctx.roundRect(gx, gy + 1, 16, 10, 3);
    ctx.fill();

    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(gx + 2, gy + 11, 12, 3);
  }

  drawSkateIcon(ctx, x, y) {
    const sx = x + 9;
    const sy = y + 16;

    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 2);
    ctx.lineTo(sx + 22, sy - 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(sx + 5, sy + 6, 2.5, 0, Math.PI * 2);
    ctx.arc(sx + 17, sy + 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}