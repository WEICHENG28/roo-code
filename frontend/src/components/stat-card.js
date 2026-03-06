export function renderStatCards(container, cards) {
  container.innerHTML = '';

  cards.forEach((card) => {
    const cardEl = document.createElement('article');
    cardEl.className = 'stat-card';

    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = card.label;

    const value = document.createElement('div');
    value.className = 'value';
    value.textContent = card.value;

    cardEl.appendChild(label);
    cardEl.appendChild(value);
    container.appendChild(cardEl);
  });
}

