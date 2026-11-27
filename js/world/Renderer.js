import { CONFIG, TILE_TYPES } from '../config.js';
import { drawCharacter } from './Characters.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tileSize = CONFIG.TILE_SIZE;
    this.canvas.width = CONFIG.COLS * this.tileSize;
    this.canvas.height = CONFIG.ROWS * this.tileSize;
  }

  render(mapGrid, players) {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawMap(mapGrid);

    if (players) {
      players.forEach((player) => {
        if (player.alive !== false) {
          this.drawPlayer(player);
        }
      });
    }
  }

  drawMap(mapGrid) {
    for (let row = 0; row < mapGrid.rows; row++) {
      for (let col = 0; col < mapGrid.cols; col++) {
        const x = col * this.tileSize;
        const y = row * this.tileSize;
        const tile = mapGrid.getTile(row, col);

        this.ctx.fillStyle = (row + col) % 2 === 0 ? '#232938' : '#262d3d';
        this.ctx.fillRect(x, y, this.tileSize, this.tileSize);

        if (tile === TILE_TYPES.SOLID_WALL) {
          this.ctx.fillStyle = '#3b4459';
          this.ctx.fillRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
          this.ctx.strokeStyle = '#525e7a';
          this.ctx.strokeRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
        } else if (tile === TILE_TYPES.DESTRUCTIBLE) {
          this.ctx.fillStyle = '#8c5a2b';
          this.ctx.fillRect(x + 4, y + 4, this.tileSize - 8, this.tileSize - 8);
          this.ctx.strokeStyle = '#b5783d';
          this.ctx.strokeRect(x + 4, y + 4, this.tileSize - 8, this.tileSize - 8);
        }
      }
    }
  }

  drawPlayer(player) {
    if (player.character) {
      drawCharacter(this.ctx, player.x, player.y, this.tileSize, player.character, player.facing, {
        moving: player.moving,
        time: performance.now()
      });
      return;
    }

    // reserva: bolinha colorida
    const centerX = player.x + this.tileSize / 2;
    const centerY = player.y + this.tileSize / 2;
    this.ctx.beginPath();
    this.ctx.arc(centerX, centerY, this.tileSize * 0.34, 0, Math.PI * 2);
    this.ctx.fillStyle = player.role === 'police' ? '#38bdf8' : '#f97316';
    this.ctx.fill();
    this.ctx.lineWidth = 2.5;
    this.ctx.strokeStyle = '#ffffff';
    this.ctx.stroke();
  }
}