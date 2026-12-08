// Tactical AI for teammates, opponents, goalkeepers, pressing, and active player switching.

import { GOAL, PITCH, PLAYER_TUNING } from './config.js';
import { clampPlayerToArena } from './pitch.js';
import { clearBall, findPassTarget, kickPass, kickShot } from './physics.js';

export function selectNearestToBall(players, team, excludeGk = true) {
  let best = null;
  let bestDist = Infinity;
  return (ball) => {
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.team !== team) continue;
      if (excludeGk && p.role === 'GK') continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  };
}

export function findNearestFieldPlayer(players, team, x, y, excludeId = null) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    if (p.team !== team || p.role === 'GK' || p.id === excludeId) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function movePlayerToward(p, targetX, targetY, sprint, dt) {
  const dx = targetX - p.x;
  const dy = targetY - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    p.vx *= 0.72;
    p.vy *= 0.72;
    return;
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const canSprint = sprint && p.stamina > PLAYER_TUNING.lowStaminaThreshold;
  let speed = PLAYER_TUNING.baseSpeed * p.pace;
  if (canSprint) {
    speed *= PLAYER_TUNING.sprintMult;
    p.stamina = Math.max(0, p.stamina - PLAYER_TUNING.staminaDrainPerSec * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + PLAYER_TUNING.staminaRegenPerSec * dt);
  }
  if (p.stamina < PLAYER_TUNING.lowStaminaThreshold) {
    speed *= PLAYER_TUNING.lowStaminaSpeedMult;
  }
  if (p.hasBall) {
    speed *= PLAYER_TUNING.dribbleMult;
  }

  p.vx = nx * speed;
  p.vy = ny * speed;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.facing = Math.atan2(ny, nx);
  p.stridePhase += speed * dt * 0.055;
  clampPlayerToArena(p);
}

function stepGoalkeeper(gk, ball, players, dt, rng, audio) {
  const isHome = gk.team === 'home';
  const lineX = isHome ? PITCH.left + 22 : PITCH.right - 22;
  const dirToField = isHome ? 1 : -1;

  if (gk.hasBall) {
    // Distribute to open teammate or clear upfield
    gk.holdTimer = (gk.holdTimer || 0) + dt;
    if (gk.holdTimer > 0.42) {
      gk.holdTimer = 0;
      const mate = findPassTarget(gk, players, dirToField, 0);
      if (mate && Math.hypot(mate.x - gk.x, mate.y - gk.y) < 380) {
        kickPass(ball, gk, mate, false, audio);
      } else {
        clearBall(ball, gk, rng, audio);
      }
    }
    return;
  }
  gk.holdTimer = 0;

  // Track ball laterally within goal mouth, step out slightly when ball is close in box
  const ballDistToGoal = Math.abs(ball.x - lineX);
  const advance = ballDistToGoal < 175 && !ball.ownerId ? Math.min(48, (175 - ballDistToGoal) * 0.35) : 0;
  const targetX = lineX + dirToField * advance;
  const clampedBallY = Math.max(GOAL.top + 10, Math.min(GOAL.bottom - 10, ball.y + ball.vy * 0.14));
  const urgent = Math.abs(ball.vx) > 250 && Math.sign(ball.vx) === -dirToField;
  movePlayerToward(gk, targetX, clampedBallY, urgent, dt);
}

function evaluateShotChance(carrier, players) {
  const goalX = carrier.team === 'home' ? PITCH.right : PITCH.left;
  const distToGoal = Math.hypot(goalX - carrier.x, PITCH.centerY - carrier.y);
  if (distToGoal > 340) return 0;

  let blocked = false;
  for (let i = 0; i < players.length; i += 1) {
    const opp = players[i];
    if (opp.team === carrier.team || opp.role === 'GK') continue;
    const d = Math.hypot(opp.x - carrier.x, opp.y - carrier.y);
    const inFront = carrier.team === 'home' ? opp.x > carrier.x : opp.x < carrier.x;
    if (d < 54 && inFront && Math.abs(opp.y - carrier.y) < 36) {
      blocked = true;
      break;
    }
  }
  if (distToGoal < 210 && !blocked) return 0.9;
  if (distToGoal < 290 && !blocked) return 0.55;
  return 0.15;
}

function stepAiBallCarrier(p, ball, players, dt, rng, audio, stats) {
  const attackDir = p.team === 'home' ? 1 : -1;
  const goalX = p.team === 'home' ? PITCH.right : PITCH.left;

  p.aiThinkTimer = (p.aiThinkTimer || 0) - dt;
  const nearestOpp = findNearestFieldPlayer(players, p.team === 'home' ? 'away' : 'home', p.x, p.y);
  const pressureDist = nearestOpp ? Math.hypot(nearestOpp.x - p.x, nearestOpp.y - p.y) : 999;

  if (p.aiThinkTimer <= 0) {
    p.aiThinkTimer = rng.range(0.18, 0.34);
    const shotScore = evaluateShotChance(p, players);
    if (shotScore > 0.72 || (shotScore > 0.4 && rng.next() < 0.5)) {
      const charge = rng.range(0.5, 0.92);
      const aimY = p.y < PITCH.centerY ? 0.55 : -0.55;
      kickShot(ball, p, charge, attackDir, aimY, rng, audio);
      stats[p.team].shots += 1;
      return;
    }

    // Pass if pressured or a teammate is meaningfully further upfield and open
    const mate = findPassTarget(p, players, attackDir, 0);
    if (mate) {
      const mateAhead = (mate.x - p.x) * attackDir > 75;
      if (pressureDist < 58 || (mateAhead && rng.next() < 0.55)) {
        const useLob = mateAhead && pressureDist < 62 && rng.next() < 0.4;
        kickPass(ball, p, mate, useLob, audio);
        return;
      }
    }
  }

  // Dribble toward goal while weaving away from nearest defender
  let targetX = goalX - attackDir * 70;
  let targetY = PITCH.centerY + (p.y > PITCH.centerY ? -38 : 38);
  if (nearestOpp && pressureDist < 95) {
    const awayY = p.y - nearestOpp.y;
    targetY = Math.max(PITCH.top + 48, Math.min(PITCH.bottom - 48, p.y + (awayY >= 0 ? 75 : -75)));
  }
  const sprint = pressureDist > 70 && p.stamina > 40;
  movePlayerToward(p, targetX, targetY, sprint, dt);
}

