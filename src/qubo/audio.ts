let enabled = false;
const activeSfx: HTMLAudioElement[] = [];

function stopSpinSounds() {
  for (const sound of activeSfx) {
    sound.pause();
    sound.currentTime = 0;
  }
  activeSfx.length = 0;
}

function playCubeSpin() {
  if (!enabled) return;
  const sound = new Audio('/qubo/audio/spin.ogg');
  sound.preload = 'auto';
  sound.volume = 0.34;
  sound.playbackRate = 1.08;
  activeSfx.push(sound);
  const release = () => {
    const index = activeSfx.indexOf(sound);
    if (index >= 0) activeSfx.splice(index, 1);
  };
  sound.addEventListener('ended', release, { once: true });
  void sound.play().catch(release);
}

function bindAudioControls() {
  const toggle = document.getElementById('qubo-sound-toggle') as HTMLButtonElement | null;
  if (!toggle) {
    console.error('Qubo spin sound toggle is missing from the page.');
    return;
  }
  const syncToggle = () => {
    toggle.textContent = enabled ? 'Cube spin sound on' : 'Cube spin sound off';
    toggle.setAttribute('aria-pressed', String(enabled));
  };
  try { enabled = localStorage.getItem('qubo.sound.enabled') === '1'; } catch { enabled = false; }
  syncToggle();
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem('qubo.sound.enabled', enabled ? '1' : '0'); } catch { /* storage disabled */ }
    syncToggle();
    if (!enabled) stopSpinSounds();
  });
}

bindAudioControls();

export function initQuboAudio() {
  return {
    spin: playCubeSpin,
    stop: stopSpinSounds,
  };
}
