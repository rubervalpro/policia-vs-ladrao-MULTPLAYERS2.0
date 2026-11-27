// Personagens do jogo e o desenho 2D deles (feito só com formas do canvas).
// O mesmo desenho é usado na tela de escolha e dentro da partida.

export const CHARACTERS = [
  {
    id: 'police_royal',
    role: 'police',
    name: 'Policial Royal',
    skin: '#fcd5b0',
    body: '#2f6fed',
    bodyDark: '#1d4ed8',
    cap: '#1e3a8a',
    capDark: '#172554',
    accent: '#facc15',
    boots: '#0f172a'
  },
  {
    id: 'police_sky',
    role: 'police',
    name: 'Policial Celeste',
    skin: '#f1c27d',
    body: '#0ea5e9',
    bodyDark: '#0369a1',
    cap: '#075985',
    capDark: '#082f49',
    accent: '#e2e8f0',
    boots: '#0c1a2b'
  },
  {
    id: 'thief_red',
    role: 'thief',
    name: 'Ladrão Vermelho',
    skin: '#e8b98a',
    body: '#dc2626',
    bodyDark: '#7f1d1d',
    cap: '#1f2937',
    capDark: '#111827',
    accent: '#fca5a5',
    beard: '#3b2412',
    bag: '#a16207',
    boots: '#1c1917'
  },
  {
    id: 'thief_orange',
    role: 'thief',
    name: 'Ladrão Laranja',
    skin: '#d9a066',
    body: '#f97316',
    bodyDark: '#9a3412',
    cap: '#374151',
    capDark: '#1f2937',
    accent: '#fdba74',
    beard: '#5b3a1e',
    bag: '#15803d',
    boots: '#292524'
  }
];

