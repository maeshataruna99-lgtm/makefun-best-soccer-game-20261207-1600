// Broadcast-grade 2D Canvas renderer: stadium stands, floodlights, pitch, 3D goals, players, ball arc, and HUD.

import { AD_BOARDS, BALL_PHYSICS, CLUBS, GOAL, PITCH, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './match.js';

export const UI_HITBOXES = {
  playBtn: { x: 525, y: 454, w: 230, h: 48 },
  dur90: { x: 500, y: 392, w: 80, h: 34 },
  dur120: { x: 600, y: 392, w: 80, h: 34 },
  dur180: { x: 700, y: 392, w: 80, h: 34 },
  replayBtn: { x: 525, y: 508, w: 230, h: 46 },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawStadiumAndCrowd(ctx, crowd, timeSec) {
  // Stadium outer concrete bowl
  ctx.fillStyle = '#0c1320';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Subtle floodlight beams from 4 corners
  const towers = [
    { x: 60, y: 40, tx: 340, ty: 240 },
    { x: 1220, y: 40, tx: 940, ty: 240 },
    { x: 60, y: 680, tx: 340, ty: 500 },
    { x: 1220, y: 680, tx: 940, ty: 500 },
  ];
  ctx.save();
  for (let i = 0; i < towers.length; i += 1) {
    const t = towers[i];
    const grad = ctx.createRadialGradient(t.x, t.y, 6, t.tx, t.ty, 360);
    grad.addColorStop(0, 'rgba(226, 240, 255, 0.14)');
    grad.addColorStop(0.5, 'rgba(180, 220, 255, 0.04)');
    grad.addColorStop(1, 'rgba(12, 19, 32, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  ctx.restore();

  // Tiered stands backing
  ctx.fillStyle = '#141f31';
  ctx.fillRect(88, 62, 1104, 42);
  ctx.fillRect(172, 650, 888, 38);
  ctx.fillRect(14, 108, 48, 530);
  ctx.fillRect(1218, 108, 48, 530);

  // Animated spectators
  const jumpAmp = 1.2 + crowd.excitement * 6.5;
  const jumpFreq = 3.2 + crowd.excitement * 10.5;
  for (let i = 0; i < crowd.fans.length; i += 1) {
    const f = crowd.fans[i];
    const loyaltyBoost =
      crowd.scoringTeam === 'home' && f.homeLoyalty > 0
        ? 1.5
        : crowd.scoringTeam === 'away' && f.homeLoyalty < 0
          ? 1.5
          : 0.7;
    const bounce = Math.abs(Math.sin(timeSec * jumpFreq + f.phase)) * jumpAmp * loyaltyBoost;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y - bounce, 3.8, 0, Math.PI * 2);
    ctx.fill();
    // Raised scarf/arms when excited
    if (crowd.excitement > 0.45 && Math.sin(timeSec * 8 + f.phase) > 0.1) {
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(f.x - 3, f.y - bounce);
      ctx.lineTo(f.x - 4.5, f.y - bounce - 5.5);
      ctx.moveTo(f.x + 3, f.y - bounce);
      ctx.lineTo(f.x + 4.5, f.y - bounce - 5.5);
      ctx.stroke();
    }
  }

  // Camera flash strobes in stands on goals
  for (let i = 0; i < crowd.flashes.length; i += 1) {
    const fl = crowd.flashes[i];
    const alpha = Math.max(0, fl.life / fl.maxLife);
    ctx.fillStyle = `rgba(255, 255, 240, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.arc(fl.x, fl.y, 7 + (1 - alpha) * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Perimeter LED ad boards (north & south)
  const boardCount = 8;
  const boardW = PITCH.width / boardCount;
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < boardCount; i += 1) {
    const ad = AD_BOARDS[i % AD_BOARDS.length];
    const bx = PITCH.left + i * boardW;
    // Top boards
    ctx.fillStyle = ad.bg;
    ctx.fillRect(bx + 2, PITCH.top - 16, boardW - 4, 11);
    ctx.fillStyle = ad.fg;
    ctx.fillText(ad.text, bx + boardW * 0.5, PITCH.top - 10.5);
    // Bottom boards
    const ad2 = AD_BOARDS[(i + 2) % AD_BOARDS.length];
    ctx.fillStyle = ad2.bg;
    ctx.fillRect(bx + 2, PITCH.bottom + 5, boardW - 4, 11);
    ctx.fillStyle = ad2.fg;
    ctx.fillText(ad2.text, bx + boardW * 0.5, PITCH.bottom + 10.5);
  }
}

function drawPitch(ctx) {
  // Turf surround apron
  ctx.fillStyle = '#154e2b';
  ctx.fillRect(PITCH.left - 40, PITCH.top - 4, PITCH.width + 80, PITCH.height + 8);

  // Alternating mowed grass stripes
  const stripeCount = 12;
  const stripeW = PITCH.width / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1b6d3b' : '#207c44';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
  }

  // Crisp chalk markings
  ctx.strokeStyle = 'rgba(248, 252, 250, 0.88)';
  ctx.lineWidth = 2.2;

  // Outer pitch boundary
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248, 252, 250, 0.92)';
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty areas + 6-yard boxes + penalty spots + arcs
  const pTop = PITCH.centerY - PITCH.penaltyHalfH;
  const sTop = PITCH.centerY - PITCH.sixYardHalfH;

  // Left penalty area
  ctx.strokeRect(PITCH.left, pTop, PITCH.penaltyDepth, PITCH.penaltyHalfH * 2);
  ctx.strokeRect(PITCH.left, sTop, PITCH.sixYardDepth, PITCH.sixYardHalfH * 2);
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotDist, PITCH.centerY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotDist, PITCH.centerY, 64, -0.68, 0.68);
  ctx.stroke();

  // Right penalty area
  ctx.strokeRect(PITCH.right - PITCH.penaltyDepth, pTop, PITCH.penaltyDepth, PITCH.penaltyHalfH * 2);
  ctx.strokeRect(PITCH.right - PITCH.sixYardDepth, sTop, PITCH.sixYardDepth, PITCH.sixYardHalfH * 2);
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotDist, PITCH.centerY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotDist, PITCH.centerY, 64, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  // Corner arcs & corner flags
  const corners = [
    { x: PITCH.left, y: PITCH.top, start: 0, end: Math.PI * 0.5 },
    { x: PITCH.right, y: PITCH.top, start: Math.PI * 0.5, end: Math.PI },
    { x: PITCH.right, y: PITCH.bottom, start: Math.PI, end: Math.PI * 1.5 },
    { x: PITCH.left, y: PITCH.bottom, start: Math.PI * 1.5, end: Math.PI * 2 },
  ];
  for (let i = 0; i < corners.length; i += 1) {
    const c = corners[i];
    ctx.beginPath();
    ctx.arc(c.x, c.y, PITCH.cornerArcR, c.start, c.end);
    ctx.stroke();
    // Flag pole
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGoal(ctx, side, ripple, timeSec) {
  const isLeft = side === 'left';
  const lineX = isLeft ? PITCH.left : PITCH.right;
  const backX = isLeft ? PITCH.left - GOAL.depth : PITCH.right + GOAL.depth;
  const rippleShift = ripple > 0 ? Math.sin(timeSec * 28) * ripple * 8 * (isLeft ? -1 : 1) : 0;

  // Goal turf floor
  ctx.fillStyle = 'rgba(20, 92, 50, 0.72)';
  ctx.fillRect(Math.min(lineX, backX), GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);

  // Net mesh
  ctx.save();
  ctx.strokeStyle = ripple > 0.1 ? 'rgba(255, 255, 255, 0.78)' : 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = GOAL.top; y <= GOAL.bottom; y += 11) {
    ctx.moveTo(lineX, y);
    ctx.lineTo(backX + rippleShift, y);
  }
  const xStep = isLeft ? -9 : 9;
  for (let x = lineX; isLeft ? x >= backX : x <= backX; x += xStep) {
    const t = Math.abs(x - lineX) / GOAL.depth;
    ctx.moveTo(x + rippleShift * t, GOAL.top);
    ctx.lineTo(x + rippleShift * t, GOAL.bottom);
  }
  ctx.stroke();

  // Outer stanchions + crossbar frame
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(lineX, GOAL.top);
  ctx.lineTo(backX + rippleShift, GOAL.top);
  ctx.lineTo(backX + rippleShift, GOAL.bottom);
  ctx.lineTo(lineX, GOAL.bottom);
  ctx.stroke();

  // Goal line & upright posts
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  for (const py of [GOAL.top, GOAL.bottom]) {
    ctx.beginPath();
    ctx.arc(lineX, py, GOAL.postRadius + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, p, isActive, isPassTarget, shotCharge, timeSec) {
  const club = p.team === 'home' ? CLUBS.home : CLUBS.away;
  const primary = p.role === 'GK' ? club.gkPrimary : club.primary;
  const secondary = p.role === 'GK' ? club.gkSecondary : club.secondary;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 8, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active player selection ring & stamina arc
  if (isActive) {
    const pulse = 1 + Math.sin(timeSec * 6) * 0.08;
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.92)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 19 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Stamina gauge arc
    const stamFrac = Math.max(0, Math.min(1, p.stamina / 100));
    ctx.strokeStyle = stamFrac > 0.3 ? '#34d399' : '#fb7185';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 23, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * stamFrac);
    ctx.stroke();

    // Shot charge arc when winding up a rising shot
    if (shotCharge > 0.02) {
      ctx.strokeStyle = shotCharge > 0.72 ? '#ff595e' : '#ffd166';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 28, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * shotCharge);
      ctx.stroke();
    }
  } else if (isPassTarget) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(86, 207, 225, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Player body & facing chevron
  const stretch = p.tackleTimer > 0 ? 1.25 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing);
  ctx.scale(stretch, 1 / Math.sqrt(stretch));

  // Facing cleat/direction indicator
  ctx.fillStyle = club.secondary;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(9, -4.5);
  ctx.lineTo(9, 4.5);
  ctx.closePath();
  ctx.fill();

  // Shoulders / torso jersey
  ctx.fillStyle = primary;
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 11.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Kit stripe
  ctx.fillStyle = secondary;
  ctx.fillRect(-3.5, -11, 7, 22);
  ctx.restore();

  // Head & hair
  ctx.fillStyle = '#f1c27d';
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp jersey number badge
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeText(String(p.number), p.x, p.y + 8.5);
  ctx.fillText(String(p.number), p.x, p.y + 8.5);

  if (isActive || p.hasBall) {
    ctx.fillStyle = 'rgba(10, 16, 26, 0.78)';
    roundRect(ctx, p.x - 24, p.y - 28, 48, 13, 4);
    ctx.fill();
    ctx.fillStyle = isActive ? '#ffd166' : '#f8fafc';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.fillText(p.name.toUpperCase(), p.x, p.y - 21.5);
  }
}

function drawBall(ctx, ball) {
  // Motion trail for fast passes and rising shots
  for (let i = 0; i < ball.trail.length; i += 1) {
    const tr = ball.trail[i];
    const frac = (i + 1) / ball.trail.length;
    const ty = tr.y - tr.z * 0.72;
    ctx.fillStyle = `rgba(255, 232, 130, ${frac * 0.34 * tr.alpha})`;
    ctx.beginPath();
    ctx.arc(tr.x, ty, BALL_PHYSICS.radius * (0.45 + frac * 0.55), 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow shrinks and softens as ball rises in z
  const shadowScale = Math.max(0.42, 1 - ball.z * 0.0045);
  const shadowAlpha = Math.max(0.16, 0.45 - ball.z * 0.0025);
  ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 4, BALL_PHYSICS.radius * 1.15 * shadowScale, BALL_PHYSICS.radius * 0.65 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Elevated ball sphere
  const screenY = ball.y - ball.z * 0.72;
  const r = BALL_PHYSICS.radius * (1 + Math.min(0.45, ball.z * 0.0075));

  if (ball.shotGlow > 0.1) {
    ctx.fillStyle = `rgba(255, 214, 102, ${ball.shotGlow * 0.35})`;
    ctx.beginPath();
    ctx.arc(ball.x, screenY, r + 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(ball.x, screenY);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating panel seams so ball reads at speed
  ctx.rotate(ball.rotation);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScoreboard(ctx, match, clockStr) {
  const bx = VIEW.width * 0.5 - 205;
  const by = 12;
  const bw = 410;
  const bh = 42;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 17, 29, 0.92)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx, by, bw, bh, 10);
  ctx.fill();
  ctx.stroke();

  // Home team badge
  ctx.fillStyle = CLUBS.home.primary;
  roundRect(ctx, bx + 6, by + 6, 86, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CLUBS.home.short, bx + 49, by + 21);

  // Score box
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(`${match.stats.home.goals}  -  ${match.stats.away.goals}`, bx + 148, by + 21);

  // Away team badge
  ctx.fillStyle = CLUBS.away.primary;
  roundRect(ctx, bx + 202, by + 6, 86, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(CLUBS.away.short, bx + 245, by + 21);

  // Match clock & half
  ctx.fillStyle = '#17253b';
  roundRect(ctx, bx + 296, by + 5, 106, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(clockStr, bx + 349, by + 16);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 8.5px system-ui, sans-serif';
  const halfLabel = match.screen === SCREEN_OVER ? 'FULL TIME' : match.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(halfLabel, bx + 349, by + 30);
  ctx.restore();
}

function drawBottomHud(ctx, match) {
  // Bottom-left compact tactical radar (tucked cleanly in lower-left pocket)
  const rx = 14;
  const ry = VIEW.height - 74;
  const rw = 144;
  const rh = 64;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 17, 29, 0.85)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  roundRect(ctx, rx, ry, rw, rh, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);
  ctx.beginPath();
  ctx.moveTo(rx + rw * 0.5, ry + 6);
  ctx.lineTo(rx + rw * 0.5, ry + rh - 6);
  ctx.stroke();

  for (let i = 0; i < match.players.length; i += 1) {
    const p = match.players[i];
    const px = rx + 6 + ((p.x - PITCH.left) / PITCH.width) * (rw - 12);
    const py = ry + 6 + ((p.y - PITCH.top) / PITCH.height) * (rh - 12);
    ctx.fillStyle = p.team === 'home' ? CLUBS.home.primary : CLUBS.away.primary;
    ctx.beginPath();
    ctx.arc(px, py, p.id === match.activeHomeId ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const bx = rx + 6 + ((match.ball.x - PITCH.left) / PITCH.width) * (rw - 12);
  const by = ry + 6 + ((match.ball.y - PITCH.top) / PITCH.height) * (rh - 12);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Bottom-center controls bar
  ctx.fillStyle = 'rgba(10, 17, 29, 0.86)';
  roundRect(ctx, 290, VIEW.height - 29, 660, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'WASD/Arrows Move  |  Shift Sprint  |  J/Click Pass  |  K Lob  |  Space/R-Click Shoot (Hold) & Tackle  |  E Press',
    620,
    VIEW.height - 18,
  );

  // Bottom-right active player card
  const active = match.players.find((p) => p.id === match.activeHomeId);
  if (active) {
    const cx = VIEW.width - 210;
    const cy = VIEW.height - 72;
    ctx.fillStyle = 'rgba(10, 17, 29, 0.9)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(ctx, cx, cy, 196, 62, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd166';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`#${active.number} ${active.name.toUpperCase()} (${active.role})`, cx + 12, cy + 17);

    // Stamina bar
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, cx + 12, cy + 28, 166, 8, 4);
    ctx.fill();
    ctx.fillStyle = active.stamina > 30 ? '#34d399' : '#fb7185';
    roundRect(ctx, cx + 12, cy + 28, 166 * (active.stamina / 100), 8, 4);
    ctx.fill();

    // Shot charge bar
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, cx + 12, cy + 44, 166, 7, 3.5);
    ctx.fill();
    if (match.shotCharge > 0.01) {
      ctx.fillStyle = match.shotCharge > 0.72 ? '#ff595e' : '#ffd166';
      roundRect(ctx, cx + 12, cy + 44, 166 * match.shotCharge, 7, 3.5);
      ctx.fill();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 9.5px system-ui, sans-serif';
      ctx.fillText('HOLD SPACE TO CHARGE SHOT', cx + 12, cy + 49);
    }
  }
  ctx.restore();
}

function drawBanners(ctx, match) {
  if (match.goalBanner) {
    const g = match.goalBanner;
    ctx.save();
    // Top-of-pitch celebratory flash banner
    const bx = VIEW.width * 0.5 - 245;
    const by = 528;
    ctx.fillStyle = 'rgba(10, 17, 29, 0.94)';
    ctx.strokeStyle = g.accent;
    ctx.lineWidth = 2.5;
    roundRect(ctx, bx, by, 490, 74, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = g.color;
    roundRect(ctx, bx + 10, by + 10, 128, 54, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', bx + 74, by + 37);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`${g.clubName.toUpperCase()}  (${g.minute}')`, bx + 154, by + 26);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(`${g.scorer}  ·  ${g.assist}`, bx + 154, by + 50);
    ctx.restore();
  } else if (match.eventBanner) {
    const ev = match.eventBanner;
    const alpha = Math.min(1, ev.timer / 0.3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10, 17, 29, 0.88)';
    roundRect(ctx, VIEW.width * 0.5 - 150, 72, 300, 34, 8);
    ctx.fill();
    ctx.fillStyle = ev.color;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ev.text, VIEW.width * 0.5, 89);
    ctx.restore();
  }

  if (match.paused && match.screen === SCREEN_PLAY) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 13, 23, 0.65)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MATCH PAUSED', VIEW.width * 0.5, VIEW.height * 0.5 - 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Press P or Esc to resume', VIEW.width * 0.5, VIEW.height * 0.5 + 24);
    ctx.restore();
  }
}

function drawTitleOverlay(ctx, match) {
  ctx.save();
  // Compact glassmorphic matchday card so the live pitch, goals, teams & scoreboard stay visible
  const cw = 520;
  const ch = 310;
  const cx = VIEW.width * 0.5 - cw * 0.5;
  const cy = 208;

  ctx.fillStyle = 'rgba(10, 17, 29, 0.84)';
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, cx, cy, cw, ch, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('5V5 TACTICAL ARCADE SOCCER', VIEW.width * 0.5, cy + 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText('FLOODLIGHT CUP', VIEW.width * 0.5, cy + 62);

  // Matchup strip
  ctx.fillStyle = CLUBS.home.primary;
  roundRect(ctx, cx + 44, cy + 92, 178, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(CLUBS.home.name.toUpperCase(), cx + 133, cy + 110);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('VS', VIEW.width * 0.5, cy + 110);

  ctx.fillStyle = CLUBS.away.primary;
  roundRect(ctx, cx + cw - 222, cy + 92, 178, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(CLUBS.away.name.toUpperCase(), cx + cw - 133, cy + 110);

  // Controls summary
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('Move: WASD / Arrows  ·  Sprint: Shift  ·  Pass/Switch: J or Click', VIEW.width * 0.5, cy + 150);
  ctx.fillText('Lofted Through-Ball: K  ·  Rising Shot (Hold) / Tackle: Space  ·  Press: E', VIEW.width * 0.5, cy + 170);

  // Duration selector
  const durs = [
    { box: UI_HITBOXES.dur90, sec: 90, label: '90s' },
    { box: UI_HITBOXES.dur120, sec: 120, label: '2 min' },
    { box: UI_HITBOXES.dur180, sec: 180, label: '3 min' },
  ];
  for (let i = 0; i < durs.length; i += 1) {
    const d = durs[i];
    const selected = match.durationSec === d.sec;
    ctx.fillStyle = selected ? '#1d8cf8' : '#17253b';
    ctx.strokeStyle = selected ? '#56cfe1' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, d.box.x, d.box.y, d.box.w, d.box.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(d.label, d.box.x + d.box.w * 0.5, d.box.y + d.box.h * 0.5);
  }

  // Kickoff button
  const btn = UI_HITBOXES.playBtn;
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fill();
  ctx.fillStyle = '#0c1320';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('KICK OFF  (ENTER)', btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
  ctx.restore();
}

function drawEndOverlay(ctx, match) {
  ctx.save();
  const cw = 520;
  const ch = 370;
  const cx = VIEW.width * 0.5 - cw * 0.5;
  const cy = 198;

  ctx.fillStyle = 'rgba(10, 17, 29, 0.90)';
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.6)';
  ctx.lineWidth = 2;
  roundRect(ctx, cx, cy, cw, ch, 16);
  ctx.fill();
  ctx.stroke();

  const hGoals = match.stats.home.goals;
  const aGoals = match.stats.away.goals;
  const headline =
    hGoals > aGoals ? 'SOLARIS FC WIN!' : aGoals > hGoals ? 'VERIDIAN ATHLETIC WIN!' : 'MATCH DRAWN';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('FULL TIME — FLOODLIGHT CUP', VIEW.width * 0.5, cy + 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText(headline, VIEW.width * 0.5, cy + 60);

  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(`${hGoals}   -   ${aGoals}`, VIEW.width * 0.5, cy + 104);

  const totalPoss = match.stats.home.possessionTicks + match.stats.away.possessionTicks;
  const homePoss = Math.round((match.stats.home.possessionTicks / totalPoss) * 100);
  const awayPoss = 100 - homePoss;

  const rows = [
    ['Possession', `${homePoss}%`, `${awayPoss}%`],
    ['Shots (On Target)', `${match.stats.home.shots} (${match.stats.home.shotsOnTarget})`, `${match.stats.away.shots} (${match.stats.away.shotsOnTarget})`],
    ['Passes Completed', `${match.stats.home.passesCompleted}`, `${match.stats.away.passesCompleted}`],
    ['Tackles Won', `${match.stats.home.tackles}`, `${match.stats.away.tackles}`],
    ['Keeper Saves', `${match.stats.home.saves}`, `${match.stats.away.saves}`],
  ];

  let ry = cy + 150;
  for (let i = 0; i < rows.length; i += 1) {
    const [label, hv, av] = rows[i];
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'transparent';
    ctx.fillRect(cx + 32, ry - 13, cw - 64, 26);

    ctx.fillStyle = CLUBS.home.secondary;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(hv, cx + 48, ry);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, VIEW.width * 0.5, ry);

    ctx.fillStyle = CLUBS.away.secondary;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(av, cx + cw - 48, ry);
    ry += 28;
  }

  const btn = UI_HITBOXES.replayBtn;
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fill();
  ctx.fillStyle = '#0c1320';
  ctx.textAlign = 'center';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN  (ENTER)', btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
  ctx.restore();
}

export function renderMatch(ctx, match, clockStr, timeSec) {
  ctx.save();
  if (match.cameraShake > 0) {
    const mag = match.cameraShake * 7;
    ctx.translate(Math.sin(timeSec * 55) * mag, Math.cos(timeSec * 63) * mag);
  }

  drawStadiumAndCrowd(ctx, match.crowd, timeSec);
  drawPitch(ctx);
  drawGoal(ctx, 'left', match.crowd.netRipple.left, timeSec);
  drawGoal(ctx, 'right', match.crowd.netRipple.right, timeSec);

  // Depth-sort players by Y so overlaps look natural
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i];
    const isActive = p.id === match.activeHomeId && match.screen !== SCREEN_TITLE;
    const isPassTarget = p.id === match.passTargetId && match.screen === SCREEN_PLAY;
    drawPlayer(ctx, p, isActive, isPassTarget, isActive ? match.shotCharge : 0, timeSec);
  }

  drawBall(ctx, match.ball);

  // Confetti burst particles over pitch & goal area
  for (let i = 0; i < match.crowd.confetti.length; i += 1) {
    const c = match.crowd.confetti[i];
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life / 0.5);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size * 0.5, -c.size * 0.3, c.size, c.size * 0.6);
    ctx.restore();
  }

  ctx.restore();

  drawScoreboard(ctx, match, clockStr);
  drawBottomHud(ctx, match);
  drawBanners(ctx, match);

  if (match.screen === SCREEN_TITLE) {
    drawTitleOverlay(ctx, match);
  } else if (match.screen === SCREEN_OVER) {
    drawEndOverlay(ctx, match);
  }
}
