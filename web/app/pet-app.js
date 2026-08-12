import { resolveAnimal } from '../core/registry.js';

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function screenPoint(event) {
  return { x: event.screenX, y: event.screenY };
}

export class PetApp {
  constructor({ animalId, document, invoke, registry }) {
    this.document = document;
    this.invoke = invoke;
    this.registry = registry;
    const resolved = resolveAnimal(registry, animalId);
    this.animal = resolved.animal;
    this.motionStrategy = resolved.motion;
    this.rendererFactory = resolved.renderer;
    this.sceneStrategy = resolved.scene;

    this.stage = document.querySelector('#stage');
    this.pet = document.querySelector('#pet');
    this.bubble = document.querySelector('#bubble');
    this.menu = document.querySelector('#pet-menu');
    this.movingWindow = false;
    this.petCount = 1;
  }

  async start() {
    this.configureView();
    this.buildMenu();
    await Promise.all([this.refreshBounds(), this.refreshPetCount()]);
    if (this.sceneStrategy) {
      this.scene = await this.sceneStrategy.create({
        invoke: this.invoke,
        now: Date.now(),
        random: Math.random,
        options: this.animal.scene.options
      });
      if (this.sceneStrategy.refresh) {
        this.sceneTimer = setInterval(() => {
          void this.sceneStrategy.refresh(this.scene, { invoke: this.invoke })
            .catch((error) => console.error('Failed to refresh the pet scene.', error));
        }, this.animal.scene.refreshInterval ?? 1000);
      }
    }
    this.renderer = this.rendererFactory(this.pet, {
      ...this.animal.renderer.options,
      source: this.animal.view.source
    });
    this.bindEvents();
    this.tickTimer = setInterval(() => this.tick(), 33);
    this.boundsTimer = setInterval(() => void this.refreshBounds(), 2500);
  }

  configureView() {
    const view = this.animal.view;
    this.document.title = view.title;
    this.document.body.dataset.pet = this.animal.id;
    this.stage.setAttribute('aria-label', view.stageLabel);
    this.pet.className = `pet ${view.className}`;
    this.pet.dataset.source = view.source;
    this.pet.setAttribute('aria-label', view.alt);
    this.bubble.textContent = view.bubble;
  }

  buildMenu() {
    this.menu.replaceChildren();
    for (const item of this.animal.interactions.menu) {
      if (!item) {
        this.menu.append(this.document.createElement('hr'));
        continue;
      }
      const action = this.registry.actions.get(item);
      const button = this.document.createElement('button');
      button.type = 'button';
      button.dataset.action = action.id;
      if (action.className) button.className = action.className;
      this.menu.append(button);
    }
  }

  bindEvents() {
    this.stage.addEventListener('pointerdown', (event) => this.startDrag(event));
    this.stage.addEventListener('pointermove', (event) => this.drag(event));
    this.stage.addEventListener('pointerup', (event) => this.finishDrag(event));
    this.stage.addEventListener('contextmenu', (event) => void this.showMenu(event));
    this.menu.addEventListener('click', (event) => {
      const button = event.target.closest?.('button[data-action]');
      if (button) void this.runAction(button.dataset.action);
    });
    this.document.addEventListener('pointerdown', (event) => {
      if (!this.menu.hidden && !this.menu.contains(event.target)) this.hideMenu();
    });
  }

  async refreshBounds() {
    this.bounds = await this.invoke('get_window_bounds');
    if (!this.motion) {
      this.motion = this.motionStrategy.create(
        this.bounds.x,
        this.bounds.y,
        Date.now(),
        Math.random,
        this.animal.motion.options
      );
    }
  }

  async refreshPetCount() {
    this.petCount = await this.invoke('get_pet_count');
  }

  async setPetCount(count) {
    this.petCount = await this.invoke('set_pet_count', { count });
  }

  async moveWindow() {
    if (this.movingWindow) return;
    this.movingWindow = true;
    try {
      await this.invoke('move_pet_window', { x: this.motion.x, y: this.motion.y });
    } finally {
      this.movingWindow = false;
    }
  }

  async resetWindow() {
    this.bounds = await this.invoke('reset_pet_window');
    this.motion.x = this.bounds.x;
    this.motion.y = this.bounds.y;
    this.motion.paused = false;
  }

