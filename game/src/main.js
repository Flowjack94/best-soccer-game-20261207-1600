// main.js — the game loop and the match states: title, playing, goal
// celebration, pause and full time. Wires keyboard + mouse input into the
// world, plays the sounds, and honours ?shot= presets so screenshots can
// be taken of a chosen moment (title / play / goal / end).

import { GOAL_CELEBRATION_SECONDS, KICKOFF_FREEZE_SECONDS } from './config.js';
import { createInput } from './input.js';
import {
  unlockAudio,
  toggleMute,
  playWhistle,
  playKick,
  playBounce,
  playCrowdCheer,
  playGoalHorn,
  playClick,
} from './audio.js';
import {
  createMatch,
  resetKickoff,
  updateMatch,
  afterGoalReset,
  clockText,
} from './world.js';
import { choosePassTarget, choosePassTargetNear, shootAimPoint } from './shots.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const match = createMatch();
resetKickoff(match, 0);

// Deterministic moments for screenshots: ?shot=title|play|goal|end.
// play: mid-match with the ball loose and players spread out.
// goal: a just-scored goal for Merpati, crowd at full roar.
// end: full time, Merpati 2 - 1 up.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'play') {
  match.phase = 'play';
  match.clock = 96; // ~48th minute
  match.score = [1, 0];
  match.ball.owner = null;
  match.ball.x = 620;
  match.ball.y = 300;
  match.ball.vx = 260;
  match.ball.vy = -60;
  match.ball.vz = 60;
  match.crowdExcitement = 0.25;
} else if (shot === 'goal') {
  match.phase = 'goal';
  match.phaseTime = 1.2;
  match.clock = 96; // ~48th minute, so the board shows a mid-match time
  match.score = [1, 0];
  match.lastScorer = 0;
  match.goalMessage = 'GOL! Merpati FC 1 - 0';
  match.crowdExcitement = 1;
  match.ball.x = 880;
  match.ball.y = 300;
  match.ball.z = 12;
} else if (shot === 'end') {
  match.phase = 'fulltime';
  match.clock = 180;
  match.score = [2, 1];
  match.stats.shots = [9, 6];
  match.stats.passes = [41, 35];
  match.events.push('Peluit akhir — 2-1');
}

let lastTime = performance.now();
let kickoffFreeze = 0;

function startMatch() {
  resetKickoff(match, 0);
  match.score = [0, 0];
  match.clock = 0;
  match.events = [];
  match.stats = { shots: [0, 0], passes: [0, 0], completedPasses: [0, 0] };
  match.phase = 'play';
  match.phaseTime = 0;
  match.crowdExcitement = 0.3;
  kickoffFreeze = KICKOFF_FREEZE_SECONDS;
  playWhistle(1);
  playClick();
}

function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const time = now / 1000;

  // Global keys, whatever the phase.
  if (input.consume('KeyM')) toggleMute();
  if (input.consume('Enter')) {
    unlockAudio();
    if (match.phase === 'title' || match.phase === 'fulltime') startMatch();
  }
  if (input.consume('KeyR') && match.phase === 'play') startMatch();
  if (input.consume('KeyP') && match.phase === 'play') {
    match.paused = !match.paused;
    playClick();
  }
  // Any key or click on the title screen unlocks audio (browser rule).
  if (match.phase === 'title' && (input.pressed.size > 0 || input.mouse.clicked)) unlockAudio();

  if (match.phase === 'play' && !match.paused) {
    if (kickoffFreeze > 0) kickoffFreeze -= dt;

    const controlled = match.players[match.controlled];
    const human = { axis: input.moveAxis(), sprint: input.sprinting(), passTo: null, shootAt: null, mouseTarget: null };
    const moving = human.axis.x !== 0 || human.axis.y !== 0;

    // Pass: Space / X sends it to the best teammate ahead; a mouse click
    // passes toward the teammate nearest the clicked point.
    const click = input.consumeMouseClick();
    if (kickoffFreeze <= 0 && match.ball.owner === controlled) {
      if (input.consumePass()) {
        human.passTo = choosePassTarget(match, controlled);
      } else if (click) {
        human.passTo = choosePassTargetNear(match, controlled, click);
      }
      // Shoot: C aims at the far post. Shift is the sprint key while the
      // carrier runs; standing still, a Shift tap is the power shot.
      const shiftEdge = input.consume('ShiftLeft') || input.consume('ShiftRight');
      if (input.consumeShoot() || (shiftEdge && !moving)) {
        human.shootAt = shootAimPoint(match, controlled);
      }
    } else if (click) {
      // No ball: a click is a move order for the controlled player.
      human.mouseTarget = click;
    }
    input.consumePass();
    input.consumeShoot();

    const didPass = Boolean(human.passTo);
    const didShoot = Boolean(human.shootAt);
    const prevBallZ = match.ball.z;
    const phaseBefore = match.phase;
    updateMatch(match, kickoffFreeze > 0 ? 0 : dt, human);
    // Sounds for what just happened on the pitch.
    if (match.phase === 'goal' && phaseBefore === 'play') {
      playWhistle(2);
      playGoalHorn();
      playCrowdCheer(1);
    }
    if (match.phase === 'fulltime' && phaseBefore === 'play') playWhistle(3);
    if (didPass) playKick(0.5);
    if (didShoot) playKick(1);
    if (prevBallZ > 4 && match.ball.z === 0 && !match.ball.owner) playBounce();
  } else if (match.phase === 'goal') {
    // Celebration runs on its own clock, then the conceding team kicks off.
    match.phaseTime += dt;
    match.crowdExcitement = Math.max(0.6, match.crowdExcitement - dt * 0.1);
    if (match.phaseTime >= GOAL_CELEBRATION_SECONDS) {
      afterGoalReset(match);
      kickoffFreeze = KICKOFF_FREEZE_SECONDS;
      playWhistle(1);
    }
  }

  input.clearEdges();
  render(ctx, match, time);
  requestAnimationFrame(frame);
}

// Exposed for the play-test: score, phase and clock without touching the DOM.
window.__game = {
  match,
  clockText: () => clockText(match),
  state: () => ({
    phase: match.phase,
    score: [...match.score],
    clock: match.clock,
    ball: { x: match.ball.x, y: match.ball.y, z: match.ball.z, owner: match.ball.owner ? match.ball.owner.team : null },
    controlled: match.controlled,
  }),
};
// Debug hook for play-tests: which keys the input layer currently sees held.
window.__input = {
  held: () => [...input.held],
  axis: () => input.moveAxis(),
};

requestAnimationFrame(frame);
