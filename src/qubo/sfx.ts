const activeSounds: HTMLAudioElement[] = [];

function playSfx(path: string, volume: number, rate = 1) {
  const audio = new Audio(path);
  audio.preload = 'auto';
  audio.volume = volume;
  audio.playbackRate = rate;
  activeSounds.push(audio);
  audio.addEventListener('ended', () => {
    const index = activeSounds.indexOf(audio);
    if (index >= 0) activeSounds.splice(index, 1);
  }, { once: true });
  void audio.play().catch(() => {
    const index = activeSounds.indexOf(audio);
    if (index >= 0) activeSounds.splice(index, 1);
  });
}

export function playCubeSpin() {
  playSfx('/qubo/audio/spin.ogg', .34, 1.08);
}

export function playCubeHit() {
  playSfx('/qubo/audio/wood-2.ogg', .07, .9);
}
