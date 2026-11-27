import { CONFIG, TILE_TYPES } from '../config.js';
export class MapGrid {
  constructor() { this.rows = CONFIG.ROWS; this.cols = CONFIG.COLS; this.grid = []; this.generate(); }
  generate() {
    this.grid = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        if (r === 0 || r === this.rows - 1 || c === 0 || c === this.cols - 1) row.push(TILE_TYPES.SOLID_WALL);
        else if (r % 2 === 0 && c % 2 === 0) row.push(TILE_TYPES.SOLID_WALL);
        else {
          const isPoliceSpawn = (r === 1 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 1);
          const isThiefSpawn = (r === this.rows - 2 && c === this.cols - 2) || (r === this.rows - 2 && c === this.cols - 3) || (r === this.rows - 3 && c === this.cols - 2);
          if (isPoliceSpawn || isThiefSpawn) row.push(TILE_TYPES.EMPTY);
          else row.push(Math.random() < 0.65 ? TILE_TYPES.DESTRUCTIBLE : TILE_TYPES.EMPTY);
        }
      }
      this.grid.push(row);
    }
  }
  getTile(row, col) {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return TILE_TYPES.SOLID_WALL;
    return this.grid[row][col];
  }
}