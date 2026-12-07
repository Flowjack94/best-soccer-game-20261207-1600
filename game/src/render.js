// render.js — everything the eye sees: striped pitch with marked areas,
// two goals with nets, two readable kits, a ball that reads at speed, a
// reacting crowd, the scoreboard and clock, and the title / goal /
// full-time screens. All art is drawn on the canvas; no image files.

import { PITCH, TEAMS } from './config.js';
import { clockText } from './world.js';

const STRIPES = ['#34a853', '#2f9e4b'];
const LINE = 'rgba(255,255,255,0.92)';

// The crowd is a fixed set of dots per stand, seeded once so it never
// shimmers between frames; excitement makes them jump.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CROWD_COLORS = ['#ff5a5a', '#ffd166', '#7fd4ff', '#ffffff', '#c77dff', '#8affc1'];
const crowdDots = [];
{
  const rnd = seededRandom(20261207);
  const stands = [
    { x0: 8, y0: 6, x1: 952, y1: 52 }, // top stand
    { x0: 8, y0: 548, x1: 952, y1: 594 }, // bottom stand
    { x0: 6, y0: 56, x1: 58, y1: 544 }, // left stand
    { x0: 902, y0: 56, x1: 954, y1: 544 }, // right stand
  ];
  for (const s of stands) {
    for (let i = 0; i < 240; i++) {
      crowdDots.push({
        x: s.x0 + rnd() * (s.x1 - s.x0),
        y: s.y0 + rnd() * (s.y1 - s.y0),
        c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
        r: 2.2 + rnd() * 2.2,
        phase: rnd() * Math.PI * 2,
      });
    }
  }
}

