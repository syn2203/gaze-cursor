export async function startSettingsView(document, invoke, registry) {
  document.title = '桌宠设置';
  document.body.dataset.view = 'settings';
  document.querySelector('#stage').hidden = true;
  document.querySelector('#hole').hidden = true;
  document.querySelector('#pet-menu').hidden = true;

  const settings = document.querySelector('#settings');
  const insectList = settings.querySelector('[data-insect-list]');
  const count = settings.querySelector('[data-pet-count]');
  const countValue = settings.querySelector('[data-pet-count-value]');
  const status = settings.querySelector('[data-settings-status]');
  const current = await invoke('get_pet_settings');

  function selectAnimal(animalId) {
    for (const button of insectList.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.animal === animalId));
    }
  }

  for (const animal of registry.animals.values()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.animal = animal.id;
    button.innerHTML = `<img src="${animal.view.source}" alt=""><span>${animal.view.title.replace('桌宠', '')}</span>`;
    button.addEventListener('click', async () => {
      status.textContent = '正在应用…';
      await invoke('set_pet_animal', { animalId: animal.id });
      selectAnimal(animal.id);
      status.textContent = '已应用到全部桌宠';
    });
    insectList.append(button);
  }

  count.value = current.petCount;
  countValue.textContent = current.petCount;
  count.addEventListener('input', () => {
    countValue.textContent = count.value;
  });
  count.addEventListener('change', async () => {
    status.textContent = '正在应用…';
    const appliedCount = await invoke('set_pet_count', { count: Number(count.value) });
    count.value = appliedCount;
    countValue.textContent = appliedCount;
    status.textContent = '已应用到全部桌宠';
  });

  selectAnimal(current.animalId);
  settings.hidden = false;
}
