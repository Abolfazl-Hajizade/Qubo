// Qubo audio: one gentle, continuous background track plus the cube-spin effect.
let enabled = false;
let music: HTMLAudioElement | null = null;
const activeSfx: HTMLAudioElement[] = [];

function startMusic() {
  if (!enabled) return;
  if (!music) {
    music = new Audio('/qubo/audio/02_quiet_library_loop.ogg');
    music.loop = true;
    music.preload = 'auto';
    music.volume = 0.12;
    music.addEventListener('error', () => { music = null; }, { once: true });
  }
  if (music.paused) void music.play().catch(() => { /* browser may require another user gesture */ });
}
function stopMusic() {
  if (!music) return;
  music.pause();
  music.currentTime = 0;
}
function stopAllAudio() {
  stopMusic();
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
  sound.addEventListener('ended', () => {
    const index = activeSfx.indexOf(sound);
    if (index >= 0) activeSfx.splice(index, 1);
  }, { once: true });
  void sound.play().catch(() => {
    const index = activeSfx.indexOf(sound);
    if (index >= 0) activeSfx.splice(index, 1);
  });
}

function bindAudioControls() {
  const toggle = document.getElementById('qubo-sound-toggle') as HTMLButtonElement | null;
  if (!toggle) {
    console.error('Qubo sound toggle is missing from the page.');
    return;
  }
  const syncToggle = () => {
    toggle.textContent = enabled ? '♫ Sound on' : '♫ Sound off';
    toggle.setAttribute('aria-pressed', String(enabled));
  };
  try { enabled = localStorage.getItem('qubo.sound.enabled') === '1'; } catch { enabled = false; }
  syncToggle();
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem('qubo.sound.enabled', enabled ? '1' : '0'); } catch { /* storage disabled */ }
    syncToggle();
    if (enabled && document.getElementById('game')?.hidden === false) startMusic();
    else if (!enabled) stopAllAudio();
  });
}

bindAudioControls();

export function initQuboAudio() {
  return {
    stage: (_index: number) => startMusic(),
    spin: playCubeSpin,
    impact: () => { /* cube-hit sound intentionally disabled */ },
    stop: stopAllAudio,
  };
}
