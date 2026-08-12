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
    id: 'decrease-count',
    label: ({ petCount }) => `减少一只（现在 ${petCount} 只）`,
    disabled: ({ petCount }) => petCount <= 1,
    async run({ petCount, setPetCount }) {
      await setPetCount(petCount - 1);
    }
  },
  {
    id: 'increase-count',
    label: ({ petCount }) => `增加一只（现在 ${petCount} 只）`,
    disabled: ({ petCount }) => petCount >= 8,
    async run({ petCount, setPetCount }) {
      await setPetCount(petCount + 1);
    }
  },
  {
    id: 'settings',
    label: '设置…',
    async run({ invoke }) {
      await invoke('open_settings_window');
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
