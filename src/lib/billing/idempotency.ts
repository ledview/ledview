function getWebhookIdempotencySet(): Set<string> {
  const g = globalThis as typeof globalThis & { __ledviewWebhookEventIds?: Set<string> };
  if (!g.__ledviewWebhookEventIds) {
    g.__ledviewWebhookEventIds = new Set<string>();
  }
  return g.__ledviewWebhookEventIds;
}

export function hasProcessedWebhookEvent(eventId: string): boolean {
  if (!eventId) return false;
  return getWebhookIdempotencySet().has(eventId);
}

export function markProcessedWebhookEvent(eventId: string): void {
  if (!eventId) return;
  getWebhookIdempotencySet().add(eventId);
}

export function resetWebhookEventsForTests(): void {
  getWebhookIdempotencySet().clear();
}