function computeSupportSpot(p, ball, players) {
  const attackDir = p.team === 'home' ? 1 : -1;
  const teamHasBall = ball.ownerId && players.find((pl) => pl.id === ball.ownerId)?.team === p.team;

  if (teamHasBall) {
    // Shape attacking triangle: push forward along role lanes
    const shiftX = attackDir * (p.role === 'FWD' ? 190 : p.role === 'MID' ? 125 : 65);
    const laneOffset = p.role === 'FWD' && Math.abs(ball.y - p.homeY) < 70 ? (ball.y > PITCH.centerY ? -105 : 105) : 0;
    return {
      x: Math.max(PITCH.left + 60, Math.min(PITCH.right - 60, p.homeX + shiftX)),
      y: Math.max(PITCH.top + 42, Math.min(PITCH.bottom - 42, p.homeY + laneOffset)),
      sprint: p.role === 'FWD' && p.stamina > 45,
    };
  }

  // Defending shape: shift toward ball side while keeping defensive depth
  const ballShiftX = (ball.x - PITCH.centerX) * 0.38;
  const ballShiftY = (ball.y - PITCH.centerY) * 0.42;
  return {
    x: Math.max(PITCH.left + 55, Math.min(PITCH.right - 55, p.homeX + ballShiftX - attackDir * 45)),
    y: Math.max(PITCH.top + 38, Math.min(PITCH.bottom - 38, p.homeY + ballShiftY)),
    sprint: false,
  };
}

export function stepTacticsAndMovement(match, input, dt, rng, audio) {
  const { players, ball, activeHomeId, stats } = match;
  const owner = ball.ownerId ? players.find((p) => p.id === ball.ownerId) : null;

  // Determine pressing defenders for away team (and second-man press for home if E held)
  const awayChaser = findNearestFieldPlayer(players, 'away', ball.x, ball.y);
  const homeSecondPresser =
    input.press && (!owner || owner.team !== 'home')
      ? findNearestFieldPlayer(players, 'home', ball.x, ball.y, activeHomeId)
      : null;

  // Also send nearest home AI teammate if ball is completely loose and far from active player
  const activePlayer = players.find((p) => p.id === activeHomeId);
  if (homeSecondPresser && activePlayer) {
    activePlayer.stamina = Math.max(0, activePlayer.stamina - PLAYER_TUNING.pressDrainPerSec * 0.4 * dt);
  }

  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    if (p.stunTimer > 0) {
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.vx *= 0.85;
      p.vy *= 0.85;
      continue;
    }

    if (p.tackleTimer > 0) {
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      clampPlayerToArena(p);
      // Tackle interception check
      const dBall = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (dBall < 23 && ball.z < 22 && p.kickCooldown <= 0 && (!owner || owner.team !== p.team)) {
        if (owner) {
          owner.hasBall = false;
          owner.stunTimer = 0.45;
          owner.kickCooldown = 0.45;
        }
        ball.ownerId = p.id;
        p.hasBall = true;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        p.tackleTimer = 0;
        stats[p.team].tackles += 1;
        if (audio) audio.playKick(0.5);
      }
      continue;
    }
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);

    // Human controlled player handled in match/input controller
    if (p.id === activeHomeId && !match.autopilotHome) {
      continue;
    }

    if (p.role === 'GK') {
      stepGoalkeeper(p, ball, players, dt, rng, audio);
      continue;
    }

    if (p.hasBall) {
      stepAiBallCarrier(p, ball, players, dt, rng, audio, stats);
      continue;
    }

    const isAwayPresser = awayChaser && awayChaser.id === p.id && (!owner || owner.team !== 'away');
    const isHomePresser = homeSecondPresser && homeSecondPresser.id === p.id;

    if (isAwayPresser || isHomePresser) {
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      movePlayerToward(p, ball.x, ball.y, d > 48 && p.stamina > 25, dt);
      // AI timed tackle attempt if rival carries ball close
      if (
        isAwayPresser &&
        owner &&
        owner.team === 'home' &&
        d < 34 &&
        p.tackleCooldown <= 0 &&
        rng.next() < 0.045
      ) {
        const ang = Math.atan2(ball.y - p.y, ball.x - p.x);
        p.vx = Math.cos(ang) * PLAYER_TUNING.tackleSpeed;
        p.vy = Math.sin(ang) * PLAYER_TUNING.tackleSpeed;
        p.facing = ang;
        p.tackleTimer = PLAYER_TUNING.tackleDuration;
        p.tackleCooldown = PLAYER_TUNING.tackleCooldown * 1.4;
      }
      continue;
    }

    const spot = computeSupportSpot(p, ball, players);
    movePlayerToward(p, spot.x, spot.y, spot.sprint, dt);
  }
}

export function resolvePlayerCollisions(players) {
  const minSep = PLAYER_TUNING.radius * 2;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minSep) {
        const overlap = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        clampPlayerToArena(a);
        clampPlayerToArena(b);
      }
    }
  }
}
