// world.js — the match itself: players, ball physics, possession, AI and
// the rules that decide goals, throw-ins and the end of the match.
// Teams are 5-a-side: one keeper and four outfielders each.

import { AI, MATCH_SECONDS, PHYSICS, PITCH, STAMINA, TEAMS } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// Home spots per role, in fractions of the field, from the team's own
// goal (0) to the goal it attacks (1). Mirrored for the away team.
const FORMATION = {
  GK: { x: 0.04, y: 0.5 },
  DF: { x: 0.26, y: 0.5 },
  MF: { x: 0.48, y: 0.32 },
  FW: { x: 0.62, y: 0.5 },
  WG: { x: 0.5, y: 0.68 },
};
const ROLES = ['GK', 'DF', 'MF', 'FW', 'WG'];

function homeSpot(team, role) {
  const f = FORMATION[role];
  const dir = TEAMS[team].attackDir;
  const fx = dir === 1 ? f.x : 1 - f.x;
  return {
    x: PITCH.left + fx * (PITCH.right - PITCH.left),
    y: PITCH.top + f.y * (PITCH.bottom - PITCH.top),
  };
}

function makePlayer(team, index) {
  const role = ROLES[index];
  const home = homeSpot(team, role);
  return {
    team,
    index,
    role,
    number: team === 0 ? [1, 4, 8, 9, 11][index] : [1, 3, 6, 10, 7][index],
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    faceX: TEAMS[team].attackDir,
    faceY: 0,
    home,
    stamina: STAMINA.max,
    sprinting: false,
    aiTimer: Math.random() * 0.5,
    aiTarget: { x: home.x, y: home.y },
    aiDecision: 0,
  };
}

export function createMatch() {
  const players = [];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) players.push(makePlayer(t, i));
  }
  return {
    players,
    ball: {
      x: (PITCH.left + PITCH.right) / 2,
      y: (PITCH.top + PITCH.bottom) / 2,
      z: 0, // height above the grass; shots climb, passes hop
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0, // sideways bend while the ball flies
      hot: false, // true while a shot flies: too fast to trap, only the keeper can parry it
      owner: null, // the player carrying it, or null when loose
      lastTouch: 0,
    },
    score: [0, 0],
    clock: 0, // real seconds elapsed; shown as 0..90 match minutes
    phase: 'title', // title | play | goal | fulltime
    phaseTime: 0,
    kickoffTeam: 0,
    controlled: 3, // index into players: Merpati's FW to start
    lastScorer: -1,
    goalMessage: '',
    events: [], // text log for the full-time screen
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      completedPasses: [0, 0],
    },
    lastSteal: -10, // clock time of the last tackle, to space them out
    crowdExcitement: 0.12,
    paused: false,
  };
}

export function matchMinute(match) {
  return (match.clock / MATCH_SECONDS) * 90;
}

