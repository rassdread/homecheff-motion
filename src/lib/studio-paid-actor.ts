/**
 * Request-scoped paid actor.
 * Nested live-production calls inherit the authenticated email.
 * A missing actor never opens paid generation.
 */

import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage<{ email: string | null }>();

export function enterPaidActor(email: string | null | undefined): void {
  store.enterWith({ email: email?.trim() ? email.trim() : null });
}

export function currentPaidActorEmail(): string | null {
  return store.getStore()?.email ?? null;
}

export function runWithPaidActor<T>(email: string | null | undefined, fn: () => T): T {
  return store.run({ email: email?.trim() ? email.trim() : null }, fn);
}
