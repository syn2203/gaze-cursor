export function startHoleView(document, invoke, holeId) {
  document.title = `小强洞穴 ${holeId}`;
  document.body.dataset.view = 'hole';
  document.querySelector('#stage').hidden = true;
  document.querySelector('#pet-menu').hidden = true;
  const hole = document.querySelector('#hole');
  hole.hidden = false;
  hole.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    void invoke('start_hole_drag');
  });
}
