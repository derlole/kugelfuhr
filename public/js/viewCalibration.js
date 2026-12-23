const VIEW_SCALE_KEY = 'kugelfuhr-content-scale';
const MIN_VIEW_SCALE = 0.7;
const MAX_VIEW_SCALE = 1.1;
const VIEW_SCALE_STEP = 0.05;

function clampViewScale(value) {
  return Math.min(MAX_VIEW_SCALE, Math.max(MIN_VIEW_SCALE, value));
}

function getStoredViewScale() {
  try {
    const stored = Number.parseFloat(localStorage.getItem(VIEW_SCALE_KEY));
    return clampViewScale(Number.isFinite(stored) ? stored : 1);
  } catch {
    return 1;
  }
}

function setViewScale(value, persist = true) {
  const scale = clampViewScale(Math.round(value * 100) / 100);
  document.documentElement.style.setProperty('--card-content-scale', scale);
  document.documentElement.style.setProperty('--flow-content-scale', scale);
  document.getElementById('viewScaleOutput').textContent = `${Math.round(scale * 100)}%`;
  document.getElementById('decreaseViewScale').disabled = scale <= MIN_VIEW_SCALE;
  document.getElementById('increaseViewScale').disabled = scale >= MAX_VIEW_SCALE;
  if (persist) {
    try {
      localStorage.setItem(VIEW_SCALE_KEY, String(scale));
    } catch {
      console.warn('Ansichtskalierung konnte nicht gespeichert werden.');
    }
  }
  return scale;
}

function initializeViewCalibration() {
  const dialog = document.getElementById('viewCalibrationDialog');
  let scale = setViewScale(getStoredViewScale(), false);

  document.getElementById('viewSettingsButton').addEventListener('click', () => {
    dialog.showModal();
  });
  document.getElementById('closeViewCalibration').addEventListener('click', () => {
    dialog.close();
  });
  document.getElementById('decreaseViewScale').addEventListener('click', () => {
    scale = setViewScale(scale - VIEW_SCALE_STEP);
  });
  document.getElementById('increaseViewScale').addEventListener('click', () => {
    scale = setViewScale(scale + VIEW_SCALE_STEP);
  });
  document.getElementById('resetViewScale').addEventListener('click', () => {
    scale = setViewScale(1);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
}

initializeViewCalibration();
