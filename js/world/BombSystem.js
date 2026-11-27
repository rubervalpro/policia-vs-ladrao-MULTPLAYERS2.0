import { CONFIG, TILE_TYPES } from '../config.js';

export class BombSystem {
  constructor(mapGrid, powerUpSystem) {
    this.mapGrid = mapGrid;
    this.powerUpSystem = powerUpSystem;
    this.bombs = [];
    this.explosions = [];
  }

  reset() {
    this.bombs = [];
    this.explosions = [];
  }

  wrapIndex(val, max) {
    return ((val % max) + max) % max;
  }

  hasBombFrom(playerId) {
    return this.bombs.some((b) => b.ownerId === playerId);
  }

  countBombsFrom(playerId) {
    return this.bombs.filter((b) => b.ownerId === playerId).length;
  }

  placeBomb(player) {
    if (!player.alive) return;

    const col = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
    const row = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);

    const alreadyHasBomb = this.bombs.some((b) => b.row === row && b.col === col);
    if (alreadyHasBomb) return;

    const maxBombs = player.maxBombs ?? CONFIG.INITIAL_MAX_BOMBS;
    if (this.countBombsFrom(player.id) >= maxBombs) return;

    const px = col * CONFIG.TILE_SIZE;
    const py = row * CONFIG.TILE_SIZE;

