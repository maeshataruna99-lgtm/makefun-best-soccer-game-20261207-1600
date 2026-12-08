// Reactive stadium crowd stands, confetti bursts, camera flashes, and net ripple state.

import { CLUBS, PITCH, VIEW } from './config.js';
import { createRng } from './random.js';

export function createCrowd(seed = 1) {
  const rng = createRng(seed + 77);
  const fans = [];

  // Top tiered stands (two rows behind north touchline)
  for (let row = 0; row < 2; row += 1) {
    const y = 76 + row * 12;
    for (let x = 110; x <= 1170; x += 14) {
      const homeSide = x < PITCH.centerX;
      const teamColor = homeSide ? CLUBS.home : CLUBS.away;
      const palette = [teamColor.primary, teamColor.secondary, '#e2e8f0', '#94a3b8'];
      fans.push({
        x: x + rng.range(-3, 3),
        y,
        color: palette[rng.int(0, palette.length - 1)],
        phase: rng.range(0, Math.PI * 2),
        homeLoyalty: homeSide ? 1 : -1,
      });
    }
  }

  // Bottom tiered stands (centered between bottom-left radar and bottom-right player card)
  for (let row = 0; row < 2; row += 1) {
    const y = 665 + row * 11;
    for (let x = 186; x <= 1044; x += 14) {
      const homeSide = x < PITCH.centerX;
      const teamColor = homeSide ? CLUBS.home : CLUBS.away;
      const palette = [teamColor.primary, teamColor.secondary, '#e2e8f0', '#94a3b8'];
      fans.push({
        x: x + rng.range(-3, 3),
        y,
        color: palette[rng.int(0, palette.length - 1)],
        phase: rng.range(0, Math.PI * 2),
        homeLoyalty: homeSide ? 1 : -1,
      });
    }
  }

  // End stands behind left (home GK) and right (away GK) goals
  for (const side of ['left', 'right']) {
    const teamColor = side === 'left' ? CLUBS.home : CLUBS.away;
    for (let col = 0; col < 2; col += 1) {
      const x = side === 'left' ? 30 + col * 14 : VIEW.width - 30 - col * 14;
      for (let y = 128; y <= 616; y += 14) {
        if (y > 285 && y < 460 && col === 1) continue;
        fans.push({
          x,
          y: y + rng.range(-2, 2),
          color: rng.next() < 0.72 ? teamColor.primary : teamColor.secondary,
          phase: rng.range(0, Math.PI * 2),
          homeLoyalty: side === 'left' ? 1 : -1,
        });
      }
    }
  }

  return {
    fans,
    excitement: 0.15,
    scoringTeam: null,
    confetti: [],
    flashes: [],
    netRipple: { left: 0, right: 0 },
  };
}

export function triggerCrowdGoal(crowd, scoringTeam, goalX, goalY, rng) {
  crowd.excitement = 1.0;
  crowd.scoringTeam = scoringTeam;
  if (scoringTeam === 'home') {
    crowd.netRipple.right = 1.0;
  } else {
    crowd.netRipple.left = 1.0;
  }

  const club = scoringTeam === 'home' ? CLUBS.home : CLUBS.away;
  const colors = [club.primary, club.secondary, '#ffffff', '#fde047'];
  for (let i = 0; i < 65; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(80, 320);
    crowd.confetti.push({
      x: goalX + rng.range(-25, 25),
      y: goalY + rng.range(-60, 60),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - rng.range(40, 140),
      size: rng.range(3.5, 7.5),
      rot: rng.range(0, Math.PI * 2),
      vrot: rng.range(-9, 9),
      life: rng.range(1.2, 2.5),
      maxLife: 2.5,
      color: colors[rng.int(0, colors.length - 1)],
    });
  }

  for (let i = 0; i < 10; i += 1) {
    const fan = crowd.fans[rng.int(0, crowd.fans.length - 1)];
    crowd.flashes.push({
      x: fan.x,
      y: fan.y,
      life: rng.range(0.15, 0.35),
      maxLife: 0.35,
    });
  }
}

export function triggerCrowdExcitement(crowd, amount) {
  crowd.excitement = Math.min(1, Math.max(crowd.excitement, amount));
}

export function updateCrowd(crowd, dt) {
  crowd.excitement = Math.max(0.14, crowd.excitement - dt * 0.32);
  crowd.netRipple.left = Math.max(0, crowd.netRipple.left - dt * 1.4);
  crowd.netRipple.right = Math.max(0, crowd.netRipple.right - dt * 1.4);

  for (let i = crowd.confetti.length - 1; i >= 0; i -= 1) {
    const c = crowd.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 260 * dt;
    c.vx *= 0.985;
    c.rot += c.vrot * dt;
    c.life -= dt;
    if (c.life <= 0) {
      crowd.confetti.splice(i, 1);
    }
  }

  for (let i = crowd.flashes.length - 1; i >= 0; i -= 1) {
    crowd.flashes[i].life -= dt;
    if (crowd.flashes[i].life <= 0) {
      crowd.flashes.splice(i, 1);
    }
  }
}
