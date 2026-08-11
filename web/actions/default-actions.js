export const defaultActions = [
  {
    id: 'scare',
    label: '吓它一下',
    run({ motion, motionStrategy }) {
      motionStrategy.scare(motion);
    }
  },
  {
    id: 'pause',
    label: ({ motion }) => motion.paused ? '继续爬行' : '原地待着',
    run({ motion }) {
      motion.paused = !motion.paused;
    }
  },
  {
    id: 'turbo',
    label: '飞毛腿模式',
    pressed: ({ motion }) => motion.turbo,
    run({ motion }) {
      motion.turbo = !motion.turbo;
      motion.paused = false;
    }
  },
  {
    id: 'reset',
    label: '回到右下角',
    async run({ resetWindow }) {
      await resetWindow();
    }
  },
  {
    id: 'quit',
    label: '赶走它',
    className: 'danger',
    async run({ invoke }) {
      await invoke('quit_app');
    }
  }
];
