// config.js — every tunable number of the match in one place.
// Nothing here is copied from any other game: pitch, teams, timing and
// physics were chosen for this 5-a-side arcade match.

export const PITCH = {
  width: 960,
  height: 600,
  // Playable field inside the crowd stands.
  left: 70,
  top: 64,
  right: 890,
  bottom: 536,
  goalWidth: 132, // mouth opening on the goal line, in pixels
  goalDepth: 26, // how far the net sticks out past the line
  crossbarZ: 46, // ball height (z) under which a goal counts
};

export const TEAMS = [
  {
    name: 'Merpati FC',
    short: 'MER',
    city: 'Jakarta',
    kit: '#3fa7ff', // sky blue shirts
    kitDark: '#1c6fb8',
    shorts: '#ffffff',
    skin: '#e8b98a',
    attackDir: 1, // attacks the right-hand goal
  },
  {
    name: 'Elang FC',
    short: 'ELA',
    city: 'Bandung',
    kit: '#ffb347', // amber shirts
    kitDark: '#c47f17',
    shorts: '#1d3557',
    skin: '#d9a06b',
    attackDir: -1, // attacks the left-hand goal
  },
];

// A full match lasts MATCH_SECONDS of real time and shows as 90 minutes.
export const MATCH_SECONDS = 180;
export const MATCH_MINUTES = 90;
export const GOAL_CELEBRATION_SECONDS = 3.6;
export const KICKOFF_FREEZE_SECONDS = 0.9;

export const PHYSICS = {
  playerRadius: 13,
  ballRadius: 7,
  walkSpeed: 205,
  sprintSpeed: 305,
  ballControlSpeed: 185,
  accel: 2100,
  friction: 0.965, // ball ground friction per frame at 60 fps (a pass rolls ~250 px)
  ballStopSpeed: 12,
  gravityZ: 900, // ball height falls back with this acceleration
  passSpeed: 430,
  passHopZ: 90, // small lift so a pass visibly travels
  shootSpeed: 640,
  shootRiseZ: 200, // a shot climbs as it flies, yet stays under the bar from ~300 px out
  maxCurve: 260, // sideways bend from spin, px/s^2
  catchRadius: 22, // how close a player must be to trap a free ball
  stealCooldown: 0.45,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 26, // per second while sprinting
  regen: 13, // per second while not sprinting
  tiredBelow: 25, // under this, top speed drops
  tiredFactor: 0.72,
};

export const AI = {
  chaseRange: 320, // an outfield opponent chases the ball inside this
  shootRange: 250, // AI shoots when this close to the goal it attacks
  passChancePerSecond: 0.55,
  shootAimError: 26, // pixels of aim wobble on an AI shot
  keeperReaction: 0.9,
};
