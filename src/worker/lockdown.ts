/// <reference lib="webworker" />
// Player code runs in a worker. This removes everything that could reach the network,
// stored data or other workers, and must run before any player code does.
const blocked = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'importScripts',
  'indexedDB', 'caches', 'cookieStore', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'RTCPeerConnection', 'postMessage',
];
/** Returns the only way left to talk to the page, for our own code to keep. */
export function lockdown() {
  const post = self.postMessage.bind(self);
  for (const name of blocked) {
    for (let o: object | null = self; o; o = Object.getPrototypeOf(o)) {
      if (Object.prototype.hasOwnProperty.call(o, name)) {
        try {
          Object.defineProperty(o, name, { value: undefined, writable: false, configurable: false });
        } catch {
          // Not configurable in this browser. The page security policy still blocks other sites.
        }
      }
    }
  }
  return post;
}