const OUTLINE = '#0b1020';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function fillStroke(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

/**
 * Desenha um personagem numa área de `size` x `size` pixels, a partir de (x, y).
 * facing: { dx, dy } direção em que ele olha.
 * opts.moving: true para animar a caminhada. opts.time: relógio em ms.
 */
export function drawCharacter(ctx, x, y, size, ch, facing = { dx: 0, dy: 1 }, opts = {}) {
  const moving = !!opts.moving;
  const time = opts.time ?? 0;
  const fx = Math.sign(facing?.dx ?? 0);
  const fy = Math.sign(facing?.dy ?? 1);
  const facingUp = fy < 0 && fx === 0;

  const phase = moving ? Math.sin(time * 0.018) : 0;
  const bob = moving ? -Math.abs(Math.sin(time * 0.018)) * 1.6 : Math.sin(time * 0.004) * 0.6;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;

  // sombra no chão
  ctx.beginPath();
  ctx.ellipse(20, 35.5, 11, 3.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  // pés (alternam ao andar)
  const footL = 33.5 - Math.max(0, phase) * 2.4;
  const footR = 33.5 - Math.max(0, -phase) * 2.4;
  ctx.beginPath();
  ctx.ellipse(14.5, footL, 5.2, 3.4, 0, 0, Math.PI * 2);
  fillStroke(ctx, ch.boots);
  ctx.beginPath();
  ctx.ellipse(25.5, footR, 5.2, 3.4, 0, 0, Math.PI * 2);
  fillStroke(ctx, ch.boots);

  // tudo daqui pra cima balança junto
  ctx.translate(0, bob);

  // corpo
  roundedRect(ctx, 11, 19.5, 18, 13, 5);
  ctx.fillStyle = ch.body;
  ctx.fill();

  if (ch.role === 'thief') {
    // camisa listrada
    ctx.save();
    roundedRect(ctx, 11, 19.5, 18, 13, 5);
    ctx.clip();
    ctx.fillStyle = ch.bodyDark;
    ctx.fillRect(11, 23.2, 18, 2.3);
    ctx.fillRect(11, 28, 18, 2.3);
    ctx.restore();
  } else {
    // cinto
    ctx.fillStyle = '#111827';
    ctx.fillRect(11.8, 29.2, 16.4, 2.6);
    ctx.fillStyle = ch.accent;
    ctx.fillRect(18.4, 28.9, 3.2, 3.2);
  }
  roundedRect(ctx, 11, 19.5, 18, 13, 5);
  ctx.stroke();

  if (ch.role === 'police') {
    // botões
    ctx.fillStyle = ch.accent;
    ctx.beginPath();
    ctx.arc(20, 23.2, 1.2, 0, Math.PI * 2);
    ctx.arc(20, 26.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // mãos
  const handL = 26.5 + phase * 1.6;
  const handR = 26.5 - phase * 1.6;
  ctx.beginPath();
  ctx.arc(8.5, handL, 3.2, 0, Math.PI * 2);
  fillStroke(ctx, ch.skin);
  ctx.beginPath();
  ctx.arc(31.5, handR, 3.2, 0, Math.PI * 2);
  fillStroke(ctx, ch.skin);

  if (ch.role === 'thief') {
    // saquinho de dinheiro na mão esquerda
    ctx.beginPath();
    ctx.arc(6.5, handL + 3.2, 5.2, 0, Math.PI * 2);
    fillStroke(ctx, ch.bag);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 6.5, handL + 3.6);
  }

  // orelhas
  ctx.beginPath();
  ctx.arc(9.4, 15.5, 2.1, 0, Math.PI * 2);
  ctx.arc(30.6, 15.5, 2.1, 0, Math.PI * 2);
  fillStroke(ctx, ch.skin);

  // cabeça
  ctx.beginPath();
  ctx.arc(20, 14.5, 11, 0, Math.PI * 2);
  fillStroke(ctx, ch.skin);

  const ox = fx * 2.2;
  const oy = fy > 0 ? 0.8 : fy < 0 ? -0.6 : 0;

  if (ch.role === 'police') {
    // olhos
    if (!facingUp) {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(16 + ox, 17.4 + oy, 1.9, 0, Math.PI * 2);
      ctx.arc(24 + ox, 17.4 + oy, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(16.6 + ox, 16.8 + oy, 0.6, 0, Math.PI * 2);
      ctx.arc(24.6 + ox, 16.8 + oy, 0.6, 0, Math.PI * 2);
      ctx.fill();

      // bochechas e sorriso
      ctx.fillStyle = 'rgba(244, 114, 128, 0.35)';
      ctx.beginPath();
      ctx.arc(13.2 + ox * 0.6, 21 + oy, 2, 0, Math.PI * 2);
      ctx.arc(26.8 + ox * 0.6, 21 + oy, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20 + ox * 0.8, 20.6 + oy, 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.lineWidth = 1.6;
    }

    // quepe
    ctx.beginPath();
    ctx.arc(20, 13, 11.4, Math.PI, 0);
    ctx.closePath();
    fillStroke(ctx, ch.cap);
    roundedRect(ctx, 8.3 + fx * 1.2, 12.2, 23.4, 3.6, 1.8);
    fillStroke(ctx, ch.capDark);
    if (!facingUp) {
      ctx.beginPath();
      ctx.arc(20 + fx * 3.2, 8.3, 2.5, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      fillStroke(ctx, ch.accent);
      ctx.lineWidth = 1.6;
    }
  } else {
    // máscara de ladrão
    roundedRect(ctx, 9.4, 15.8, 21.2, 6, 3);
    fillStroke(ctx, '#0f0f12');

    if (!facingUp) {
      // olhos brancos dentro da máscara
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(15.8 + ox, 18.8 + oy * 0.5, 2.3, 0, Math.PI * 2);
      ctx.arc(24.2 + ox, 18.8 + oy * 0.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(16.2 + ox * 1.25, 18.9 + oy * 0.5, 1.2, 0, Math.PI * 2);
      ctx.arc(24.6 + ox * 1.25, 18.9 + oy * 0.5, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // barba
      ctx.beginPath();
      ctx.moveTo(9.8, 19.8);
      ctx.quadraticCurveTo(10, 28.8, 20, 29.8);
      ctx.quadraticCurveTo(30, 28.8, 30.2, 19.8);
      ctx.lineTo(27, 23.2);
      ctx.quadraticCurveTo(20, 25, 13, 23.2);
      ctx.closePath();
      fillStroke(ctx, ch.beard);

      // bigode
      ctx.beginPath();
      ctx.ellipse(20 + ox * 0.5, 22.6, 5, 1.6, 0, 0, Math.PI * 2);
      fillStroke(ctx, ch.beard);
    }

    // gorro
    ctx.beginPath();
    ctx.arc(20, 12.5, 11.4, Math.PI, 0);
    ctx.closePath();
    fillStroke(ctx, ch.cap);
    roundedRect(ctx, 8.4, 11, 23.2, 4.4, 2.2);
    fillStroke(ctx, ch.capDark);
    ctx.beginPath();
    ctx.arc(20, 1.8, 2.6, 0, Math.PI * 2);
    fillStroke(ctx, ch.body);
  }

  ctx.restore();
}