    this.bombs.push({
      row,
      col,
      x: px,
      y: py,
      slideDx: 0,
      slideDy: 0,
      jumpStartX: px,
      jumpStartY: py,
      jumpTargetX: px,
      jumpTargetY: py,
      jumpProgress: 1,
      timer: CONFIG.BOMB_TIMER,
      blastRange: player.blastRange ?? CONFIG.INITIAL_BLAST_RANGE,
      ownerId: player.id
    });
  }

  isTileBlockedByBomb(row, col) {
    return this.bombs.some((b) => b.row === row && b.col === col);
  }

  isTileFreeForLanding(row, col, players, ignoreBomb = null) {
    const tile = this.mapGrid.getTile(row, col);
    if (tile !== TILE_TYPES.EMPTY) return false;

    const hasOtherBomb = this.bombs.some(
      (b) => b !== ignoreBomb && b.row === row && b.col === col
    );
    if (hasOtherBomb) return false;

    const hasPlayer = players.some((pl) => {
      if (!pl.alive) return false;
      const c = Math.floor((pl.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
      const r = Math.floor((pl.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
      return r === row && c === col;
    });

    return !hasPlayer;
  }

  punchBomb(player, facingDir, players) {
    if (!player.hasGlove || !player.alive) return false;

    const dx = facingDir.dx || 0;
    const dy = facingDir.dy || 1;

    const pCol = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
    const pRow = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);

    const targetBomb =
      this.bombs.find(
        (b) =>
          b.col === this.wrapIndex(pCol + dx, this.mapGrid.cols) &&
          b.row === this.wrapIndex(pRow + dy, this.mapGrid.rows) &&
          b.jumpProgress >= 1
      ) ||
      this.bombs.find(
        (b) => b.col === pCol && b.row === pRow && b.jumpProgress >= 1
      );

    if (!targetBomb) return false;

    targetBomb.slideDx = 0;
    targetBomb.slideDy = 0;

    let landingCol = this.wrapIndex(targetBomb.col + dx * 2, this.mapGrid.cols);
    let landingRow = this.wrapIndex(targetBomb.row + dy * 2, this.mapGrid.rows);

    const maxAttempts = this.mapGrid.cols * this.mapGrid.rows;
    let attempts = 0;
    let stepOffset = 2;
    let bounceBack = false;

    while (!this.isTileFreeForLanding(landingRow, landingCol, players, targetBomb) && attempts < maxAttempts) {
      attempts++;
      if (!bounceBack && stepOffset < 6) {
        stepOffset++;
      } else {
        bounceBack = true;
        stepOffset--;
      }

      const effectiveStep = Math.max(1, stepOffset);
      landingCol = this.wrapIndex(targetBomb.col + dx * effectiveStep, this.mapGrid.cols);
      landingRow = this.wrapIndex(targetBomb.row + dy * effectiveStep, this.mapGrid.rows);
    }

    targetBomb.jumpStartX = targetBomb.x;
    targetBomb.jumpStartY = targetBomb.y;
    targetBomb.jumpTargetX = landingCol * CONFIG.TILE_SIZE;
    targetBomb.jumpTargetY = landingRow * CONFIG.TILE_SIZE;
    targetBomb.jumpProgress = 0;

    return true;
  }

  tryPushBombWithSkate(player, dx, dy, players) {
    if (!player.hasSkate || (dx === 0 && dy === 0)) return false;

    const pCol = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
    const pRow = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);

    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const targetCol = pCol + stepX;
    const targetRow = pRow + stepY;

    const bomb = this.bombs.find(
      (b) =>
        b.row === targetRow &&
        b.col === targetCol &&
        b.slideDx === 0 &&
        b.slideDy === 0 &&
        b.jumpProgress >= 1
    );
    if (!bomb) return false;

    const bombLeft = bomb.col * CONFIG.TILE_SIZE;
    const bombRight = bombLeft + CONFIG.TILE_SIZE;
    const bombTop = bomb.row * CONFIG.TILE_SIZE;
    const bombBottom = bombTop + CONFIG.TILE_SIZE;

    const nextPlayerLeft = player.x + dx * player.speed * 0.03 + 7;
    const nextPlayerRight = player.x + dx * player.speed * 0.03 + CONFIG.TILE_SIZE - 7;
    const nextPlayerTop = player.y + dy * player.speed * 0.03 + 7;
    const nextPlayerBottom = player.y + dy * player.speed * 0.03 + CONFIG.TILE_SIZE - 7;

    const touching =
      nextPlayerRight > bombLeft &&
      nextPlayerLeft < bombRight &&
      nextPlayerBottom > bombTop &&
      nextPlayerTop < bombBottom;

    if (!touching) return false;

    const nextTileRow = bomb.row + stepY;
    const nextTileCol = bomb.col + stepX;
    const tileAhead = this.mapGrid.getTile(nextTileRow, nextTileCol);
    const bombAhead = this.isTileBlockedByBomb(nextTileRow, nextTileCol);
    const playerAhead = players.some((pl) => {
      if (!pl.alive) return false;
      const c = Math.floor((pl.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
      const r = Math.floor((pl.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
      return r === nextTileRow && c === nextTileCol;
    });

    if (tileAhead === TILE_TYPES.EMPTY && !bombAhead && !playerAhead) {
      bomb.slideDx = stepX;
      bomb.slideDy = stepY;
      return true;
    }

    return false;
  }

  update(dt, players, onPlayerEliminated) {
    const slideSpeed = 260;
    const jumpDuration = 0.28;

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      if (!bomb) continue; // a reação em cadeia pode ter removido bombas

      bomb.timer -= dt * 1000;

      if (bomb.jumpProgress < 1) {
        bomb.jumpProgress = Math.min(1, bomb.jumpProgress + dt / jumpDuration);
        const t = bomb.jumpProgress;
        bomb.x = bomb.jumpStartX + (bomb.jumpTargetX - bomb.jumpStartX) * t;
        bomb.y = bomb.jumpStartY + (bomb.jumpTargetY - bomb.jumpStartY) * t;

        if (bomb.jumpProgress >= 1) {
          bomb.x = bomb.jumpTargetX;
          bomb.y = bomb.jumpTargetY;
          bomb.col = Math.round(bomb.x / CONFIG.TILE_SIZE);
          bomb.row = Math.round(bomb.y / CONFIG.TILE_SIZE);
        }
      } else if (bomb.slideDx !== 0 || bomb.slideDy !== 0) {
        const nextX = bomb.x + bomb.slideDx * slideSpeed * dt;
        const nextY = bomb.y + bomb.slideDy * slideSpeed * dt;

        const targetCol = bomb.col + bomb.slideDx;
        const targetRow = bomb.row + bomb.slideDy;
        const targetPixelX = targetCol * CONFIG.TILE_SIZE;
        const targetPixelY = targetRow * CONFIG.TILE_SIZE;

        const reachedTarget =
          (bomb.slideDx > 0 && nextX >= targetPixelX) ||
          (bomb.slideDx < 0 && nextX <= targetPixelX) ||
          (bomb.slideDy > 0 && nextY >= targetPixelY) ||
          (bomb.slideDy < 0 && nextY <= targetPixelY);

        if (reachedTarget) {
          bomb.x = targetPixelX;
          bomb.y = targetPixelY;
          bomb.col = targetCol;
          bomb.row = targetRow;

          const afterCol = bomb.col + bomb.slideDx;
          const afterRow = bomb.row + bomb.slideDy;
          const canContinue =
            this.mapGrid.getTile(afterRow, afterCol) === TILE_TYPES.EMPTY &&
            !this.isTileBlockedByBomb(afterRow, afterCol);

          if (!canContinue) {
            bomb.slideDx = 0;
            bomb.slideDy = 0;
          }
        } else {
          bomb.x = nextX;
          bomb.y = nextY;
        }
      }

      if (bomb.timer <= 0) {
        // remove ANTES de detonar, para a reação em cadeia não reprocessar esta bomba
        const idx = this.bombs.indexOf(bomb);
        if (idx !== -1) this.bombs.splice(idx, 1);
        this.detonate(bomb, players, onPlayerEliminated);
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].timer -= dt * 1000;
      if (this.explosions[i].timer <= 0) {
        this.explosions.splice(i, 1);
      }
    }
  }

  detonate(bomb, players, onPlayerEliminated) {
    const tiles = [{ row: bomb.row, col: bomb.col }];
    const destroyedBlocks = [];
    const dirs = [
      { dr: -1, dc: 0 },
      { dr: 1, dc: 0 },
      { dr: 0, dc: -1 },
      { dr: 0, dc: 1 }
    ];

    for (const { dr, dc } of dirs) {
      for (let step = 1; step <= bomb.blastRange; step++) {
        const r = bomb.row + dr * step;
        const c = bomb.col + dc * step;
        const tile = this.mapGrid.getTile(r, c);

        if (tile === TILE_TYPES.SOLID_WALL) {
          break;
        }

        tiles.push({ row: r, col: c });

        if (tile === TILE_TYPES.DESTRUCTIBLE) {
          this.mapGrid.grid[r][c] = TILE_TYPES.EMPTY;
          destroyedBlocks.push({ row: r, col: c });
          break;
        }
      }
    }

    // 1) A explosão destrói power-ups que já estavam no chão
    for (const t of tiles) {
      this.powerUpSystem.removeAt(t.row, t.col);
      this.explosions.push({
        row: t.row,
        col: t.col,
        timer: CONFIG.EXPLOSION_TIME
      });
    }

    // 2) SÓ DEPOIS revela os novos power-ups dos blocos quebrados.
    //    (Antes isso era feito dentro do loop de direções, e o passo 1
    //    apagava o power-up recém-criado no mesmo instante.)
    for (const b of destroyedBlocks) {
      this.powerUpSystem.revealAtTile(b.row, b.col);
    }

    // 3) Reação em cadeia: bombas atingidas explodem na hora
    for (const other of this.bombs) {
      if (tiles.some((t) => t.row === other.row && t.col === other.col)) {
        other.timer = 0;
      }
    }

    if (players) {
      for (const player of players) {
        if (!player.alive) continue;

        const pCol = Math.floor((player.x + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);
        const pRow = Math.floor((player.y + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE);

        const hit = tiles.some((t) => t.row === pRow && t.col === pCol);
        if (hit) {
          player.alive = false;
          if (onPlayerEliminated) {
            onPlayerEliminated(player);
          }
        }
      }
    }
  }

  draw(ctx, tileSize) {
    for (const bomb of this.bombs) {
      const isJumping = bomb.jumpProgress < 1;
      const arcLift = isJumping ? Math.sin(bomb.jumpProgress * Math.PI) * 18 : 0;

      const cx = bomb.x + tileSize / 2;
      const cy = bomb.y + tileSize / 2 - arcLift;
      const pulse = Math.sin(performance.now() * 0.02) * 2;
      const radius = tileSize * 0.28 + pulse;

      if (isJumping) {
        ctx.beginPath();
        ctx.ellipse(
          bomb.x + tileSize / 2,
          bomb.y + tileSize / 2 + 6,
          radius * 0.85,
          radius * 0.45,
          0,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#111318';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx - 3, cy - 3, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
    }

    for (const exp of this.explosions) {
      const x = exp.col * tileSize;
      const y = exp.row * tileSize;

      ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6);

      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.fillRect(x + 10, y + 10, tileSize - 20, tileSize - 20);
    }
  }
}