function drawCrowd(ctx, excitement, time) {
  for (const d of crowdDots) {
    const jump = excitement > 0.5 ? Math.abs(Math.sin(time * 9 + d.phase)) * 7 * excitement : 0;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  const { left, top, right, bottom } = PITCH;
  const w = right - left;
  const h = bottom - top;
  // Mowing stripes.
  const stripeW = w / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(left + i * stripeW, top, stripeW + 1, h);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.5;
  // Boundary.
  ctx.strokeRect(left, top, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(left + w / 2, top);
  ctx.lineTo(left + w / 2, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(left + w / 2, top + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(left + w / 2, top + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas, six-yard boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? left : right;
    const sgn = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + sgn * 128), top + h / 2 - 150, 128, 300);
    ctx.strokeRect(Math.min(gx, gx + sgn * 52), top + h / 2 - 84, 52, 168);
    ctx.beginPath();
    ctx.arc(gx + sgn * 92, top + h / 2, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(gx + sgn * 92, top + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  const { left, top, bottom, right, goalWidth, goalDepth } = PITCH;
  const cy = (top + bottom) / 2;
  const gx = side === 0 ? left : right;
  const sgn = side === 0 ? -1 : 1;
  // Net: white mesh fading back from the goal line.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(gx, gx + sgn * goalDepth), cy - goalWidth / 2, goalDepth, goalWidth);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = cy - goalWidth / 2 + (i * goalWidth) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + sgn * goalDepth, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 2; i++) {
    const x = gx + (sgn * goalDepth * i) / 2;
    ctx.beginPath();
    ctx.moveTo(x, cy - goalWidth / 2);
    ctx.lineTo(x, cy + goalWidth / 2);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gx, cy - goalWidth / 2);
  ctx.lineTo(gx, cy + goalWidth / 2);
  ctx.stroke();
}

function drawPlayer(ctx, p, isControlled, time) {
  const team = TEAMS[p.team];
  const bob = p.sprinting ? Math.sin(time * 18 + p.index * 2) * 1.5 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: shirt circle with a darker ring, shorts arc below.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = team.kitDark;
  ctx.stroke();
  // Head.
  ctx.fillStyle = team.skin;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 3 + bob, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 4 + bob);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + bob);
  ctx.lineTo(p.x + p.faceX * 17, p.y + p.faceY * 17 + bob);
  ctx.stroke();
  // Stamina ring under the controlled player, and a marker above.
  if (isControlled) {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.stamina / 100));
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(p.x - 7, p.y - 26 + bob);
    ctx.lineTo(p.x + 7, p.y - 26 + bob);
    ctx.lineTo(p.x, p.y - 18 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Tired players get a small puff when their stamina is low.
  if (p.stamina < 25) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('…', p.x, p.y - 24 + bob);
  }
}

function drawBall(ctx, ball, time) {
  const scale = 1 + ball.z / 260;
  const r = 7 * Math.min(scale, 1.5);
  // Shadow stays on the grass and shrinks as the ball climbs.
  const shadowR = 7 * Math.max(0.45, 1 - ball.z / 320);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball: white with black patches; it spins while it flies.
  const by = ball.y - ball.z * 0.55;
  ctx.save();
  ctx.translate(ball.x, by);
  ctx.rotate(time * 3 + ball.x * 0.01);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScoreboard(ctx, match) {
  const w = 340;
  const h = 52;
  const x = (960 - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(8,24,14,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText('MER', x + 16, y + 19);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText('ELA', x + w - 52, y + 19);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.fillText(`${match.score[0]}  -  ${match.score[1]}`, 480, y + 20);
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillStyle = '#ffe14d';
  const minute = Math.floor((match.clock / 180) * 90);
  ctx.fillText(`${clockText(match)}  ·  ${minute}'`, 480, y + 42);
  // Stamina bar of the controlled player, under the board.
  const p = match.players[match.controlled];
  if (p && match.phase === 'play') {
    ctx.fillStyle = 'rgba(8,24,14,0.8)';
    ctx.beginPath();
    ctx.roundRect(x + 70, y + h + 4, w - 140, 10, 5);
    ctx.fill();
    ctx.fillStyle = p.stamina < 25 ? '#ff5a5a' : '#7ee787';
    const bw = (w - 140 - 4) * (p.stamina / 100);
    ctx.beginPath();
    ctx.roundRect(x + 72, y + h + 6, Math.max(0, bw), 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillText(`STAMINA #${p.number}`, 480, y + h + 22);
  }
}

function drawBanner(ctx, title, sub, color = '#ffffff') {
  ctx.fillStyle = 'rgba(6,18,10,0.72)';
  ctx.fillRect(0, 210, 960, 150);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = 'bold 54px Verdana, sans-serif';
  ctx.fillText(title, 480, 262);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px Verdana, sans-serif';
    ctx.fillText(sub, 480, 312);
  }
}

export function render(ctx, match, time) {
  const W = 960;
  const H = 600;
  // Outer ground and stands.
  ctx.fillStyle = '#12351f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d2a18';
  ctx.fillRect(0, 0, W, 60);
  ctx.fillRect(0, 540, W, 60);
  ctx.fillRect(0, 60, 64, 480);
  ctx.fillRect(896, 60, 64, 480);
  drawCrowd(ctx, match.crowdExcitement, time);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);

  // Ball under the players so a carrier reads as dribbling it.
  drawBall(ctx, match.ball, time);
  for (let i = 0; i < match.players.length; i++) {
    drawPlayer(ctx, match.players[i], i === match.controlled && match.phase === 'play', time);
  }

  drawScoreboard(ctx, match);

  if (match.phase === 'title') {
    ctx.fillStyle = 'rgba(6,18,10,0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText('LIGA NUSANTARA  ·  STADION GELORA MERPATI', 480, 138);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px Verdana, sans-serif';
    ctx.fillText('MERPATI vs ELANG', 480, 200);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = 'bold 30px Verdana, sans-serif';
    ctx.fillText('MERPATI FC', 300, 258);
    ctx.fillStyle = '#ffb347';
    ctx.fillText('ELANG FC', 660, 258);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px Verdana, sans-serif';
    ctx.fillText('90 menit  ·  5 lawan 5  ·  siapa yang angkat trofi?', 480, 306);
    ctx.font = '18px Verdana, sans-serif';
    ctx.fillStyle = '#cfe6d4';
    ctx.fillText('WASD / panah — gerak      Spasi / X — oper      C — tembak', 480, 348);
    ctx.fillText('Shift — sprint / tembak keras      Klik mouse — oper ke arah klik', 480, 376);
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 24px Verdana, sans-serif';
      ctx.fillText('Tekan ENTER untuk kick-off', 480, 436);
    }
  } else if (match.phase === 'goal') {
    drawBanner(ctx, 'GOL!', match.goalMessage, '#ffe14d');
  } else if (match.phase === 'fulltime') {
    const winner =
      match.score[0] > match.score[1]
        ? 'MERPATI FC MENANG!'
        : match.score[1] > match.score[0]
          ? 'ELANG FC MENANG!'
          : 'SERI — POIN DIBAGI!';
    drawBanner(ctx, 'PELUIT AKHIR', `${winner}  ${match.score[0]} - ${match.score[1]}`, '#ffffff');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe6d4';
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillText(
      `Tembakan ${match.stats.shots[0]} - ${match.stats.shots[1]}   ·   Operan ${match.stats.passes[0]} - ${match.stats.passes[1]}`,
      480,
      332,
    );
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('Tekan ENTER untuk main lagi', 480, 396);
  } else if (match.paused) {
    drawBanner(ctx, 'JEDA', 'Tekan P untuk lanjut  ·  R untuk ulang laga', '#ffffff');
  }
}
