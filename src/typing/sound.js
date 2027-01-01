import { getTypingSettings } from './settings.mjs';

let context = null, noise = null;

// A short, soft tap: filtered noise with a very quick decay.
export function playKeySound(volume = getTypingSettings().volume) {
  if (!volume) return;
  try {
    context ||= new AudioContext();
    if (context.state === 'suspended') context.resume();
    if (!noise) {
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .04), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    }
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain(), now = context.currentTime;
    source.buffer = noise;
    source.playbackRate.value = .92 + Math.random() * .16;
    filter.type = 'bandpass'; filter.frequency.value = 1800; filter.Q.value = .8;
    gain.gain.setValueAtTime((volume / 100) ** 2 * .6, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + .04);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(now);
  } catch {} // Sound is decoration; writing must never depend on an audio device.
}

// IME input reports key "Process", so the physical key decides what counts as typing.
const typingCodes = /^(Key|Digit|Numpad\d|Space$|Enter$|NumpadEnter$|Backspace$|Delete$|Minus$|Equal$|Bracket|Semicolon$|Quote$|Comma$|Period$|Slash$|Backslash$|Backquote$|Intl)/;
export const isTypingKey = event => !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && typingCodes.test(event.code);