  actionContext() {
    return {
      invoke: this.invoke,
      motion: this.motion,
      motionStrategy: this.motionStrategy,
      petCount: this.petCount,
      setPetCount: (count) => this.setPetCount(count),
      resetWindow: () => this.resetWindow()
    };
  }

  async runAction(actionId) {
    const action = this.registry.actions.get(actionId);
    await action.run(this.actionContext());
    this.renderMenu();
    this.hideMenu();
  }

  renderMenu() {
    const context = this.actionContext();
    for (const button of this.menu.querySelectorAll('button[data-action]')) {
      const action = this.registry.actions.get(button.dataset.action);
      button.textContent = typeof action.label === 'function' ? action.label(context) : action.label;
      button.disabled = typeof action.disabled === 'function'
        ? action.disabled(context)
        : Boolean(action.disabled);
      if (action.pressed) button.setAttribute('aria-pressed', String(action.pressed(context)));
      else button.removeAttribute('aria-pressed');
    }
  }

  async showMenu(event) {
    event.preventDefault();
    this.motion.paused = true;
    await this.refreshPetCount();
    this.renderMenu();
    this.menu.hidden = false;
    this.menu.style.left = `${clamp(event.clientX, 8, innerWidth - 166)}px`;
    this.menu.style.top = `${clamp(event.clientY, 8, innerHeight - this.menu.offsetHeight - 8)}px`;
  }

  hideMenu() {
    this.menu.hidden = true;
  }

  startDrag(event) {
    if (event.button !== 0 || !this.menu.hidden) return;
    const point = screenPoint(event);
    this.dragState = {
      startX: point.x,
      startY: point.y,
      offsetX: point.x - this.motion.x,
      offsetY: point.y - this.motion.y,
      moved: false
    };
    this.motion.dragging = true;
    this.stage.setPointerCapture(event.pointerId);
  }

  drag(event) {
    if (!this.dragState) return;
    const point = screenPoint(event);
    if (Math.hypot(point.x - this.dragState.startX, point.y - this.dragState.startY) > 4) {
      this.dragState.moved = true;
    }
    const maxX = this.bounds.area.x + this.bounds.area.width - this.bounds.petSize.width;
    const maxY = this.bounds.area.y + this.bounds.area.height - this.bounds.petSize.height;
    this.motion.x = clamp(point.x - this.dragState.offsetX, this.bounds.area.x, maxX);
    this.motion.y = clamp(point.y - this.dragState.offsetY, this.bounds.area.y, maxY);
    void this.moveWindow();
  }

  finishDrag(event) {
    if (!this.dragState) return;
    const wasClick = !this.dragState.moved;
    this.dragState = null;
    this.motion.dragging = false;
    this.stage.releasePointerCapture(event.pointerId);
    if (wasClick && this.animal.interactions.click) {
      void this.runAction(this.animal.interactions.click);
    }
  }

  tick() {
    const now = Date.now();
    const previousX = this.motion.x;
    const previousY = this.motion.y;
    const sceneFrame = this.sceneStrategy?.step(this.scene, {
      motion: this.motion,
      area: this.bounds.area,
      petSize: this.bounds.petSize,
      now,
      random: Math.random
    });
    if (!sceneFrame?.controlsMotion) {
      this.motionStrategy.step(this.motion, this.bounds.area, this.bounds.petSize, now);
    }
    const distance = sceneFrame?.controlsMotion
      ? sceneFrame.distance
      : Math.hypot(this.motion.x - previousX, this.motion.y - previousY);
    const phase = this.motionStrategy.advanceGait(
      this.motion,
      distance,
      this.animal.motion.gaitCycleDistance
    );
    this.renderer.setPhase(phase);
    this.pet.style.setProperty('--heading', `${this.motion.angle}deg`);
    this.pet.style.setProperty('--scene-scale', sceneFrame?.scale ?? 1);
    this.pet.style.setProperty('--scene-opacity', sceneFrame?.opacity ?? 1);
    this.document.body.classList.toggle('tunneling', Boolean(sceneFrame?.active));
    this.document.body.classList.toggle('scared', this.motion.boostUntil > now);
    if (!this.motion.paused && !this.motion.dragging) void this.moveWindow();
  }
}