export function clockText(match) {
  const m = Math.floor(matchMinute(match));
  const s = Math.floor((matchMinute(match) - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function goalLineX(team) {
  // The x of the goal the given team attacks.
  return TEAMS[team].attackDir === 1 ? PITCH.right : PITCH.left;
}

export function ownGoalLineX(team) {
  return TEAMS[team].attackDir === 1 ? PITCH.left : PITCH.right;
}

function goalMouth() {
  const cy = (PITCH.top + PITCH.bottom) / 2;
  return { top: cy - PITCH.goalWidth / 2, bottom: cy + PITCH.goalWidth / 2 };
}

export function resetKickoff(match, kickingTeam) {
  match.kickoffTeam = kickingTeam;
  for (const p of match.players) {
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.faceX = TEAMS[p.team].attackDir;
    p.faceY = 0;
  }
  // The kicking team's forward starts on the ball at centre.
  const taker = match.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  match.ball.x = (PITCH.left + PITCH.right) / 2;
  match.ball.y = (PITCH.top + PITCH.bottom) / 2;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.spin = 0;
  match.ball.hot = false;
  match.ball.owner = taker;
  match.ball.lastTouch = kickingTeam;
  match.controlled = match.players.indexOf(taker);
  match.phaseTime = 0;
}

// The outfielder of `team` nearest the ball; the human controls this one.
export function nearestOutfielder(match, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function switchControlToBall(match) {
  const p = nearestOutfielder(match, 0);
  if (p) match.controlled = match.players.indexOf(p);
}

// ---- ball flight -------------------------------------------------------

function updateBallFlight(match, dt) {
  const b = match.ball;
  if (b.owner) {
    // Glued to the carrier's feet, just ahead of them.
    const p = b.owner;
    b.x = p.x + p.faceX * (PHYSICS.playerRadius + PHYSICS.ballRadius - 2);
    b.y = p.y + p.faceY * (PHYSICS.playerRadius + PHYSICS.ballRadius - 2);
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.spin = 0;
    return;
  }
  // Spin bends the ball sideways while it flies (curved shots, bent passes).
  if (b.spin !== 0 && (b.vx !== 0 || b.vy !== 0)) {
    const speed = Math.hypot(b.vx, b.vy);
    const px = -b.vy / speed;
    const py = b.vx / speed;
    b.vx += px * b.spin * dt;
    b.vy += py * b.spin * dt;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (b.z > 0) b.vz -= PHYSICS.gravityZ * dt;
  if (b.z <= 0) {
    if (b.vz < -140) {
      // A hard landing bounces once, softly.
      b.z = 0;
      b.vz = -b.vz * 0.32;
    } else {
      b.z = 0;
      b.vz = 0;
    }
  }
  const ground = Math.pow(PHYSICS.friction, dt * 60);
  b.vx *= ground;
  b.vy *= ground;
  if (Math.hypot(b.vx, b.vy) < PHYSICS.ballStopSpeed && b.z === 0) {
    b.vx = 0;
    b.vy = 0;
  }
}

// A loose ball is trapped by the first player close enough to it. A shot
// in flight (hot) is too fast to trap: outfielders cannot stop it, and the
// keeper can only parry it — a deflection, not a catch — and only when
// they are close to its line. Aim at a corner to beat the keeper.
function tryTrapBall(match) {
  const b = match.ball;
  if (b.owner || b.z > 26) return;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 700) return; // too hot to control
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < PHYSICS.catchRadius + PHYSICS.playerRadius && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return;
  if (b.hot && speed > 420) {
    if (best.role === 'GK') {
      // The keeper gets a hand to it: parry it away, with a chance to miss.
      const saveChance = Math.max(0.15, Math.min(0.85, 1 - bestD / 60));
      if (Math.random() < saveChance) {
        b.vx = -b.vx * 0.42 + (Math.random() - 0.5) * 160;
        b.vy = b.vy * 0.3 + (Math.random() - 0.5) * 320;
        b.vz = 130;
        b.hot = false;
        b.lastTouch = best.team;
        return;
      }
      return; // beaten — the ball flies on toward goal
    }
    return; // an outfielder cannot trap a rocket
  }
  b.owner = best;
  b.hot = false;
  b.lastTouch = best.team;
  if (best.team === 0) switchControlToBall(match);
}

// ---- goals and throw-ins -----------------------------------------------

function checkGoal(match) {
  const b = match.ball;
  if (b.owner) return null;
  const mouth = goalMouth();
  // Crossed the right line inside the mouth, low enough: Elang concede.
  if (b.x > PITCH.right && b.y > mouth.top && b.y < mouth.bottom && b.z < PITCH.crossbarZ) return 0;
  if (b.x < PITCH.left && b.y > mouth.top && b.y < mouth.bottom && b.z < PITCH.crossbarZ) return 1;
  return null;
}

function checkOutOfBounds(match) {
  const b = match.ball;
  if (b.owner) return;
  const mouth = goalMouth();
  const inMouthY = b.y > mouth.top && b.y < mouth.bottom;
  // Behind a goal line but outside the mouth: the other team restarts.
  if (b.x > PITCH.right + 4 && !inMouthY) restartFromThrowIn(match, 1);
  else if (b.x < PITCH.left - 4 && !inMouthY) restartFromThrowIn(match, 0);
  else if (b.y < PITCH.top - 4) restartFromThrowIn(match, b.lastTouch === 0 ? 1 : 0, 'side');
  else if (b.y > PITCH.bottom + 4) restartFromThrowIn(match, b.lastTouch === 0 ? 1 : 0, 'side');
}

function restartFromThrowIn(match, team, kind = 'goal') {
  const b = match.ball;
  if (kind === 'side') {
    b.x = clamp(b.x, PITCH.left + 40, PITCH.right - 40);
    b.y = b.y < PITCH.top ? PITCH.top + 24 : PITCH.bottom - 24;
  } else {
    b.x = team === 0 ? PITCH.left + 120 : PITCH.right - 120;
    b.y = (PITCH.top + PITCH.bottom) / 2;
  }
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.spin = 0;
  b.hot = false;
  const taker = nearestOutfielder(match, team);
  b.owner = taker;
  b.lastTouch = team;
  if (team === 0) switchControlToBall(match);
}

// ---- movement ----------------------------------------------------------

function movePlayer(match, p, tx, ty, dt, wantSprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let top = PHYSICS.walkSpeed;
  p.sprinting = false;
  if (wantSprint && p.stamina > 1 && d > 4) {
    top = PHYSICS.sprintSpeed;
    p.sprinting = true;
    p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  } else {
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  }
  if (match.ball.owner === p) {
    top = Math.min(top, p.sprinting ? 245 : PHYSICS.ballControlSpeed);
  }
  if (p.stamina < STAMINA.tiredBelow) top *= STAMINA.tiredFactor;
  if (d > 2) {
    const wantVx = (dx / d) * top;
    const wantVy = (dy / d) * top;
    p.vx += (wantVx - p.vx) * Math.min(1, (PHYSICS.accel / top) * dt);
    p.vy += (wantVy - p.vy) * Math.min(1, (PHYSICS.accel / top) * dt);
    p.faceX = dx / d;
    p.faceY = dy / d;
  } else {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.left - 30, PITCH.right + 30);
  p.y = clamp(p.y, PITCH.top - 18, PITCH.bottom + 18);
}

// Keep players from standing inside each other.
function separatePlayers(match) {
  const ps = match.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PHYSICS.playerRadius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// A tackle: an opponent right on top of the carrier pokes the ball loose.
// This is what stops a pressing defender grinding against the carrier
// forever — instead of shoving, they win (or lose) the ball.
function tryTackle(match) {
  const b = match.ball;
  if (!b.owner) return;
  if (match.clock - match.lastSteal < PHYSICS.stealCooldown) return;
  const carrier = b.owner;
  for (const q of match.players) {
    if (q.team === carrier.team) continue;
    if (dist(q.x, q.y, carrier.x, carrier.y) < PHYSICS.playerRadius + 12) {
      // A standing tackle lands about once a second of contact.
      if (Math.random() < 0.9) {
        const dx = b.x - q.x;
        const dy = b.y - q.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        b.owner = null;
        b.vx = (dx / d) * 230 + carrier.vx * 0.4;
        b.vy = (dy / d) * 230 + carrier.vy * 0.4;
        b.vz = 60;
        b.hot = false;
        match.lastSteal = match.clock;
      }
      return;
    }
  }
}

// ---- AI -----------------------------------------------------------------

function aiTargetFor(match, p) {
  const b = match.ball;
  const dir = TEAMS[p.team].attackDir;
  const home = p.home;
  // Shift the whole shape toward the ball: attack when we have it, drop
  // when we don't. The shift is capped so the shape never collapses.
  const ballPull = clamp((b.x - (PITCH.left + PITCH.right) / 2) / 480, -1, 1);
  const shiftX = ballPull * 150 * (p.team === b.lastTouch ? 1 : 0.55);
  let tx = home.x + shiftX;
  let ty = home.y + (b.y - (PITCH.top + PITCH.bottom) / 2) * 0.28;

  if (p.role === 'GK') {
    const gx = ownGoalLineX(p.team);
    tx = gx + (dir === 1 ? 34 : -34);
    ty = clamp(b.y, (PITCH.top + PITCH.bottom) / 2 - 66, (PITCH.top + PITCH.bottom) / 2 + 66);
    // The keeper rushes a loose ball close to goal.
    if (!b.owner && dist(b.x, b.y, gx, ty) < 150) {
      tx = b.x;
      ty = b.y;
    }
    return { x: tx, y: ty };
  }

  const myTeamHasBall = b.owner ? b.owner.team === p.team : b.lastTouch === p.team;
  if (!myTeamHasBall) {
    // Nearest outfielder presses the ball; the rest hold a goal-side shape.
    const chaser = nearestOutfielder(match, p.team);
    if (chaser === p && dist(p.x, p.y, b.x, b.y) < AI.chaseRange) {
      return { x: b.x, y: b.y };
    }
    tx = home.x + shiftX * 0.4;
  } else if (b.owner === p) {
    // Carrying the ball: dribble upfield, slightly toward open space.
    tx = p.x + dir * 160;
    ty = p.y + (b.y < (PITCH.top + PITCH.bottom) / 2 ? -30 : 30) * 0.3;
  }
  return { x: clamp(tx, PITCH.left + 10, PITCH.right - 10), y: clamp(ty, PITCH.top + 10, PITCH.bottom - 10) };
}

// What the AI does with the ball: shoot close in, pass to a runner, else dribble.
function aiDecideWithBall(match, p, dt) {
  p.aiDecision -= dt;
  if (p.aiDecision > 0) return;
  p.aiDecision = 0.35 + Math.random() * 0.4;
  const b = match.ball;
  const gx = goalLineX(p.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const dGoal = dist(p.x, p.y, gx, cy);
  if (dGoal < AI.shootRange && Math.random() < 0.7) {
    shootBall(match, p, gx, cy + (Math.random() - 0.5) * 70, 0.85 + Math.random() * 0.3, AI.shootAimError);
    return;
  }
  // Pass to the teammate furthest upfield who is not crowded.
  if (Math.random() < AI.passChancePerSecond * 0.6) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of match.players) {
      if (mate.team !== p.team || mate === p || mate.role === 'GK') continue;
      const advance = (mate.x - p.x) * TEAMS[p.team].attackDir;
      const crowd = nearestOpponentDistance(match, mate);
      const score = advance * 0.7 + crowd * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best && bestScore > 0) passBall(match, p, best);
  }
}

function nearestOpponentDistance(match, p) {
  let best = Infinity;
  for (const q of match.players) {
    if (q.team === p.team) continue;
    best = Math.min(best, dist(p.x, p.y, q.x, q.y));
  }
  return best;
}

// ---- passing and shooting (shared by the human and the AI) --------------

export function passBall(match, from, target) {
  const b = match.ball;
  if (b.owner !== from) return false;
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const d = Math.max(30, Math.hypot(dx, dy));
  const speed = Math.min(PHYSICS.passSpeed * 1.35, PHYSICS.passSpeed + d * 0.55);
  b.owner = null;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = PHYSICS.passHopZ;
  b.hot = false;
  // A bent pass: curve away from the nearest opponent.
  b.spin = (Math.random() - 0.5) * PHYSICS.maxCurve * 0.5;
  b.lastTouch = from.team;
  match.stats.passes[from.team]++;
  return true;
}

export function shootBall(match, from, gx, gy, power = 1, aimError = 12) {
  const b = match.ball;
  if (b.owner !== from) return false;
  const dx = gx - from.x;
  const dy = gy - from.y + (Math.random() - 0.5) * aimError * 2;
  const d = Math.max(40, Math.hypot(dx, dy));
  const speed = PHYSICS.shootSpeed * (0.75 + power * 0.45);
  b.owner = null;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  // A shot climbs as it flies, then drops — the ball visibly rises.
  b.vz = PHYSICS.shootRiseZ * (0.7 + power * 0.5);
  b.spin = (Math.random() - 0.5) * PHYSICS.maxCurve;
  b.hot = true; // a shot in flight: defenders cannot trap it
  b.lastTouch = from.team;
  match.stats.shots[from.team]++;
  return true;
}

// ---- the per-frame update ------------------------------------------------

export function updateMatch(match, dt, human) {
  // human: { axis, sprint, passTo, shootAt, mouseTarget } or null when the
  // human is not in control (title / full-time screens).
  match.phaseTime += dt;
  if (match.phase !== 'play') return;

  match.clock += dt;
  match.crowdExcitement = Math.max(0.08, match.crowdExcitement - dt * 0.05);

  const controlled = match.players[match.controlled];

  for (const p of match.players) {
    p.aiTimer -= dt;
    if (p.aiTimer <= 0) {
      p.aiTimer = 0.12 + Math.random() * 0.1;
      p.aiTarget = aiTargetFor(match, p);
    }
    if (p === controlled && human) {
      // Human: keyboard movement, or a mouse click target.
      let tx;
      let ty;
      if (human.axis && (human.axis.x !== 0 || human.axis.y !== 0)) {
        tx = p.x + human.axis.x * 60;
        ty = p.y + human.axis.y * 60;
      } else if (human.mouseTarget) {
        tx = human.mouseTarget.x;
        ty = human.mouseTarget.y;
      } else {
        tx = p.x;
        ty = p.y;
      }
      movePlayer(match, p, tx, ty, dt, human.sprint);
      if (match.ball.owner === p) {
        if (human.passTo) passBall(match, p, human.passTo);
        else if (human.shootAt) shootBall(match, p, human.shootAt.x, human.shootAt.y, 1, 10);
      }
    } else {
      // Sprint only toward a loose ball: a defender pressing the carrier
      // runs at walking pace, so a dribbler can actually beat their man.
      const sprint = p.role !== 'GK' && !match.ball.owner && dist(p.x, p.y, match.ball.x, match.ball.y) < 260;
      movePlayer(match, p, p.aiTarget.x, p.aiTarget.y, dt, sprint);
      if (match.ball.owner === p && p.team === 1) aiDecideWithBall(match, p, dt);
    }
  }

  separatePlayers(match);
  tryTackle(match);
  updateBallFlight(match, dt);
  tryTrapBall(match);

  const scorer = checkGoal(match);
  if (scorer !== null) {
    match.score[scorer]++;
    match.lastScorer = scorer;
    const scorerTeam = TEAMS[scorer];
    match.goalMessage = `GOL! ${scorerTeam.name} ${match.score[0]} - ${match.score[1]}`;
    match.events.push(`${clockText(match)} — Gol ${scorerTeam.short} (${match.score[0]}-${match.score[1]})`);
    match.phase = 'goal';
    match.phaseTime = 0;
    match.crowdExcitement = 1;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.vz = 0;
    return;
  }
  checkOutOfBounds(match);

  // If the ball is loose and the human's man is far away, switch control.
  if (!match.ball.owner && controlled && controlled.team === 0) {
    const nearest = nearestOutfielder(match, 0);
    if (nearest && nearest !== controlled && dist(nearest.x, nearest.y, match.ball.x, match.ball.y) < 130) {
      match.controlled = match.players.indexOf(nearest);
    }
  }

  if (match.clock >= MATCH_SECONDS) {
    match.phase = 'fulltime';
    match.phaseTime = 0;
    match.events.push(`Peluit akhir — ${match.score[0]}-${match.score[1]}`);
  }
}

// After a goal celebration, put the conceding team on kick-off.
export function afterGoalReset(match) {
  const conceding = match.lastScorer === 0 ? 1 : 0;
  resetKickoff(match, conceding);
  match.phase = 'play';
  match.phaseTime = 0;
}
