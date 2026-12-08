// Team formation definitions, original player rosters, and kickoff positioning.

import { PITCH } from './config.js';

const HOME_ROSTER = [
  { number: 1, name: 'Varela', role: 'GK', baseX: 0.04, baseY: 0.5, pace: 0.92, skill: 0.95 },
  { number: 4, name: 'Kovacs', role: 'DEF', baseX: 0.22, baseY: 0.3, pace: 0.98, skill: 0.94 },
  { number: 5, name: 'Okafor', role: 'DEF', baseX: 0.22, baseY: 0.7, pace: 0.97, skill: 0.95 },
  { number: 8, name: 'Moreau', role: 'MID', baseX: 0.4, baseY: 0.5, pace: 1.03, skill: 1.04 },
  { number: 9, name: 'Tanaka', role: 'FWD', baseX: 0.48, baseY: 0.38, pace: 1.06, skill: 1.06 },
];

const AWAY_ROSTER = [
  { number: 1, name: 'Lindqvist', role: 'GK', baseX: 0.96, baseY: 0.5, pace: 0.92, skill: 0.94 },
  { number: 2, name: 'Sato', role: 'DEF', baseX: 0.78, baseY: 0.28, pace: 0.98, skill: 0.95 },
  { number: 6, name: 'Bianchi', role: 'DEF', baseX: 0.78, baseY: 0.72, pace: 0.97, skill: 0.96 },
  { number: 10, name: 'Mensah', role: 'MID', baseX: 0.6, baseY: 0.5, pace: 1.03, skill: 1.03 },
  { number: 11, name: 'Alvarez', role: 'FWD', baseX: 0.52, baseY: 0.62, pace: 1.05, skill: 1.04 },
];

function buildPlayer(team, spec, index) {
  const x = PITCH.left + spec.baseX * PITCH.width;
  const y = PITCH.top + spec.baseY * PITCH.height;
  return {
    id: `${team}-${spec.number}`,
    team,
    index,
    number: spec.number,
    name: spec.name,
    role: spec.role,
    homeX: x,
    homeY: y,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: team === 'home' ? 0 : Math.PI,
    stamina: 100,
    pace: spec.pace,
    skill: spec.skill,
    tackleTimer: 0,
    tackleCooldown: 0,
    stunTimer: 0,
    kickCooldown: 0,
    stridePhase: index * 1.1,
    hasBall: false,
    goals: 0,
    assists: 0,
  };
}

export function createTeams() {
  const players = [];
  for (let i = 0; i < HOME_ROSTER.length; i += 1) {
    players.push(buildPlayer('home', HOME_ROSTER[i], i));
  }
  for (let i = 0; i < AWAY_ROSTER.length; i += 1) {
    players.push(buildPlayer('away', AWAY_ROSTER[i], i));
  }
  return players;
}

export function resetKickoffPositions(players, kickoffTeam = 'home') {
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.stunTimer = 0;
    p.kickCooldown = 0;
    p.hasBall = false;
    // Place kickoff striker near center spot
    if (p.role === 'FWD' && p.team === kickoffTeam) {
      p.x = PITCH.centerX + (p.team === 'home' ? -18 : 18);
      p.y = PITCH.centerY;
    } else if (p.role === 'FWD') {
      p.x = PITCH.centerX + (p.team === 'home' ? -92 : 92);
      p.y = PITCH.centerY + (p.team === 'home' ? -24 : 24);
    }
  }
}
