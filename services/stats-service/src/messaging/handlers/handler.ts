import { EntityManager } from 'typeorm';
import { parseEvent } from '../events.js';

/** checks the message, then returns the work to do inside the transaction */
export type EventHandler = (raw: unknown) => { eventId: string; apply: (m: EntityManager) => Promise<void> };

export function on<T extends { eventId: string }>(
  type: new () => T,
  apply: (m: EntityManager, event: T) => Promise<void>,
): EventHandler {
  return (raw) => {
    const event = parseEvent(type, raw);
    return { eventId: event.eventId, apply: (m) => apply(m, event) };
  };
}
