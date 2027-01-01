import { type GameMessage, type Message, MOST_PLAYERS, readMessage } from './messages';

/** The way to one other computer. `fast` messages may get lost, all others arrive one after the other. */
export interface Wire {
  send(data: unknown, fast: boolean): void;
  close(): void;
  onData: (data: unknown) => void;
  onClose: () => void;
}
/** The computer that has opened the room. */
export const REFEREE = 0;
/** Seconds without a word after which somebody is gone: a computer fell asleep, or left the network. */
const SILENT = 8;
/** What is worthless a moment later. */
const FAST = new Set<Message['kind']>(['car', 'world', 'police', 'ball', 'bots']);

/** Why somebody is not in the room (any more). */
export type Goodbye = 'full' | 'version' | 'closed';

/**
 * Who plays together, and who hears what. Everybody is connected to the referee only, who passes on what is for the others:
 * three wires instead of six, and one computer that knows who is there. No browser and no network in here, so all of it can be tested.
 */
export abstract class Room {
  /** Somebody else says something. Only real messages arrive here, and only from who they say they are. */
  onMessage: (from: number, message: GameMessage) => void = () => {};
  onJoined: (who: number) => void = () => {};
  onLeft: (who: number) => void = () => {};

  protected readonly there = new Set<number>();
  protected left = false;

  constructor(
    protected readonly version: string,
    protected readonly now: () => number,
  ) {}

  abstract readonly isReferee: boolean;
  /** The own number. */
  abstract readonly me: number;
  /** Everybody else, in the order of their numbers. */
  get others(): number[] {
    return [...this.there].sort((a, b) => a - b);
  }
  /** To everybody, or only to `message.to`. */
  abstract send(message: GameMessage): void;
  /** Now and then: who has not said anything for a long time is gone. */
  abstract listen(): void;
  /** Says goodbye. After that nothing is heard and nothing is sent. */
  abstract leave(): void;

  protected isSilent(heard: number) {
    return this.now() - heard > SILENT;
  }
}
/** The last word on a wire. Nothing that still comes in is heard. */
function hangUp(wire: Wire, goodbye: boolean) {
  wire.onData = wire.onClose = () => {};
  if (goodbye) wire.send({ kind: 'bye' }, false);
  wire.close();
}

interface Guest {
  readonly wire: Wire;
  /** Undefined until it has said hello. */
  id?: number;
  heard: number;
}

/** The room on the computer of the referee. */
export class HostRoom extends Room {
  readonly isReferee = true;
  readonly me = REFEREE;
  private guests: Guest[] = [];
  /**
   * The number of the next one who comes in. No number is given twice, also not to somebody who comes back: a late message, a match or a
   * clock that belongs to the one who left can then never be taken for the new one.
   */
  private next = REFEREE + 1;

  /** Somebody knocks. */
  accept(wire: Wire) {
    if (this.left) {
      hangUp(wire, true);
      return;
    }
    const guest: Guest = { wire, heard: this.now() };
    this.guests.push(guest);
    wire.onData = (data) => this.hear(guest, data);
    wire.onClose = () => this.drop(guest);
  }
  send(message: GameMessage) {
    this.pass(this.me, message);
  }
  listen() {
    for (const g of this.guests.filter((g) => this.isSilent(g.heard))) this.drop(g);
  }
  leave() {
    this.left = true;
    this.there.clear();
    for (const { wire } of this.guests.splice(0)) hangUp(wire, true);
  }

