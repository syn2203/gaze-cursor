const DEFAULT_OPTIONS = {
  minInterval: 5000,
  maxInterval: 9000,
  approachSpeed: 160,
  shrinkDistance: 52,
  enterDistance: 5,
  hiddenDuration: 650,
  exitDuration: 900,
  exitSpeed: 105
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function nextTunnelAt(now, random, options) {
  return now + options.minInterval + random() * (options.maxInterval - options.minInterval);
}

function holeTarget(hole, petSize) {
  return {
    x: hole.x + hole.width / 2 - petSize.width / 2,
    y: hole.y + hole.height / 2 - petSize.height / 2
  };
}

function moveToward(motion, target, speed, now) {
  const elapsed = Math.min(Math.max((now - motion.lastTick) / 1000, 0), 0.05);
  motion.lastTick = now;
  if (motion.paused || motion.dragging) return 0;

  const dx = target.x - motion.x;
  const dy = target.y - motion.y;
  const remaining = Math.hypot(dx, dy);
  if (remaining === 0) return 0;
  const distance = Math.min(speed * elapsed, remaining);
  motion.heading = Math.atan2(dy, dx);
  motion.dx = Math.cos(motion.heading);
  motion.dy = Math.sin(motion.heading);
  motion.angle = motion.heading * 180 / Math.PI + 90;
  motion.x += motion.dx * distance;
  motion.y += motion.dy * distance;
  return distance;
}

function moveForward(motion, speed, now) {
  const previousX = motion.x;
  const previousY = motion.y;
  const elapsed = Math.min(Math.max((now - motion.lastTick) / 1000, 0), 0.05);
  motion.lastTick = now;
  if (!motion.paused && !motion.dragging) {
    motion.x += motion.dx * speed * elapsed;
    motion.y += motion.dy * speed * elapsed;
  }
  return Math.hypot(motion.x - previousX, motion.y - previousY);
}

function chooseTunnel(state, now, random) {
  const entranceIndex = Math.min(Math.floor(random() * state.holes.length), state.holes.length - 1);
  const exitOffset = 1 + Math.min(
    Math.floor(random() * (state.holes.length - 1)),
    state.holes.length - 2
  );
  state.entrance = state.holes[entranceIndex];
  state.exit = state.holes[(entranceIndex + exitOffset) % state.holes.length];
  state.mode = 'entering';
  state.phaseStartedAt = now;
}

function frame(overrides = {}) {
  return { controlsMotion: true, distance: 0, scale: 1, opacity: 1, active: true, ...overrides };
}

export async function createTunnelState({ invoke, now, random, options = {} }) {
  const resolvedOptions = { ...DEFAULT_OPTIONS, ...options };
  return {
    mode: 'wandering',
    holes: await invoke('get_holes'),
    entrance: null,
    exit: null,
    phaseStartedAt: 0,
    nextTunnelAt: nextTunnelAt(now, random, resolvedOptions),
    options: resolvedOptions
  };
}

export async function refreshTunnelState(state, { invoke }) {
  const holes = await invoke('get_holes');
  state.holes = holes;
  if (state.entrance) {
    state.entrance = holes.find((hole) => hole.id === state.entrance.id) ?? state.entrance;
  }
  if (state.exit) state.exit = holes.find((hole) => hole.id === state.exit.id) ?? state.exit;
}

export function stepTunnelScene(state, { motion, petSize, now, random }) {
  const options = state.options;
  if (state.holes.length < 2) return { controlsMotion: false, active: false };

  if (state.mode === 'wandering') {
    if (now < state.nextTunnelAt || motion.paused || motion.dragging) {
      return { controlsMotion: false, active: false };
    }
    chooseTunnel(state, now, random);
  }

  if (state.mode === 'entering') {
    const target = holeTarget(state.entrance, petSize);
    const distance = moveToward(motion, target, options.approachSpeed, now);
    const remaining = Math.hypot(target.x - motion.x, target.y - motion.y);
    const proximity = clamp(1 - remaining / options.shrinkDistance, 0, 1);
    const progress = proximity * proximity * (3 - 2 * proximity);
    if (remaining <= options.enterDistance) {
      motion.x = target.x;
      motion.y = target.y;
      state.mode = 'hidden';
      state.phaseStartedAt = now;
      return frame({ distance, scale: 0.05, opacity: 0 });
    }
    return frame({
      distance,
      scale: 1 - progress * 0.9,
      opacity: 1 - clamp((progress - 0.6) / 0.4, 0, 1)
    });
  }

  if (state.mode === 'hidden') {
    motion.lastTick = now;
    if (now - state.phaseStartedAt < options.hiddenDuration) {
      return frame({ scale: 0.05, opacity: 0 });
    }
    const target = holeTarget(state.exit, petSize);
    motion.x = target.x;
    motion.y = target.y;
    motion.heading = random() * Math.PI * 2;
    motion.dx = Math.cos(motion.heading);
    motion.dy = Math.sin(motion.heading);
    motion.angle = motion.heading * 180 / Math.PI + 90;
    state.mode = 'exiting';
    state.phaseStartedAt = now;
    return frame({ scale: 0.05, opacity: 0 });
  }

  const progress = clamp((now - state.phaseStartedAt) / options.exitDuration, 0, 1);
  const distance = moveForward(motion, options.exitSpeed, now);
  if (progress >= 1) {
    state.mode = 'wandering';
    state.nextTunnelAt = nextTunnelAt(now, random, options);
    motion.wanderTarget = motion.heading;
    motion.nextTurnAt = now + 1000;
    motion.speed = motion.options.normalSpeed;
    motion.speedTarget = motion.options.normalSpeed;
    return { controlsMotion: true, distance, scale: 1, opacity: 1, active: false };
  }
  const reveal = 1 - Math.pow(1 - progress, 3);
  return frame({ distance, scale: 0.05 + reveal * 0.95, opacity: clamp(progress * 3, 0, 1) });
}

export const tunnelScene = {
  create: createTunnelState,
  step: stepTunnelScene,
  refresh: refreshTunnelState
};
