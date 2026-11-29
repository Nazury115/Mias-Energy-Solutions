import "server-only";

// The preview runs one server process. Keep a bounded budget without writing a row for every public message.
const store = globalThis as typeof globalThis & {
  miasAssistantTraffic?: { minute: number; total: number; byKey: Map<string, number> };
};

export function claimAssistantMessage(key: string, limit: number) {
  const minute = Math.floor(Date.now() / 60_000);
  if (store.miasAssistantTraffic?.minute !== minute) {
    store.miasAssistantTraffic = { minute, total: 0, byKey: new Map() };
  }
  const traffic = store.miasAssistantTraffic;
  const used = traffic.byKey.get(key) ?? 0;
  if (used >= limit || traffic.total >= 60) return false;
  traffic.byKey.set(key, used + 1);
  traffic.total++;
  return true;
}
