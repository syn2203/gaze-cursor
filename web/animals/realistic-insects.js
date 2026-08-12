const interactions = {
  click: 'scare',
  menu: ['settings', null, 'pause', 'turbo', null, 'decrease-count', 'increase-count', null, 'reset', null, 'quit']
};

const scene = {
  type: 'tunnels',
  refreshInterval: 500,
  options: { minInterval: 4500, maxInterval: 8500, approachSpeed: 165, hiddenDuration: 600, exitDuration: 850 }
};

function createInsect({ id, name, source, bubble, gaitCycleDistance, motion, deformation }) {
  return {
    id,
    view: {
      title: `${name}桌宠`,
      stageLabel: `${name}桌面宠物`,
      alt: `一只会爬行的写实${name}桌宠`,
      className: `insect ${id}`,
      source,
      bubble
    },
    renderer: {
      type: 'insect-mesh',
      options: { maxSize: 280, mesh: { columns: 48, rows: 64 }, deformation }
    },
    motion: { type: 'wander', gaitCycleDistance, options: motion },
    scene,
    interactions
  };
}

const commonBody = { sway: 0.04, speed: 0.5 };

export const ant = createInsect({
  id: 'ant',
  name: '黑蚂蚁',
  source: 'assets/ant.png',
  bubble: '冲！',
  gaitCycleDistance: 42,
  motion: { normalSpeed: 125, minSpeed: 70, maxSpeed: 165, turboSpeed: 230 },
  deformation: {
    body: commonBody,
    outward: [0.10, 0.34],
    legPivotX: [0.48, 0.52],
    legs: [
      { pivotY: 0.36, center: 0.34, radius: 0.15, amplitude: 0.24, phase: 0 },
      { pivotY: 0.52, center: 0.52, radius: 0.13, amplitude: 0.27, phase: Math.PI * 2 / 3 },
      { pivotY: 0.65, center: 0.72, radius: 0.18, amplitude: 0.23, phase: Math.PI * 4 / 3 }
    ],
    antenna: { pivotX: [0.48, 0.52], pivotY: 0.24, startY: 0.05, endY: 0.28, amplitude: 0.12, speed: 0.65, sidePhase: 0.9 }
  }
});

export const rhinocerosBeetle = createInsect({
  id: 'rhinoceros-beetle',
  name: '独角仙',
  source: 'assets/rhinoceros-beetle.png',
  bubble: '嘿咻！',
  gaitCycleDistance: 76,
  motion: { normalSpeed: 58, minSpeed: 32, maxSpeed: 82, turboSpeed: 140 },
  deformation: {
    body: { sway: 0.025, speed: 0.45 },
    outward: [0.16, 0.38],
    legPivotX: [0.47, 0.53],
    legs: [
      { pivotY: 0.35, center: 0.31, radius: 0.15, amplitude: 0.17, phase: 0 },
      { pivotY: 0.54, center: 0.54, radius: 0.13, amplitude: 0.19, phase: Math.PI * 2 / 3 },
      { pivotY: 0.68, center: 0.76, radius: 0.17, amplitude: 0.16, phase: Math.PI * 4 / 3 }
    ],
    antenna: { pivotX: [0.48, 0.52], pivotY: 0.28, startY: 0.20, endY: 0.32, amplitude: 0.04, speed: 0.5, sidePhase: 0.8 }
  }
});

export const cricket = createInsect({
  id: 'cricket',
  name: '蟋蟀',
  source: 'assets/cricket.png',
  bubble: '唧！',
  gaitCycleDistance: 54,
  motion: { normalSpeed: 105, minSpeed: 55, maxSpeed: 145, turboSpeed: 220 },
  deformation: {
    body: commonBody,
    outward: [0.11, 0.36],
    legPivotX: [0.48, 0.52],
    legs: [
      { pivotY: 0.34, center: 0.34, radius: 0.13, amplitude: 0.20, phase: 0 },
      { pivotY: 0.50, center: 0.50, radius: 0.13, amplitude: 0.22, phase: Math.PI * 2 / 3 },
      { pivotY: 0.61, center: 0.73, radius: 0.24, amplitude: 0.27, phase: Math.PI * 4 / 3 }
    ],
    antenna: { pivotX: [0.49, 0.51], pivotY: 0.25, startY: 0.04, endY: 0.29, amplitude: 0.11, speed: 0.7, sidePhase: 0.9 }
  }
});

export const ladybug = createInsect({
  id: 'ladybug',
  name: '七星瓢虫',
  source: 'assets/ladybug.png',
  bubble: '飞呀！',
  gaitCycleDistance: 48,
  motion: { normalSpeed: 78, minSpeed: 42, maxSpeed: 115, turboSpeed: 175 },
  deformation: {
    body: { sway: 0.02, speed: 0.5 },
    outward: [0.17, 0.40],
    legPivotX: [0.47, 0.53],
    legs: [
      { pivotY: 0.35, center: 0.31, radius: 0.14, amplitude: 0.18, phase: 0 },
      { pivotY: 0.53, center: 0.52, radius: 0.13, amplitude: 0.20, phase: Math.PI * 2 / 3 },
      { pivotY: 0.68, center: 0.73, radius: 0.17, amplitude: 0.17, phase: Math.PI * 4 / 3 }
    ],
    antenna: { pivotX: [0.48, 0.52], pivotY: 0.25, startY: 0.16, endY: 0.29, amplitude: 0.07, speed: 0.6, sidePhase: 0.8 }
  }
});

export const spider = createInsect({
  id: 'spider',
  name: '狼蛛',
  source: 'assets/spider.png',
  bubble: '嗖！',
  gaitCycleDistance: 58,
  motion: { normalSpeed: 92, minSpeed: 48, maxSpeed: 135, turboSpeed: 205 },
  deformation: {
    body: { sway: 0.025, speed: 0.55 },
    outward: [0.08, 0.28],
    legPivotX: [0.48, 0.52],
    legs: [
      { pivotY: 0.35, center: 0.22, radius: 0.18, amplitude: 0.17, phase: 0 },
      { pivotY: 0.43, center: 0.38, radius: 0.16, amplitude: 0.19, phase: Math.PI / 2 },
      { pivotY: 0.55, center: 0.57, radius: 0.16, amplitude: 0.18, phase: Math.PI },
      { pivotY: 0.62, center: 0.75, radius: 0.20, amplitude: 0.20, phase: Math.PI * 3 / 2 }
    ],
    antenna: { pivotX: [0.48, 0.52], pivotY: 0.30, startY: 0.20, endY: 0.32, amplitude: 0, speed: 0.5, sidePhase: 0 }
  }
});

export const realisticInsects = [ant, rhinocerosBeetle, cricket, ladybug, spider];
