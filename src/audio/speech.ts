import { useSyncExternalStore } from 'react';
import { language } from '../i18n';
import { getSaved } from '../store/progress';

// Only voices installed on the device are used. Others may send text to another company.
const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
let voice: SpeechSynthesisVoice | null = null;
const listeners = new Set<() => void>();

function choose() {
  const local = (synth?.getVoices() ?? []).filter((v) => v.localService && v.lang.toLowerCase().startsWith(language));
  voice = local.find((v) => v.default) ?? local.find((v) => /en[-_]US/i.test(v.lang)) ?? local[0] ?? null;
  listeners.forEach((l) => l());
}
choose();
synth?.addEventListener?.('voiceschanged', choose);

export const hasVoice = () => voice !== null;
export const useHasVoice = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, hasVoice);

export function hush() {
  synth?.cancel();
}

/** Reads text aloud. `force` is for the read-aloud button, which works even when automatic voice is off. */
export function speak(text: string, force = false) {
  if (!synth || !voice || (!force && !getSaved().settings.voice)) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.9;
  u.pitch = 1.1;
  synth.speak(u);
}
