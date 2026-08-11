export const cockroach = {
  id: 'cockroach',
  view: {
    title: '小强桌宠',
    stageLabel: '小强桌面宠物',
    alt: '一只会爬行的蟑螂桌宠',
    className: 'cockroach',
    source: 'assets/cockroach-sprite.png',
    bubble: '吓！'
  },
  renderer: {
    type: 'video',
    options: {
      maxSize: 560,
      clips: {
        walk: 'assets/clips/walk.mp4',
        idle: 'assets/clips/idle.mp4',
        scare: 'assets/clips/scare.mp4'
      },
      key: {
        sensitivity: 0.14,
        smooth: 0.07,
        despill: 0.5
      }
    }
  },
  motion: {
    type: 'wander',
    gaitCycleDistance: 58,
    options: {}
  },
  interactions: {
    click: 'scare',
    menu: ['pause', 'turbo', null, 'reset', null, 'quit']
  }
};
