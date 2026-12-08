// Deterministic screenshot scenes (?shot=start|play|goal|end&seed=1) driven by the real match engine.

import { CLUBS, PITCH, STEP } from './config.js';
import { triggerCrowdGoal } from './crowd.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './match.js';
import { findPassTarget, kickPass, kickShot } from './physics.js';
import { createRng } from './random.js';
import { findNearestFieldPlayer } from './tactics.js';

function createAutopilotInput(match, rng) {
  const active = match.players.find((p) => p.id === match.activeHomeId);
  const ball = match.ball;
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passJustPressed: false,
    lobJustPressed: false,
    shootHeld: false,
    shootJustPressed: false,
    switchJustPressed: false,
    press: false,
    mouseX: ball.x,
    mouseY: ball.y,
    mouseActive: false,
    mouseSteering: false,
  };

  if (!active) return input;
  if (active.hasBall) {
    const dxGoal = PITCH.right - active.x;
    const dyGoal = PITCH.centerY - active.y;
    const distGoal = Math.hypot(dxGoal, dyGoal);
    if (distGoal < 245) {
      input.moveX = 1;
      input.moveY = dyGoal > 12 ? 0.45 : dyGoal < -12 ? -0.45 : 0;
      input.shootHeld = true;
      if (match.shotCharge > 0.62) {
        input.shootHeld = false;
      }
      return input;
    }
    const nearestOpp = findNearestFieldPlayer(match.players, 'away', active.x, active.y);
    const oppDist = nearestOpp ? Math.hypot(nearestOpp.x - active.x, nearestOpp.y - active.y) : 999;
    input.moveX = 1;
    input.moveY = active.y > PITCH.centerY ? -0.35 : 0.35;
    input.sprint = oppDist > 75 && active.stamina > 35;
    if (oppDist < 62 && rng.next() < 0.08) {
      const mate = findPassTarget(active, match.players, 1, 0);
      if (mate && mate.x > active.x + 25) {
        input.passJustPressed = true;
      }
    }
  } else {
    const dx = ball.x - active.x;
    const dy = ball.y - active.y;
    const dist = Math.hypot(dx, dy) || 1;
    input.moveX = dx / dist;
    input.moveY = dy / dist;
    input.sprint = dist > 55 && active.stamina > 30;
    input.press = dist > 90;
    if (dist < 32 && rng.next() < 0.08) {
      input.shootJustPressed = true;
    }
  }
  return input;
}

export function stageShot(name, controller, seed = 1) {
  const rng = createRng(seed + 19);
  const match = controller.state;

  if (name === 'start') {
    controller.resetMatch(seed, SCREEN_TITLE);
    match.autopilotHome = true;
    for (let i = 0; i < 4 / STEP; i += 1) {
      controller.step(STEP, createAutopilotInput(match, rng), true);
    }
    return;
  }

  controller.resetMatch(seed, SCREEN_PLAY);
  match.autopilotHome = false;

  if (name === 'play') {
    // Run 34 seconds of live match, then stage a crisp rising shot / active attacking sequence
    for (let i = 0; i < 34 / STEP; i += 1) {
      controller.step(STEP, createAutopilotInput(match, rng), false);
    }
    // Stage a rising shot in flight toward the top corner with shadow separation and pass support
    const striker = match.players.find((p) => p.id === 'home-9');
    const mid = match.players.find((p) => p.id === 'home-8');
    const awayGk = match.players.find((p) => p.id === 'away-1');
    const awayDef1 = match.players.find((p) => p.id === 'away-2');
    const awayDef2 = match.players.find((p) => p.id === 'away-6');
    const awayMid = match.players.find((p) => p.id === 'away-10');
    if (striker && mid) {
      match.stats.home.goals = 1;
      match.stats.away.goals = 1;
      match.elapsedSec = match.durationSec * 0.68;
      match.half = 2;
      match.goalTimer = 0;
      match.goalBanner = null;
      match.eventBanner = null;
      match.freezeTimer = 0;
      striker.x = 892;
      striker.y = 362;
      striker.facing = -0.18;
      striker.stamina = 74;
      mid.x = 768;
      mid.y = 458;
      mid.facing = -0.25;
      if (awayDef1) {
        awayDef1.x = 945;
        awayDef1.y = 296;
        awayDef1.facing = 0.5;
      }
      if (awayDef2) {
        awayDef2.x = 970;
        awayDef2.y = 455;
        awayDef2.facing = -0.6;
      }
      if (awayMid) {
        awayMid.x = 835;
        awayMid.y = 418;
      }
      if (awayGk) {
        awayGk.x = 1138;
        awayGk.y = 390;
        awayGk.facing = Math.PI + 0.35;
      }
      match.activeHomeId = striker.id;
      match.passTargetId = mid.id;
      match.ball.ownerId = null;
      for (let i = 0; i < match.players.length; i += 1) {
        const pl = match.players[i];
        pl.hasBall = false;
        pl.tackleTimer = 0;
        pl.stunTimer = 0;
        pl.kickCooldown = 0;
      }
      match.ball.x = 918;
      match.ball.y = 356;
      match.ball.z = 2;
      kickShot(match.ball, striker, 0.88, 1, -0.45, rng, null);
      for (let i = 0; i < 10; i += 1) {
        controller.step(STEP, createAutopilotInput(match, rng), false);
      }
    }
    return;
  }

  if (name === 'goal') {
    for (let i = 0; i < 24 / STEP; i += 1) {
      controller.step(STEP, createAutopilotInput(match, rng), false);
    }
    const striker = match.players.find((p) => p.id === 'home-9');
    const mid = match.players.find((p) => p.id === 'home-8');
    if (striker && mid) {
      match.stats.home.goals = 2;
      match.stats.away.goals = 1;
      match.elapsedSec = match.durationSec * 0.76;
      match.half = 2;
      match.freezeTimer = 0;
      striker.x = 1045;
      striker.y = 344;
      striker.facing = 0.08;
      mid.x = 870;
      mid.y = 415;
      match.activeHomeId = striker.id;
      match.ball.ownerId = null;
      match.ball.x = 1184;
      match.ball.y = 352;
      match.ball.z = 16;
      match.ball.vx = 180;
      match.ball.vy = 20;
      match.ball.trail = [
        { x: 1095, y: 348, z: 22, alpha: 0.5 },
        { x: 1125, y: 349, z: 20, alpha: 0.7 },
        { x: 1155, y: 350, z: 18, alpha: 0.9 },
      ];
      match.goalTimer = 1.95;
      match.goalBanner = {
        team: 'home',
        clubName: CLUBS.home.name,
        clubShort: CLUBS.home.short,
        color: CLUBS.home.primary,
        accent: CLUBS.home.secondary,
        scorer: `#${striker.number} ${striker.name}`,
        assist: `Assist: ${mid.name}`,
        minute: 69,
      };
      triggerCrowdGoal(match.crowd, 'home', PITCH.right, 352, rng);
    }
    return;
  }

  if (name === 'end') {
    for (let i = 0; i < match.durationSec / STEP; i += 1) {
      controller.step(STEP, createAutopilotInput(match, rng), false);
      if (match.screen === SCREEN_OVER) break;
    }
    match.screen = SCREEN_OVER;
    match.elapsedSec = match.durationSec;
    match.half = 2;
    match.goalTimer = 0;
    match.goalBanner = null;
    match.eventBanner = null;
    if (match.stats.home.goals === match.stats.away.goals) {
      match.stats.home.goals += 1;
      match.stats.home.shots += 2;
      match.stats.home.shotsOnTarget += 1;
    }
  }
}
