// shots.js — picking where a pass or a shot goes.
// The human's Space pass and the mouse-click pass both ask here: the best
// teammate in the direction the carrier faces, or the best runner upfield.
// Shooting aims at the far post, away from the keeper.

import { PITCH, TEAMS } from './config.js';
import { goalLineX } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The teammate who is most open and furthest upfield in the direction the
// carrier is facing. Returns null when nobody is worth passing to.
export function choosePassTarget(match, from) {
  const dir = TEAMS[from.team].attackDir;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== from.team || mate === from || mate.role === 'GK') continue;
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d < 26) continue;
    // Favour teammates ahead of the carrier and in the facing direction.
    const forward = dx * dir;
    const facing = (dx * from.faceX + dy * from.faceY) / d;
    let open = Infinity;
    for (const opp of match.players) {
      if (opp.team === from.team) continue;
      open = Math.min(open, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    const score = forward * 0.9 + facing * 130 + Math.min(open, 220) * 0.7 - d * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// A pass aimed at a point on the pitch (mouse click): pick the teammate
// nearest that point, so a click behind the carrier still finds a man.
export function choosePassTargetNear(match, from, point) {
  let best = null;
  let bestD = Infinity;
  for (const mate of match.players) {
    if (mate.team !== from.team || mate === from || mate.role === 'GK') continue;
    const d = Math.hypot(mate.x - point.x, mate.y - point.y);
    if (d < bestD) {
      bestD = d;
      best = mate;
    }
  }
  return best;
}

// Where to shoot from `from`: the far post of the goal attacked, with a
// little height so the ball rises over the keeper. Returns {x, y}.
export function shootAimPoint(match, from) {
  const gx = goalLineX(from.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  // Far post: the side of the mouth away from the carrier.
  const farY = from.y < cy ? cy + PITCH.goalWidth / 2 - 16 : cy - PITCH.goalWidth / 2 + 16;
  return { x: gx, y: clamp(farY, cy - PITCH.goalWidth / 2 + 10, cy + PITCH.goalWidth / 2 - 10) };
}

// True when a shot from here has a realistic chance: close enough and with
// a lane to goal.
export function isGoodShot(match, from) {
  const gx = goalLineX(from.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const d = Math.hypot(gx - from.x, cy - from.y);
  return d < 330;
}
