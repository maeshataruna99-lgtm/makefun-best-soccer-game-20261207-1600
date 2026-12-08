// Application entry point: DPI canvas sizing, fixed-timestep loop, UI hit-testing, and ?shot= staging.

import { createAudio } from './audio.js';
import { STEP, VIEW } from './config.js';
import { createInput } from './input.js';
import { createMatch, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './match.js';
import { renderMatch, UI_HITBOXES } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || 1);
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 1;

const audio = createAudio();
const controller = createMatch(seed, audio);

function insideBox(x, y, box) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function startNewMatch() {
  audio.unlock();
  controller.state.autopilotHome = false;
  controller.resetMatch(seed + Math.floor(performance.now() % 10000), SCREEN_PLAY);
  announceStatus();
}

function announceStatus() {
  if (!statusEl) return;
  const s = controller.state;
  statusEl.textContent = `Floodlight Cup: Solaris ${s.stats.home.goals} - Veridian ${s.stats.away.goals}, ${controller.getClockString()}, ${s.screen}`;
}

const input = createInput(canvas, {
  onUserGesture() {
    audio.unlock();
  },
  onToggleMute() {
    audio.setMuted(!audio.isMuted());
  },
  onTogglePause() {
    if (controller.state.screen === SCREEN_PLAY) {
      controller.state.paused = !controller.state.paused;
      announceStatus();
    }
  },
  onConfirmOrRestart(code) {
    const scr = controller.state.screen;
    if (scr === SCREEN_TITLE && code === 'Enter') {
      startNewMatch();
    } else if (scr === SCREEN_OVER && (code === 'Enter' || code === 'KeyR')) {
      startNewMatch();
    }
  },
  onCanvasClick(x, y) {
    const scr = controller.state.screen;
    if (scr === SCREEN_TITLE) {
      if (insideBox(x, y, UI_HITBOXES.dur90)) {
        controller.state.durationSec = 90;
        return true;
      }
      if (insideBox(x, y, UI_HITBOXES.dur120)) {
        controller.state.durationSec = 120;
        return true;
      }
      if (insideBox(x, y, UI_HITBOXES.dur180)) {
        controller.state.durationSec = 180;
        return true;
      }
      if (insideBox(x, y, UI_HITBOXES.playBtn)) {
        startNewMatch();
        return true;
      }
      return false;
    }
    if (scr === SCREEN_OVER && insideBox(x, y, UI_HITBOXES.replayBtn)) {
      startNewMatch();
      return true;
    }
    return false;
  },
});

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(window.innerWidth * dpr));
  const h = Math.max(1, Math.floor(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function drawFrame(timeSec) {
  resizeCanvas();
  const scaleX = canvas.width / VIEW.width;
  const scaleY = canvas.height / VIEW.height;
  const scale = Math.min(scaleX, scaleY);
  const offsetX = (canvas.width - VIEW.width * scale) * 0.5;
  const offsetY = (canvas.height - VIEW.height * scale) * 0.5;

  ctx.save();
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  renderMatch(ctx, controller.state, controller.getClockString(), timeSec);
  ctx.restore();
}

if (shotName) {
  stageShot(shotName, controller, seed);
  drawFrame(4.2);
  announceStatus();
} else {
  let lastTime = performance.now();
  let accumulator = 0;
  let simTime = 0;
  let statusCounter = 0;

  function frame(now) {
    const elapsed = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += elapsed;

    while (accumulator >= STEP) {
      const frameInput = input.readFrameInput();
      controller.stepFixed(frameInput);
      simTime += STEP;
      accumulator -= STEP;
    }

    drawFrame(simTime);
    statusCounter += elapsed;
    if (statusCounter > 1.5) {
      statusCounter = 0;
      announceStatus();
    }
    window.requestAnimationFrame(frame);
  }

  announceStatus();
  window.requestAnimationFrame(frame);
}
