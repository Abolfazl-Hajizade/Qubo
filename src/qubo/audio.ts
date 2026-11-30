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
    toggle.innerHTML = enabled
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4z"/><path d="m17 9 5 6m0-6-5 6"/></svg>';
    toggle.setAttribute('aria-label', enabled ? 'Turn cube spin sound off' : 'Turn cube spin sound on');
    toggle.setAttribute('title', enabled ? 'Cube spin sound on' : 'Cube spin sound off');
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
