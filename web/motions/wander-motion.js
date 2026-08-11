const DEFAULT_OPTIONS = {
  normalSpeed: 92,
  turboSpeed: 180,
  scaredSpeed: 430,
  minSpeed: 34,
  maxSpeed: 132,
  acceleration: 260,
  maxTurnRate: 1.7,
  scaredTurnRate: 5.5,
  wanderSpread: 0.85,
  wallTurnRate: 3.5,
  freezeChance: 0.18
};

export function createMotionState(x, y, now = Date.now(), random = Math.random, overrides = {}) {
  const angle = random() * Math.PI * 2;
  const options = { ...DEFAULT_OPTIONS, ...overrides };

  return {
    x,
    y,
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    angle: angle * 180 / Math.PI + 90,
    heading: angle,
    wanderTarget: angle,
    lastTick: now,
    nextTurnAt: now + 1200 + random() * 2200,
    speed: options.normalSpeed,
    speedTarget: options.normalSpeed,
    nextSpeedAt: now + 700 + random() * 1600,
    freezeUntil: 0,
    boostUntil: 0,
    paused: false,
    dragging: false,
    turbo: false,
    gaitDistance: 0,
    options
  };
}

function angleDelta(angle) {
  let delta = angle % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  else if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function wallAvoid(state, area, petSize) {
  const margin = 46;
  const maxX = area.x + area.width - petSize.width;
  const maxY = area.y + area.height - petSize.height;
  const distances = {
    left: state.x - area.x,
    right: maxX - state.x,
    top: state.y - area.y,
    bottom: maxY - state.y
  };
  let x = 0;
  let y = 0;
  let weight = 0;

  if (distances.left < margin) {
    const force = 1 - distances.left / margin;
    x += force;
    weight += force;
  }
  if (distances.right < margin) {
    const force = 1 - distances.right / margin;
    x -= force;
    weight += force;
  }
  if (distances.top < margin) {
    const force = 1 - distances.top / margin;
    y += force;
    weight += force;
  }
  if (distances.bottom < margin) {
    const force = 1 - distances.bottom / margin;
    y -= force;
    weight += force;
  }
  if (weight === 0) return null;
  return { heading: Math.atan2(y, x), weight: Math.min(weight, 1) };
}

function blendHeading(wanderTarget, wall) {
  const wallWeight = wall.weight * 1.5;
  const x = Math.cos(wanderTarget) + Math.cos(wall.heading) * wallWeight;
  const y = Math.sin(wanderTarget) + Math.sin(wall.heading) * wallWeight;
  return Math.atan2(y, x);
}

function updateSpeed(state, now, random, boosted) {
  const options = state.options;
  if (now >= state.nextSpeedAt) {
    state.nextSpeedAt = now + 600 + random() * 1400;
    if (now >= state.freezeUntil && !boosted && !state.turbo && random() < options.freezeChance) {
      state.freezeUntil = now + 400 + random() * 1100;
      state.speedTarget = 0;
      return;
    }
    if (now >= state.freezeUntil) {
      state.speedTarget = boosted
        ? options.scaredSpeed
        : state.turbo ? options.turboSpeed : options.minSpeed + random() * (options.maxSpeed - options.minSpeed);
    }
  }
  if (now >= state.freezeUntil && state.speedTarget === 0) {
    state.speedTarget = boosted
      ? options.scaredSpeed
      : state.turbo ? options.turboSpeed : options.minSpeed + random() * (options.maxSpeed - options.minSpeed);
  }
}

export function stepMotion(state, area, petSize, now = Date.now(), random = Math.random) {
  const elapsed = Math.min(Math.max((now - state.lastTick) / 1000, 0), 0.05);
  const options = state.options;
  state.lastTick = now;

  if (state.paused || state.dragging) return state;

  state.heading = Math.atan2(state.dy, state.dx);
  const boosted = now < state.boostUntil;
  const frozen = now < state.freezeUntil;

  if (now >= state.nextTurnAt) {
    state.wanderTarget = state.heading + (random() - 0.5) * options.wanderSpread * 2;
    state.nextTurnAt = now + 800 + random() * 2200;
  }

  const wall = wallAvoid(state, area, petSize);
  const baseTurnRate = boosted ? options.scaredTurnRate : options.maxTurnRate;
  let target = state.wanderTarget;
  let turnRate = baseTurnRate;
  if (wall) {
    target = blendHeading(target, wall);
    turnRate = boosted
      ? options.scaredTurnRate
      : options.maxTurnRate + wall.weight * (options.wallTurnRate - options.maxTurnRate);
  }
  const maxTurn = turnRate * (frozen ? 0.3 : 1) * elapsed;
  let steer = clamp(angleDelta(target - state.heading), -maxTurn, maxTurn);
  if (boosted) steer += (random() - 0.5) * 2.4 * elapsed;
  state.heading = angleDelta(state.heading + steer);

  updateSpeed(state, now, random, boosted);
  const targetSpeed = boosted
    ? options.scaredSpeed
    : state.turbo ? options.turboSpeed : frozen ? 0 : state.speedTarget;
  const acceleration = (boosted ? 800 : options.acceleration) * elapsed;
  state.speed = Math.max(state.speed + clamp(targetSpeed - state.speed, -acceleration, acceleration), 0);

  state.dx = Math.cos(state.heading);
  state.dy = Math.sin(state.heading);
  state.x += state.dx * state.speed * elapsed;
  state.y += state.dy * state.speed * elapsed;

  const maxX = area.x + area.width - petSize.width;
  const maxY = area.y + area.height - petSize.height;
  if (state.x <= area.x && state.dx < 0) {
    state.x = area.x;
    state.speed = Math.min(state.speed, 50);
  } else if (state.x >= maxX && state.dx > 0) {
    state.x = maxX;
    state.speed = Math.min(state.speed, 50);
  }
  if (state.y <= area.y && state.dy < 0) {
    state.y = area.y;
    state.speed = Math.min(state.speed, 50);
  } else if (state.y >= maxY && state.dy > 0) {
    state.y = maxY;
    state.speed = Math.min(state.speed, 50);
  }

  state.angle = state.heading * 180 / Math.PI + 90;
  return state;
}

export function scare(state, now = Date.now(), random = Math.random) {
  state.heading = angleDelta(Math.atan2(state.dy, state.dx) + (random() - 0.5) * Math.PI * 1.6);
  state.dx = Math.cos(state.heading);
  state.dy = Math.sin(state.heading);
  state.boostUntil = now + 1400;
  state.nextTurnAt = now + 1600;
  state.wanderTarget = state.heading;
  state.freezeUntil = 0;
  state.speedTarget = state.options.scaredSpeed;
  state.speed = Math.max(state.speed, 160);
  state.paused = false;
  return state;
}

export function advanceGait(state, distance, cycleDistance) {
  state.gaitDistance += Math.max(distance, 0);
  return state.gaitDistance / cycleDistance * Math.PI * 2;
}

export const wanderMotion = {
  create: createMotionState,
  step: stepMotion,
  scare,
  advanceGait
};
