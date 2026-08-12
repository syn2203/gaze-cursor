export const cockroach = {
  id: 'cockroach',
  view: {
    title: '小强桌宠',
    stageLabel: '小强桌面宠物',
    alt: '一只会爬行的蟑螂桌宠',
    className: 'insect cockroach',
    source: 'assets/cockroach-sprite.png',
    bubble: '吓！'
  },
  renderer: {
    type: 'insect-mesh',
    options: {
      maxSize: 280,
      mesh: { columns: 48, rows: 64 },
      deformation: {
        body: { sway: 0.055, speed: 0.5 },
        outward: [0.13, 0.38],
        legPivotX: [0.48, 0.52],
        legs: [
          { pivotY: 0.39, center: 0.39, radius: 0.13, amplitude: 0.220, phase: 0 },
          { pivotY: 0.54, center: 0.54, radius: 0.12, amplitude: 0.250, phase: Math.PI * 2 / 3 },
          { pivotY: 0.69, center: 0.72, radius: 0.17, amplitude: 0.205, phase: Math.PI * 4 / 3 }
        ],
        antenna: {
          pivotX: [0.49, 0.51],
          pivotY: 0.29,
          startY: 0.20,
          endY: 0.32,
          amplitude: 0.140,
          speed: 0.55,
          sidePhase: 0.85
        }
      }
    }
  },
  motion: {
    type: 'wander',
    gaitCycleDistance: 58,
    options: {}
  },
  scene: {
    type: 'tunnels',
    refreshInterval: 500,
    options: {
      minInterval: 4500,
      maxInterval: 8500,
      approachSpeed: 165,
      hiddenDuration: 600,
      exitDuration: 850
    }
  },
  interactions: {
    click: 'scare',
    menu: ['settings', null, 'pause', 'turbo', null, 'decrease-count', 'increase-count', null, 'reset', null, 'quit']
  }
};
