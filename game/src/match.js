// Match state machine: title demo, kickoff, live play, goal celebration, halftime, and full-time.

import { CLUBS, MATCH_RULES, PITCH, PLAYER_TUNING, STEP } from './config.js';
import { createCrowd, triggerCrowdExcitement, triggerCrowdGoal, updateCrowd } from './crowd.js';
import { clampPlayerToArena, checkGoalScored } from './pitch.js';
import {
  createBall,
  findPassTarget,
  kickPass,
  kickShot,
  resetBallToCenter,
  stepBallPhysics,
} from './physics.js';
import { createRng } from './random.js';
import { findNearestFieldPlayer, resolvePlayerCollisions, stepTacticsAndMovement } from './tactics.js';
import { createTeams, resetKickoffPositions } from './teams.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function createStats() {
  return {
    home: { goals: 0, shots: 0, shotsOnTarget: 0, passesCompleted: 0, tackles: 0, saves: 0, possessionTicks: 1 },
    away: { goals: 0, shots: 0, shotsOnTarget: 0, passesCompleted: 0, tackles: 0, saves: 0, possessionTicks: 1 },
  };
}

export function createMatch(seed = 1, audio = null) {
  let rng = createRng(seed);
  const crowd = createCrowd(seed);
  const players = createTeams();
  const ball = createBall();

  const match = {
    screen: SCREEN_TITLE,
    paused: false,
    seed,
    durationSec: MATCH_RULES.defaultRealSeconds,
    elapsedSec: 0,
    half: 1,
    halftimeShown: false,
    kickoffTeam: 'home',
    freezeTimer: 0,
    goalTimer: 0,
    goalBanner: null,
    eventBanner: null,
    goalLog: [],
    players,
    ball,
    crowd,
    stats: createStats(),
    activeHomeId: 'home-9',
    shotCharge: 0,
    chargingShot: false,
    autopilotHome: false,
    cameraShake: 0,
    passTargetId: null,
    lastGoalPos: null,
  };

  function announceBanner(text, color = '#ffd166', duration = 1.35) {
    if (match.screen !== SCREEN_PLAY) return;
    match.eventBanner = { text, color, timer: duration, maxTimer: duration };
  }

  function resetMatch(newSeed = match.seed, startScreen = SCREEN_PLAY) {
    match.seed = newSeed;
    rng = createRng(newSeed);
    match.screen = startScreen;
    match.paused = false;
    match.elapsedSec = 0;
    match.half = 1;
    match.halftimeShown = false;
    match.kickoffTeam = 'home';
    match.freezeTimer = startScreen === SCREEN_PLAY ? MATCH_RULES.kickoffFreezeSec : 0;
    match.goalTimer = 0;
    match.goalBanner = null;
    match.eventBanner = startScreen === SCREEN_PLAY ? { text: 'KICK OFF', color: '#ffd166', timer: 1.0, maxTimer: 1.0 } : null;
    match.goalLog = [];
    match.stats = createStats();
    match.shotCharge = 0;
    match.chargingShot = false;
    match.cameraShake = 0;

    const freshPlayers = createTeams();
    match.players.splice(0, match.players.length, ...freshPlayers);
    resetKickoffPositions(match.players, 'home');
    resetBallToCenter(match.ball);
    match.activeHomeId = 'home-9';
    match.crowd.excitement = 0.2;
    match.crowd.confetti.length = 0;
    match.crowd.flashes.length = 0;
    if (startScreen === SCREEN_PLAY && audio) {
      audio.playWhistle('kickoff');
    }
  }

  function getMatchMinute() {
    return Math.min(90, Math.floor((match.elapsedSec / match.durationSec) * 90));
  }

  function getClockString() {
    const totalMatchSecs = Math.min(90 * 60, Math.floor((match.elapsedSec / match.durationSec) * 90 * 60));
    const mins = Math.floor(totalMatchSecs / 60);
    const secs = totalMatchSecs % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function switchActiveHome(excludeId = null) {
    const nearest = findNearestFieldPlayer(match.players, 'home', match.ball.x, match.ball.y, excludeId);
    if (nearest) {
      match.activeHomeId = nearest.id;
    }
  }

  function handleHumanControl(input, dt) {
    const active = match.players.find((p) => p.id === match.activeHomeId);
    if (!active) return;

    if (input.switchJustPressed) {
      switchActiveHome(active.id);
    }

    const current = match.players.find((p) => p.id === match.activeHomeId);
    if (!current || current.stunTimer > 0 || current.tackleTimer > 0) return;

    let moveX = input.moveX;
    let moveY = input.moveY;
    if (Math.hypot(moveX, moveY) < 0.1 && input.mouseSteering && input.mouseActive) {
      const dx = input.mouseX - current.x;
      const dy = input.mouseY - current.y;
      const d = Math.hypot(dx, dy);
      if (d > 18) {
        moveX = dx / d;
        moveY = dy / d;
      }
    }

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0.05) {
      const nx = moveX / mag;
      const ny = moveY / mag;
      const canSprint = input.sprint && current.stamina > PLAYER_TUNING.lowStaminaThreshold;
      let speed = PLAYER_TUNING.baseSpeed * current.pace;
      if (canSprint) {
        speed *= PLAYER_TUNING.sprintMult;
        current.stamina = Math.max(0, current.stamina - PLAYER_TUNING.staminaDrainPerSec * dt);
      } else {
        current.stamina = Math.min(100, current.stamina + PLAYER_TUNING.staminaRegenPerSec * dt);
      }
      if (current.stamina < PLAYER_TUNING.lowStaminaThreshold) {
        speed *= PLAYER_TUNING.lowStaminaSpeedMult;
      }
      if (current.hasBall) {
        speed *= PLAYER_TUNING.dribbleMult;
      }
      current.vx = nx * speed;
      current.vy = ny * speed;
      current.x += current.vx * dt;
      current.y += current.vy * dt;
      current.facing = Math.atan2(ny, nx);
      current.stridePhase += speed * dt * 0.055;
      clampPlayerToArena(current);
    } else {
      current.vx *= 0.72;
      current.vy *= 0.72;
      current.stamina = Math.min(100, current.stamina + PLAYER_TUNING.staminaRegenPerSec * dt);
    }

    // Aim vector prefers keyboard direction, else mouse pointer from player, else facing
    let aimX = moveX;
    let aimY = moveY;
    if (Math.hypot(aimX, aimY) < 0.15 && input.mouseActive) {
      const mdx = input.mouseX - current.x;
      const mdy = input.mouseY - current.y;
      const md = Math.hypot(mdx, mdy);
      if (md > 10) {
        aimX = mdx / md;
        aimY = mdy / md;
      }
    }

    const passTarget = current.hasBall ? findPassTarget(current, match.players, aimX, aimY) : null;
    match.passTargetId = passTarget ? passTarget.id : null;

    if (current.hasBall) {
      if (input.passJustPressed) {
        match.chargingShot = false;
        match.shotCharge = 0;
        kickPass(match.ball, current, passTarget, false, audio);
        if (passTarget && passTarget.role !== 'GK') {
          match.activeHomeId = passTarget.id;
        }
        return;
      }
      if (input.lobJustPressed) {
        match.chargingShot = false;
        match.shotCharge = 0;
        kickPass(match.ball, current, passTarget, true, audio);
        if (passTarget && passTarget.role !== 'GK') {
          match.activeHomeId = passTarget.id;
        }
        return;
      }
      if (input.shootHeld) {
        match.chargingShot = true;
        match.shotCharge = Math.min(1, match.shotCharge + dt / PLAYER_TUNING.shotChargeMaxTime);
        if (match.shotCharge >= 1) {
          kickShot(match.ball, current, 1, aimX, aimY, rng, audio);
          match.stats.home.shots += 1;
          match.chargingShot = false;
          match.shotCharge = 0;
        }
      } else if (match.chargingShot) {
        kickShot(match.ball, current, Math.max(0.22, match.shotCharge), aimX, aimY, rng, audio);
        match.stats.home.shots += 1;
        match.chargingShot = false;
        match.shotCharge = 0;
      }
    } else {
      match.chargingShot = false;
      match.shotCharge = 0;
      if (input.passJustPressed) {
        switchActiveHome(current.id);
      } else if (input.shootJustPressed && current.tackleCooldown <= 0) {
        const dx = match.ball.x - current.x;
        const dy = match.ball.y - current.y;
        const useAim = Math.hypot(aimX, aimY) > 0.2;
        const ang = useAim ? Math.atan2(aimY, aimX) : Math.atan2(dy, dx);
        current.facing = ang;
        current.vx = Math.cos(ang) * PLAYER_TUNING.tackleSpeed;
        current.vy = Math.sin(ang) * PLAYER_TUNING.tackleSpeed;
        current.tackleTimer = PLAYER_TUNING.tackleDuration;
        current.tackleCooldown = PLAYER_TUNING.tackleCooldown;
      }
    }
  }

  function handleGoal(scoringTeam) {
    match.stats[scoringTeam].goals += 1;
    if (!match.ball.shotTargetCounted) {
      match.ball.shotTargetCounted = true;
      match.stats[scoringTeam].shotsOnTarget += 1;
    }
    if (match.stats[scoringTeam].shots < match.stats[scoringTeam].shotsOnTarget) {
      match.stats[scoringTeam].shots = match.stats[scoringTeam].shotsOnTarget;
    }
    match.goalTimer = MATCH_RULES.goalCelebrationSec;
    match.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
    match.cameraShake = 0.45;
    match.chargingShot = false;
    match.shotCharge = 0;

    const scorer = match.players.find((p) => p.id === match.ball.lastTouchId && p.team === scoringTeam)
      || match.players.find((p) => p.team === scoringTeam && p.role === 'FWD');
    const assister = match.players.find(
      (p) => p.id === match.ball.prevTouchId && p.team === scoringTeam && (!scorer || p.id !== scorer.id),
    );
    if (scorer) scorer.goals += 1;
    if (assister) assister.assists += 1;

    const minute = Math.max(1, getMatchMinute());
    const club = scoringTeam === 'home' ? CLUBS.home : CLUBS.away;
    match.goalBanner = {
      team: scoringTeam,
      clubName: club.name,
      clubShort: club.short,
      color: club.primary,
      accent: club.secondary,
      scorer: scorer ? `#${scorer.number} ${scorer.name}` : club.short,
      assist: assister ? `Assist: ${assister.name}` : 'Solo finish',
      minute,
    };
    match.goalLog.push({
      team: scoringTeam,
      scorer: scorer ? scorer.name : club.short,
      minute,
    });

    const goalX = scoringTeam === 'home' ? PITCH.right : PITCH.left;
    triggerCrowdGoal(match.crowd, scoringTeam, goalX, match.ball.y, rng);
    if (audio && match.screen === SCREEN_PLAY) {
      audio.playGoalRoar();
    }
  }

  function step(dt, input, isDemo = false) {
    if (match.paused && match.screen === SCREEN_PLAY) return;

    updateCrowd(match.crowd, dt);
    if (match.cameraShake > 0) {
      match.cameraShake = Math.max(0, match.cameraShake - dt * 1.4);
    }
    if (match.eventBanner) {
      match.eventBanner.timer -= dt;
      if (match.eventBanner.timer <= 0) match.eventBanner = null;
    }

    if (match.screen === SCREEN_OVER) return;

    // Goal celebration state: let ball settle inside net while crowd celebrates
    if (match.goalTimer > 0) {
      stepBallPhysics(match.ball, [], dt, match.stats, null, null);
      match.goalTimer -= dt;
      if (match.goalTimer <= 0) {
        match.goalBanner = null;
        resetKickoffPositions(match.players, match.kickoffTeam);
        resetBallToCenter(match.ball);
        match.activeHomeId = 'home-9';
        match.freezeTimer = MATCH_RULES.kickoffFreezeSec;
        if (audio && match.screen === SCREEN_PLAY) audio.playWhistle('kickoff');
      }
      return;
    }

    if (match.freezeTimer > 0) {
      match.freezeTimer -= dt;
      return;
    }

    // Match clock advances during active play
    if (!isDemo && match.screen === SCREEN_PLAY) {
      match.elapsedSec += dt;
      if (match.half === 1 && match.elapsedSec >= match.durationSec * 0.5) {
        match.half = 2;
        if (!match.halftimeShown) {
          match.halftimeShown = true;
          announceBanner('SECOND HALF', '#56cfe1', 1.3);
        }
      }
      if (match.elapsedSec >= match.durationSec) {
        match.elapsedSec = match.durationSec;
        match.screen = SCREEN_OVER;
        match.chargingShot = false;
        match.shotCharge = 0;
        if (audio) audio.playWhistle('fulltime');
        return;
      }
    }

    // Possession tracking
    const owner = match.ball.ownerId ? match.players.find((p) => p.id === match.ball.ownerId) : null;
    if (owner) {
      match.stats[owner.team].possessionTicks += 1;
      if (owner.team === 'home' && owner.role !== 'GK' && !match.autopilotHome) {
        match.activeHomeId = owner.id;
      }
    } else if (match.ball.lastTouchTeam) {
      match.stats[match.ball.lastTouchTeam].possessionTicks += 0.35;
    }

    if (!isDemo && !match.autopilotHome) {
      handleHumanControl(input, dt);
    }

    stepTacticsAndMovement(match, input, dt, rng, isDemo ? null : audio);
    resolvePlayerCollisions(match.players);

    const ballResult = stepBallPhysics(match.ball, match.players, dt, match.stats, isDemo ? null : audio, (evt) => {
      if (evt === 'post') {
        triggerCrowdExcitement(match.crowd, 0.78);
        announceBanner('OFF THE WOODWORK!', '#ffd166', 1.15);
        if (audio && !isDemo) audio.playNearMissRoar();
      } else if (evt === 'save') {
        triggerCrowdExcitement(match.crowd, 0.65);
        announceBanner('BRILLIANT SAVE!', '#56cfe1', 1.05);
      }
    });

    // Excite crowd when ball approaches goal box at speed
    const nearGoal = match.ball.x > PITCH.right - 165 || match.ball.x < PITCH.left + 165;
    if (nearGoal && Math.hypot(match.ball.vx, match.ball.vy) > 220) {
      triggerCrowdExcitement(match.crowd, 0.55);
    }

    const scoredBy = checkGoalScored(match.ball);
    if (scoredBy) {
      if (isDemo) {
        // On title screen demo, trigger confetti & reset gracefully
        triggerCrowdGoal(match.crowd, scoredBy, scoredBy === 'home' ? PITCH.right : PITCH.left, match.ball.y, rng);
        match.goalTimer = 1.6;
      } else {
        handleGoal(scoredBy);
      }
    }
  }

  // Initialize title demo state
  resetMatch(seed, SCREEN_TITLE);
  match.autopilotHome = true;

  return {
    state: match,
    resetMatch,
    step,
    getClockString,
    getMatchMinute,
    stepFixed(input) {
      step(STEP, input, match.screen === SCREEN_TITLE);
    },
  };
}
