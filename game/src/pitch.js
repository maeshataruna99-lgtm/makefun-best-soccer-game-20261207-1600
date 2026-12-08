// Pitch geometry queries, boundary checks, goalpost collisions, and set-piece spots.

import { BALL_PHYSICS, GOAL, PITCH } from './config.js';

export function isInsideGoalY(y) {
  return y > GOAL.top + BALL_PHYSICS.radius * 0.4 && y < GOAL.bottom - BALL_PHYSICS.radius * 0.4;
}

export function isUnderCrossbar(z) {
  return z <= GOAL.crossbarZ + BALL_PHYSICS.radius * 0.35;
}

export function clampPlayerToArena(player) {
  const pad = 16;
  player.x = Math.max(PITCH.left - pad, Math.min(PITCH.right + pad, player.x));
  player.y = Math.max(PITCH.top - pad, Math.min(PITCH.bottom + pad, player.y));
}

export function checkGoalScored(ball) {
  if (!isInsideGoalY(ball.y) || !isUnderCrossbar(ball.z)) return null;
  if (ball.x + BALL_PHYSICS.radius * 0.3 < PITCH.left) {
    return 'away';
  }
  if (ball.x - BALL_PHYSICS.radius * 0.3 > PITCH.right) {
    return 'home';
  }
  return null;
}

export function resolveGoalpostCollisions(ball, onPostHit) {
  const posts = [
    { x: PITCH.left, y: GOAL.top },
    { x: PITCH.left, y: GOAL.bottom },
    { x: PITCH.right, y: GOAL.top },
    { x: PITCH.right, y: GOAL.bottom },
  ];
  const minDist = BALL_PHYSICS.radius + GOAL.postRadius;
  if (ball.z > GOAL.crossbarZ + BALL_PHYSICS.radius) return false;

  let hit = false;
  for (let i = 0; i < posts.length; i += 1) {
    const post = posts[i];
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= (1 + BALL_PHYSICS.postRestitution) * vn * nx;
        ball.vy -= (1 + BALL_PHYSICS.postRestitution) * vn * ny;
        hit = true;
      }
    }
  }

  // Crossbar collision when crossing goal plane near crossbar height
  const nearLeft = Math.abs(ball.x - PITCH.left) < BALL_PHYSICS.radius + GOAL.postRadius;
  const nearRight = Math.abs(ball.x - PITCH.right) < BALL_PHYSICS.radius + GOAL.postRadius;
  if ((nearLeft || nearRight) && ball.y >= GOAL.top && ball.y <= GOAL.bottom) {
    const dz = ball.z - GOAL.crossbarZ;
    if (Math.abs(dz) < BALL_PHYSICS.radius + GOAL.postRadius) {
      const goalX = nearLeft ? PITCH.left : PITCH.right;
      const dx = ball.x - goalX;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        ball.x = goalX + nx * minDist;
        ball.z = GOAL.crossbarZ + nz * minDist;
        const vn = ball.vx * nx + ball.vz * nz;
        if (vn < 0) {
          ball.vx -= (1 + BALL_PHYSICS.postRestitution) * vn * nx;
          ball.vz -= (1 + BALL_PHYSICS.postRestitution) * vn * nz;
          hit = true;
        }
      }
    }
  }

  if (hit && onPostHit) onPostHit();
  return hit;
}

export function resolvePitchBounds(ball) {
  const r = BALL_PHYSICS.radius;
  const inGoalMouth = isInsideGoalY(ball.y) && isUnderCrossbar(ball.z);

  if (inGoalMouth) {
    // Keep inside net pocket once across goal line
    if (ball.x < PITCH.left) {
      if (ball.x - r < PITCH.left - GOAL.depth) {
        ball.x = PITCH.left - GOAL.depth + r;
        ball.vx = Math.abs(ball.vx) * 0.25;
      }
      if (ball.y - r < GOAL.top) {
        ball.y = GOAL.top + r;
        ball.vy = Math.abs(ball.vy) * 0.3;
      }
      if (ball.y + r > GOAL.bottom) {
        ball.y = GOAL.bottom - r;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
      ball.vx *= BALL_PHYSICS.netDrag;
      ball.vy *= BALL_PHYSICS.netDrag;
      return { outOfBounds: false, netSide: 'left' };
    }
    if (ball.x > PITCH.right) {
      if (ball.x + r > PITCH.right + GOAL.depth) {
        ball.x = PITCH.right + GOAL.depth - r;
        ball.vx = -Math.abs(ball.vx) * 0.25;
      }
      if (ball.y - r < GOAL.top) {
        ball.y = GOAL.top + r;
        ball.vy = Math.abs(ball.vy) * 0.3;
      }
      if (ball.y + r > GOAL.bottom) {
        ball.y = GOAL.bottom - r;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
      ball.vx *= BALL_PHYSICS.netDrag;
      ball.vy *= BALL_PHYSICS.netDrag;
      return { outOfBounds: false, netSide: 'right' };
    }
  }

  let outType = null;
  if (ball.y - r < PITCH.top) {
    ball.y = PITCH.top + r;
    ball.vy = Math.abs(ball.vy) * 0.6;
    outType = 'touchline';
  } else if (ball.y + r > PITCH.bottom) {
    ball.y = PITCH.bottom - r;
    ball.vy = -Math.abs(ball.vy) * 0.6;
    outType = 'touchline';
  }

  if (!inGoalMouth) {
    if (ball.x - r < PITCH.left) {
      ball.x = PITCH.left + r;
      ball.vx = Math.abs(ball.vx) * 0.58;
      outType = 'endline_left';
    } else if (ball.x + r > PITCH.right) {
      ball.x = PITCH.right - r;
      ball.vx = -Math.abs(ball.vx) * 0.58;
      outType = 'endline_right';
    }
  }

  return { outOfBounds: outType !== null, outType, netSide: null };
}
