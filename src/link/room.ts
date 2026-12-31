import { type GameMessage, type Message, readMessage } from './messages';

/** The way to one other computer. `fast` messages may get lost, all others arrive one after the other. */
export interface Wire {
  send(data: unknown, fast: boolean): void;
  close(): void;
  onData: (data: unknown) => void;
  onClose: () => void;
}
/** Everybody together. */
export const MOST_PLAYERS = 4;
/** The computer that has opened the room. */
export const REFEREE = 0;
/** Seconds without a word after which somebody is gone: a computer fell asleep, or left the network. */
const SILENT = 8;
/** What is worthless a moment later. */
const FAST = new Set<Message['kind']>(['car', 'world', 'police']);

/** Why somebody is not in the room (any more). */
export type Goodbye = 'full' | 'version' | 'closed';

interface Guest {
  wire: Wire;
  /** Undefined until it has said hello. */
  id?: number;
  heard: number;
}

/**
 * Who plays together, and who hears what. Everybody is connected to the referee only, who passes on what is for the others:
 * three wires instead of six, and one computer that knows who is there. No browser and no network in here, so all of it can be tested.
 */
export class Room {
  /** The own number: 0 is the referee, and a guest gets one when it is let in. */
  me = REFEREE;
  /** False for a guest who has not been let in yet. */
  open: boolean;
  private readonly guests: Guest[] = [];
  private toReferee?: Guest;
  private readonly there = new Set<number>();

  onMessage: (from: number, message: GameMessage) => void = () => {};
  onJoined: (who: number) => void = () => {};
  onLeft: (who: number) => void = () => {};
  /** A guest is in. */
  onOpen: () => void = () => {};
  /** A guest is out. `version` is what the referee plays. */
  onEnd: (why: Goodbye, version?: string) => void = () => {};

  /** With a wire to the referee it is the room of a guest, without one the caller is the referee. */
  constructor(
    private readonly version: string,
    private readonly now: () => number,
    toReferee?: Wire,
  ) {
    this.open = !toReferee;
    if (!toReferee) return;
    const guest = { wire: toReferee, heard: now() };
    this.toReferee = guest;
    toReferee.onData = (data) => this.fromReferee(guest, data);
    toReferee.onClose = () => this.end('closed');
    toReferee.send({ kind: 'hello', version }, false);
  }

  get isReferee() {
    return !this.toReferee;
  }
  /** Everybody else, in the order of their numbers. */
  get others(): number[] {
    return [...this.there].sort((a, b) => a - b);
  }

  // ---- The side of the referee ------------------------------------------------------------------

  /** Somebody knocks. */
  accept(wire: Wire) {
    const guest: Guest = { wire, heard: this.now() };
    this.guests.push(guest);
    wire.onData = (data) => this.fromGuest(guest, data);
    wire.onClose = () => this.drop(guest);
  }
  private fromGuest(guest: Guest, data: unknown) {
    if (!this.guests.includes(guest)) return;
    // A guest cannot speak for somebody else: who it is, is known by the wire.
    const message = readMessage((data as { m?: unknown } | null)?.m ?? data);
    if (!message) return;
    guest.heard = this.now();
    if (guest.id === undefined) {
      if (message.kind === 'hello') this.letIn(guest, message.version);
      return;
    }
    switch (message.kind) {
      case 'bye':
        this.drop(guest);
        break;
      case 'car':
      case 'world':
      case 'police':
        for (const g of this.guests) if (g !== guest && g.id !== undefined) this.pass(g, guest.id, message);
        this.onMessage(guest.id, message);
        break;
      case 'push':
      case 'hit': {
        const { to } = message;
        if (to === this.me) this.onMessage(guest.id, message);
        else {
          const other = this.guests.find((g) => g.id === to);
          if (other) this.pass(other, guest.id, message);
        }
        break;
      }
      case 'wish':
        this.onMessage(guest.id, message);
    }
    // Everything else only a referee may say.
  }
  private letIn(guest: Guest, version: string) {
    const free = [1, 2, 3, 4, 5, 6, 7].slice(0, MOST_PLAYERS - 1).find((id) => !this.there.has(id));
    if (version !== this.version || free === undefined) {
      guest.wire.send({ kind: 'no', why: version !== this.version ? 'version' : 'full', version: this.version }, false);
      this.guests.splice(this.guests.indexOf(guest), 1);
      // It closes the wire when it has read that. Whoever does not is no guest and is not heard.
      return;
    }
    guest.wire.send({ kind: 'welcome', you: free, others: [this.me, ...this.others] }, false);
    for (const g of this.guests) if (g.id !== undefined) g.wire.send({ kind: 'joined', who: free }, false);
    guest.id = free;
    this.there.add(free);
    this.onJoined(free);
  }
  private drop(guest: Guest) {
    const at = this.guests.indexOf(guest);
    if (at < 0) return;
    this.guests.splice(at, 1);
    guest.wire.close();
    if (guest.id === undefined) return;
    this.there.delete(guest.id);
    for (const g of this.guests) if (g.id !== undefined) g.wire.send({ kind: 'left', who: guest.id }, false);
    this.onLeft(guest.id);
  }
  private pass(to: Guest, from: number, message: Message) {
    to.wire.send({ from, m: message }, FAST.has(message.kind));
  }

