export const CONFIG = {
  TILE_SIZE: 40,
  COLS: 15,
  ROWS: 13,
  PLAYER_SPEED: 115,
  SPEED_BOOST: 28,
  MAX_PLAYER_SPEED: 230,
  INITIAL_BLAST_RANGE: 1,
  MAX_BLAST_RANGE: 6,
  INITIAL_MAX_BOMBS: 1,
  MAX_BOMBS: 6,
  BOMB_TIMER: 2500,
  EXPLOSION_TIME: 450,
  DESTROY_CYCLE: [5, 3, 8, 4],

  // Quantos itens de cada tipo entram no "baralho" da partida.
  // Fogo e bomba são os principais; luva e skate são raros.
  POWERUP_COUNTS: {
    fire: 8,
    bomb: 8,
    boot: 4,
    glove: 2,
    skate: 2
  }
};

export const TILE_TYPES = {
  EMPTY: 0,
  SOLID_WALL: 1,
  DESTRUCTIBLE: 2
};

export const POWERUP_TYPES = {
  FIRE: 'fire',
  BOMB: 'bomb',
  BOOT: 'boot',
  GLOVE: 'glove',
  SKATE: 'skate'
};