  private get inside() {
    return this.guests.filter((g) => g.id !== undefined);
  }
  private hear(guest: Guest, data: unknown) {
    const message = readMessage(data);
    if (!message) return;
    // Whoever knocks and never says hello is sent away like somebody who is silent.
    if (guest.id === undefined) {
      if (message.kind === 'hello') this.letIn(guest, message.version);
      return;
    }
    guest.heard = this.now();
    switch (message.kind) {
      case 'bye':
        this.drop(guest);
        break;
      // For everybody
      case 'car':
      case 'world':
      case 'police':
      case 'ball':
      case 'bots':
      case 'shots':
      case 'splat':
        this.pass(guest.id, message);
        this.onMessage(guest.id, message);
        break;
      // For one of them
      case 'push':
      case 'hit':
        if (message.to === this.me) this.onMessage(guest.id, message);
        else this.pass(guest.id, message);
        break;
      // For the referee
      case 'wish':
        this.onMessage(guest.id, message);
    }
    // Everything else only a referee may say.
  }
  private letIn(guest: Guest, version: string) {
    const full = this.there.size >= MOST_PLAYERS - 1;
    if (version !== this.version || full) {
      guest.wire.send({ kind: 'no', why: version !== this.version ? 'version' : 'full', version: this.version }, false);
      this.guests = this.guests.filter((g) => g !== guest);
      // The wire delivers the last word before it closes. Waiting for the other side to do it could take for ever.
      hangUp(guest.wire, false);
      return;
    }
    const id = this.next++;
    guest.wire.send({ kind: 'welcome', you: id, others: [this.me, ...this.others] }, false);
    this.tell({ kind: 'joined', who: id });
    guest.id = id;
    guest.heard = this.now();
    this.there.add(id);
    this.onJoined(id);
  }
  private drop(guest: Guest) {
    if (!this.guests.includes(guest)) return;
    this.guests = this.guests.filter((g) => g !== guest);
    hangUp(guest.wire, false);
    if (guest.id === undefined) return;
    this.there.delete(guest.id);
    this.tell({ kind: 'left', who: guest.id });
    this.onLeft(guest.id);
  }
  /** What the referee has to say about the room itself. */
  private tell(message: Message) {
    for (const g of this.inside) g.wire.send(message, false);
  }
  /** Something that somebody says, with their number on it: to all others, or only to one. */
  private pass(from: number, message: GameMessage) {
    const letter = { from, m: message },
      fast = FAST.has(message.kind);
    for (const g of this.inside)
      if (g.id !== from && (!('to' in message) || message.to === g.id)) g.wire.send(letter, fast);
  }
}

/** The same room on the computer of a guest. */
export class GuestRoom extends Room {
  readonly isReferee = false;
  me = -1;
  /** The referee has let us in. */
  onOpen: () => void = () => {};
  /** The room is over for us, or we never got in. */
  onEnd: (why: Goodbye) => void = () => {};
  private open = false;
  private heard: number;

  constructor(
    version: string,
    now: () => number,
    private readonly wire: Wire,
  ) {
    super(version, now);
    this.heard = now();
  }
  /** Asks to be let in. Before that, everybody who wants to hear the answer has to listen. */
  knock() {
    this.wire.onData = (data) => this.hear(data);
    this.wire.onClose = () => this.end('closed');
    this.wire.send({ kind: 'hello', version: this.version }, false);
  }
  send(message: GameMessage) {
    if (this.open) this.wire.send(message, FAST.has(message.kind));
  }
  listen() {
    if (this.isSilent(this.heard)) this.end('closed');
  }
  leave() {
    if (this.left) return;
    this.close();
    hangUp(this.wire, true);
  }

  private hear(data: unknown) {
    // Without a number on it, it comes from the referee.
    const { from = REFEREE, m = data } = (data ?? {}) as { from?: unknown; m?: unknown },
      message = readMessage(m);
    if (!message || typeof from !== 'number') return;
    this.heard = this.now();
    if (!this.open) {
      if (message.kind === 'no') this.end(message.why);
      if (message.kind !== 'welcome') return;
      this.me = message.you;
      for (const id of message.others) this.meet(id);
      this.open = true;
      this.onOpen();
      return;
    }
    switch (message.kind) {
      case 'joined':
        if (this.meet(message.who)) this.onJoined(message.who);
        break;
      case 'left':
        if (this.there.delete(message.who)) this.onLeft(message.who);
        break;
      case 'bye':
        this.end('closed');
        break;
      case 'match':
      case 'sky':
        if (from === REFEREE) this.onMessage(from, message);
        break;
      case 'car':
      case 'world':
      case 'police':
      case 'push':
      case 'hit':
      case 'ball':
      case 'bots':
      case 'shots':
      case 'splat':
        // The last picture of somebody who has just left may arrive after the news.
        if (this.there.has(from)) this.onMessage(from, message);
    }
    // Everything else is not for a guest who is in.
  }
  /** Each player costs a car, so nobody can bring more of them than fit into a room. */
  private meet(who: number): boolean {
    if (who === this.me || this.there.has(who) || this.there.size >= MOST_PLAYERS - 1) return false;
    this.there.add(who);
    return true;
  }
  private end(why: Goodbye) {
    if (this.left) return;
    this.close();
    hangUp(this.wire, false);
    this.onEnd(why);
  }
  private close() {
    this.left = true;
    this.open = false;
    this.there.clear();
  }
}
