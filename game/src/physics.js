// Ball 3D kinematics (height, bounce, spin), passing, lofted balls, rising shots, and tackles.

import { BALL_PHYSICS, GOAL, PITCH, PLAYER_TUNING } from './config.js';
import { resolveGoalpostCollisions, resolvePitchBounds } from './pitch.js';

export function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    rotation: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchId: null,
    prevTouchId: null,
    trail: [],
    shotGlow: 0,
    isShot: false,
    shotTargetCounted: false,
  };
}

export function resetBallToCenter(ball) {
  ball.x = PITCH.centerX;
  ball.y = PITCH.centerY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.ownerId = null;
  ball.trail.length = 0;
  ball.shotGlow = 0;
  ball.isShot = false;
  ball.shotTargetCounted = false;
}

export function findPassTarget(passer, players, aimX, aimY) {
  const hasAim = Math.hypot(aimX, aimY) > 0.2;
  const dirX = hasAim ? aimX : Math.cos(passer.facing);
  const dirY = hasAim ? aimY : Math.sin(passer.facing);
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;

  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < players.length; i += 1) {
    const mate = players[i];
    if (mate.team !== passer.team || mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) continue;
    const dot = (dx / dist) * nx + (dy / dist) * ny;
    if (dot < -0.15) continue;

    // Prefer teammates aligned with aim and at useful passing distance
    const distScore = 1 - Math.abs(dist - 220) / 700;
    const forwardBonus = passer.team === 'home' ? (dx > 0 ? 0.25 : 0) : (dx < 0 ? 0.25 : 0);
    const score = dot * 2.2 + distScore + forwardBonus - (mate.role === 'GK' ? 0.35 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function kickPass(ball, passer, target, isLob = false, audio = null) {
  ball.ownerId = null;
  passer.hasBall = false;
  passer.kickCooldown = 0.24;

  if (ball.lastTouchId !== passer.id) {
    ball.prevTouchId = ball.lastTouchId;
  }
  ball.lastTouchId = passer.id;
  ball.lastTouchTeam = passer.team;

  let tx = passer.x + Math.cos(passer.facing) * 200;
  let ty = passer.y + Math.sin(passer.facing) * 200;
  if (target) {
    const dist = Math.hypot(target.x - passer.x, target.y - passer.y);
    const baseSpeed = isLob ? PLAYER_TUNING.lobSpeed : PLAYER_TUNING.passMinSpeed + Math.min(200, dist * 0.45);
    const travelTime = Math.min(0.65, dist / baseSpeed);
    tx = target.x + target.vx * travelTime * (isLob ? 0.85 : 0.6);
    ty = target.y + target.vy * travelTime * (isLob ? 0.85 : 0.6);
    if (isLob) {
      const attackDir = passer.team === 'home' ? 1 : -1;
      tx += attackDir * 44;
    }
  }

  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = isLob
    ? Math.min(540, Math.max(360, dist * 1.12))
    : Math.min(PLAYER_TUNING.passMaxSpeed, Math.max(PLAYER_TUNING.passMinSpeed, dist * 1.45));

  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = isLob ? PLAYER_TUNING.lobZVel : 38;
  ball.spin = isLob ? 0 : 1.5;
  ball.shotGlow = isLob ? 0.35 : 0.2;
  ball.isShot = false;
  ball.shotTargetCounted = false;
  passer.facing = Math.atan2(dy, dx);
  if (audio) audio.playKick(isLob ? 0.7 : 0.48);
}

export function kickShot(ball, shooter, charge, aimX, aimY, rng, audio = null) {
  ball.ownerId = null;
  shooter.hasBall = false;
  shooter.kickCooldown = 0.28;

  if (ball.lastTouchId !== shooter.id) {
    ball.prevTouchId = ball.lastTouchId;
  }
  ball.lastTouchId = shooter.id;
  ball.lastTouchTeam = shooter.team;

  const targetGoalX = shooter.team === 'home' ? PITCH.right + 10 : PITCH.left - 10;
  const hasAimY = Math.abs(aimY) > 0.15;
  const desiredY = hasAimY
    ? PITCH.centerY + aimY * (GOAL.halfH - 12)
    : PITCH.centerY + (shooter.y < PITCH.centerY ? 26 : -26);
  const spread = (1 - shooter.skill * 0.45) * 20;
  const ty = desiredY + (rng ? rng.range(-spread, spread) : 0);

  const dx = targetGoalX - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const c = Math.max(0, Math.min(1, charge));
  const speed = PLAYER_TUNING.shotMinSpeed + (PLAYER_TUNING.shotMaxSpeed - PLAYER_TUNING.shotMinSpeed) * c;

  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = PLAYER_TUNING.shotMinZVel + (PLAYER_TUNING.shotMaxZVel - PLAYER_TUNING.shotMinZVel) * c;
  ball.spin = (dy / dist) * 140;
  ball.shotGlow = 0.55 + c * 0.45;
  ball.isShot = true;
  ball.shotTargetCounted = false;
  shooter.facing = Math.atan2(dy, dx);
  if (audio) audio.playKick(0.65 + c * 0.35);
}

export function clearBall(ball, keeper, rng, audio = null) {
  ball.ownerId = null;
  keeper.hasBall = false;
  keeper.kickCooldown = 0.32;
  ball.lastTouchId = keeper.id;
  ball.lastTouchTeam = keeper.team;

  const dir = keeper.team === 'home' ? 1 : -1;
  const angle = rng ? rng.range(-0.38, 0.38) : 0;
  const speed = 560;
  ball.vx = Math.cos(angle) * dir * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = 265;
  ball.shotGlow = 0.4;
  ball.isShot = false;
  ball.shotTargetCounted = false;
  keeper.facing = Math.atan2(ball.vy, ball.vx);
  if (audio) audio.playKick(0.75);
}

export function stepBallPhysics(ball, players, dt, stats, audio, onPostOrSave) {
  const owner = ball.ownerId ? players.find((p) => p.id === ball.ownerId) : null;

  if (owner) {
    const dist = BALL_PHYSICS.dribbleDist;
    const targetX = owner.x + Math.cos(owner.facing) * dist;
    const targetY = owner.y + Math.sin(owner.facing) * dist;
    ball.x += (targetX - ball.x) * Math.min(1, dt * 22);
    ball.y += (targetY - ball.y) * Math.min(1, dt * 22);
    ball.z = Math.max(0, ball.z * 0.7);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.vz = 0;
    ball.rotation += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
    ball.shotGlow = Math.max(0, ball.shotGlow - dt * 2.5);
    ball.trail.length = 0;
    return { outType: null, netSide: null, savedBy: null };
  }

  // Free ball flight
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL_PHYSICS.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 45) {
        ball.vz = -ball.vz * BALL_PHYSICS.bounceRestitution;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Subtle lateral curl from spin while in air
  if (ball.z > 2 && Math.abs(ball.spin) > 1) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 60) {
      ball.vy += ball.spin * dt * 0.35;
    }
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const drag = ball.z > 1 ? BALL_PHYSICS.airDrag : BALL_PHYSICS.groundDrag;
  const dragPow = Math.pow(drag, dt * 60);
  ball.vx *= dragPow;
  ball.vy *= dragPow;
  ball.spin *= dragPow;

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_PHYSICS.maxSpeed) {
    const s = BALL_PHYSICS.maxSpeed / speed;
    ball.vx *= s;
    ball.vy *= s;
  }
  ball.rotation += speed * dt * 0.085;
  ball.shotGlow = Math.max(0, ball.shotGlow - dt * 0.9);

  if (speed > 280) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, alpha: Math.min(1, speed / 750) });
    if (ball.trail.length > 10) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  const hitPost = resolveGoalpostCollisions(ball, () => {
    if (audio) audio.playPostHit();
    if (onPostOrSave) onPostOrSave('post');
  });

  const bounds = resolvePitchBounds(ball);
  if (hitPost) {
    ball.shotGlow = 0.7;
  }

  // Player / GK interception & pickup
  let savedBy = null;
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    if (p.kickCooldown > 0 || p.stunTimer > 0) continue;
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const dist = Math.hypot(dx, dy);
    const reach = p.role === 'GK' ? BALL_PHYSICS.pickupDist + 6 : BALL_PHYSICS.pickupDist;
    const maxZ = p.role === 'GK' ? BALL_PHYSICS.pickupMaxZ + 14 : BALL_PHYSICS.pickupMaxZ;
    if (dist <= reach && ball.z <= maxZ) {
      if (p.role === 'GK' && ball.isShot && speed > 360 && ball.lastTouchTeam && ball.lastTouchTeam !== p.team) {
        stats[p.team].saves += 1;
        if (!ball.shotTargetCounted) {
          ball.shotTargetCounted = true;
          stats[ball.lastTouchTeam].shotsOnTarget += 1;
        }
        // Diving parry on hard shots
        if (speed > 560) {
          const outDir = p.team === 'home' ? 1 : -1;
          ball.vx = outDir * 240;
          ball.vy = (dy >= 0 ? 1 : -1) * 210;
          ball.vz = 110;
          ball.isShot = false;
          ball.lastTouchId = p.id;
          ball.lastTouchTeam = p.team;
          p.kickCooldown = 0.25;
          if (audio) audio.playKick(0.6);
          if (onPostOrSave) onPostOrSave('save');
          savedBy = p;
          break;
        }
        if (onPostOrSave) onPostOrSave('save');
        savedBy = p;
      }

      // Clean trap/pickup
      if (ball.lastTouchTeam === p.team && ball.lastTouchId !== p.id) {
        stats[p.team].passesCompleted += 1;
      }
      ball.ownerId = p.id;
      p.hasBall = true;
      ball.isShot = false;
      ball.shotTargetCounted = false;
      ball.prevTouchId = ball.lastTouchId;
      ball.lastTouchId = p.id;
      ball.lastTouchTeam = p.team;
      ball.z = 0;
      ball.vz = 0;
      break;
    }
  }

  return {
    outType: bounds.outType,
    netSide: bounds.netSide,
    savedBy,
  };
}
