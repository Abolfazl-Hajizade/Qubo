import musicTracks from 'virtual:qubo-music-files';

// Keep only one background music element alive at a time. Tracks are selected on demand,
// and the browser fetches only the current track when play() is called.
let enabled = false;
let music: HTMLAudioElement | null = null;
let lastTrack: string | null = null;
const failedTracks = new Set<string>();
const activeSfx: HTMLAudioElement[] = [];

function releaseMusic(player: HTMLAudioElement) {
  if (music !== player) return;
  music = null;
  player.pause();
  player.removeAttribute('src');
  player.load(); // Release the media resource and its decoded buffers.
}

function chooseNextTrack(): string | null {
  const available = musicTracks.filter((track) => !failedTracks.has(track));
  if (!available.length) return null;
  const withoutRepeat = available.filter((track) => track !== lastTrack);
  const choices = withoutRepeat.length ? withoutRepeat : available;
  const selected = choices[Math.floor(Math.random() * choices.length)];
  lastTrack = selected;
  return selected;
}

function playNextTrack() {
  if (!enabled || music) return;
  const track = chooseNextTrack();
  if (!track) return;

  const player = new Audio();
  music = player;
  player.preload = 'none';
  player.volume = 0.12;
  player.addEventListener('ended', () => {
    releaseMusic(player);
    playNextTrack();
  }, { once: true });
  player.addEventListener('error', () => {
    failedTracks.add(track);
    releaseMusic(player);
    playNextTrack();
  }, { once: true });
  player.src = track;
  void player.play().catch(() => {
    // Keep the selected element so a later user gesture can retry playback.
  });
}

function startMusic() {
  if (!enabled) return;
  if (music) {
    if (music.paused) void music.play().catch(() => { /* browser may require another user gesture */ });
    return;
  }
  playNextTrack();
}

function stopMusic() {
  if (music) releaseMusic(music);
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
