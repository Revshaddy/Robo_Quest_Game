import { useSyncExternalStore } from 'react';

// Addresses after "#" work from any folder and survive a page refresh.
// Plain names: #start, #world-1, #mission-w1-m1
const read = () => location.hash.slice(1);
export const go = (name: string) => {
  location.hash = name;
};
export const useRoute = () =>
  useSyncExternalStore((l) => {
    addEventListener('hashchange', l);
    return () => removeEventListener('hashchange', l);
  }, read);
