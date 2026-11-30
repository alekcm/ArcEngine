/**
 * Visual card renderer for Tainted Grail.
 * Renders high-fidelity tabletop card views with original scans.
 */

export function openCardZoom(imgUrl) {
  const modal = document.getElementById('cardZoomModal');
  const img = document.getElementById('zoomCardImg');
  if (modal && img && imgUrl) {
    img.src = imgUrl;
    modal.classList.remove('hidden');
  }
}

export function renderCardHTML(card, isSmall = false) {
  const imageTag = card.image
    ? `<img src="${card.image}" alt="${card.name}" class="card-bg-img" onclick="window.openCardZoom('${card.image}')">`
    : '';

  return `
    <div class="card-render ${isSmall ? 'small' : ''}">
      ${imageTag}
      <div class="card-overlay">
        <div class="card-name">${card.name}</div>
        <div class="card-body-text">${card.text || ''}</div>
      </div>
    </div>
  `;
}

// Attach to window for global click handlers
window.openCardZoom = openCardZoom;