  // ---- The side of a guest ----------------------------------------------------------------------

  private fromReferee(guest: Guest, data: unknown) {
    if (this.toReferee !== guest) return;
    const { from = REFEREE, m = data } = (data ?? {}) as { from?: unknown; m?: unknown },
      message = readMessage(m);
    if (!message || typeof from !== 'number') return;
    guest.heard = this.now();
    if (!this.open) {
      if (message.kind === 'no') this.end(message.why, message.version);
      if (message.kind !== 'welcome') return;
      this.me = message.you;
      for (const id of message.others) this.there.add(id);
      this.open = true;
      this.onOpen();
      return;
    }
    switch (message.kind) {
      case 'joined':
        this.there.add(message.who);
        this.onJoined(message.who);
        break;
      case 'left':
        if (this.there.delete(message.who)) this.onLeft(message.who);
        break;
      case 'bye':
        this.end('closed');
        break;
      case 'hello':
      case 'welcome':
      case 'no':
      case 'wish':
        break;
      case 'match':
      case 'sky':
        if (from === REFEREE) this.onMessage(from, message);
        break;
      default:
        // The last picture of somebody who has just left may arrive after the news.
        if (this.there.has(from)) this.onMessage(from, message);
    }
  }

  // ---- Both -------------------------------------------------------------------------------------

  /** To everybody, or only to `message.to`. */
  send(message: GameMessage) {
    if (!this.open) return;
    const fast = FAST.has(message.kind);
    if (this.toReferee) this.toReferee.wire.send(message, fast);
    else
      for (const g of this.guests)
        if (g.id !== undefined && (!('to' in message) || message.to === g.id)) this.pass(g, this.me, message);
  }
  /** Now and then: who has not said anything for a long time is gone. */
  listen() {
    const late = (g: Guest) => this.now() - g.heard > SILENT;
    if (this.toReferee) {
      if (late(this.toReferee)) this.end('closed');
    } else for (const g of this.guests.filter(late)) this.drop(g);
  }
  /** Says goodbye. */
  leave() {
    const wires = this.toReferee ? [this.toReferee.wire] : this.guests.map((g) => g.wire);
    this.guests.length = 0;
    this.there.clear();
    this.open = false;
    for (const wire of wires) {
      wire.onClose = wire.onData = () => {};
      wire.send({ kind: 'bye' }, false);
      wire.close();
    }
  }
  private end(why: Goodbye, version?: string) {
    const { toReferee } = this;
    if (!toReferee) return;
    toReferee.wire.onClose = toReferee.wire.onData = () => {};
    toReferee.wire.close();
    this.there.clear();
    this.open = false;
    this.onEnd(why, version);
  }
}
