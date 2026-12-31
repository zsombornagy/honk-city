import { enterRoom, LinkError, type LinkTrouble, type OpenedRoom, openRoom } from './peer';
import { type Goodbye, GuestRoom, HostRoom, type Room, type Wire } from './room';

/** Why there is no room. The words for it are in the menu. */
export type Trouble = LinkTrouble | Goodbye;
/** How two computers find each other. A test has its own. */
export interface Doors {
  open(onGuest: (wire: Wire) => void, signal: AbortSignal): Promise<OpenedRoom>;
  enter(code: string, signal: AbortSignal): Promise<Wire>;
}
/** Seconds until somebody gives up who has a wire to a room and hears nothing. */
const PATIENCE = 12;

/**
 * The way into a room and out of it. At every moment one is alone, on the way, or in. Being on the way takes seconds, and the
 * player may change their mind: so each attempt has a number, and what comes back for an older one is closed and forgotten.
 */
export class Lobby {
  phase: 'alone' | 'opening' | 'joining' | 'open' = 'alone';
  /** Why the last attempt or the last room has ended, if nobody wanted that. */
  trouble?: Trouble;
  room?: Room;
  /** The number of the own room, or of the one that is looked for. */
  code = '';
  /** In. Now is the time to listen to `room`. */
  onEnter: (room: Room) => void = () => {};
  /** Out again, for whatever reason. */
  onLeave: () => void = () => {};
  onTrouble: (trouble: Trouble) => void = () => {};
  onChange: () => void = () => {};

  private attempt = 0;
  /** Stops the search of the attempt that goes on: nobody asks the server any more after *Stop*. */
  private search = new AbortController();
  private opened?: OpenedRoom;
  /** A room that has not opened its door yet. */
  private pending?: GuestRoom;
  private patience?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly version: string,
    private readonly now: () => number,
    private readonly doors: Doors = { open: openRoom, enter: enterRoom },
  ) {}

  /** Opens a room for others. */
  async open() {
    const mine = this.begin('opening', ''),
      room = new HostRoom(this.version, this.now);
    try {
      const opened = await this.doors.open((wire) => room.accept(wire), this.search.signal);
      if (mine !== this.attempt) {
        room.leave();
        opened.close();
        return;
      }
      this.opened = opened;
      this.code = opened.code;
      this.enter(room);
    } catch (e) {
      if (mine === this.attempt) this.end(troubleOf(e));
    }
  }
  /** Goes into the room of somebody else. */
  async join(code: string) {
    const mine = this.begin('joining', code);
    try {
      const wire = await this.doors.enter(code, this.search.signal);
      if (mine !== this.attempt) {
        wire.close();
        return;
      }
      const room = new GuestRoom(this.version, this.now, wire);
      this.pending = room;
      room.onOpen = () => {
        clearTimeout(this.patience);
        this.pending = undefined;
        this.enter(room);
      };
      room.onEnd = (why) => this.end(why);
      this.patience = setTimeout(() => this.end('apart'), PATIENCE * 1000);
      room.knock();
    } catch (e) {
      if (mine === this.attempt) this.end(troubleOf(e));
    }
  }
  /** A room without any network, for the tools. */
  host(): HostRoom {
    if (this.room instanceof HostRoom) return this.room;
    this.begin('opening', '');
    const room = new HostRoom(this.version, this.now);
    this.enter(room);
    return room;
  }
  /** Out of the room, or no longer on the way to it. */
  leave() {
    this.end();
  }

  private begin(phase: 'opening' | 'joining', code: string) {
    this.end();
    Object.assign(this, { phase, code });
    this.onChange();
    return this.attempt;
  }
  private enter(room: Room) {
    this.room = room;
    this.phase = 'open';
    this.onEnter(room);
    this.onChange();
  }
  private end(trouble?: Trouble) {
    const { room, pending, opened, phase } = this;
    this.attempt++;
    this.search.abort();
    this.search = new AbortController();
    clearTimeout(this.patience);
    Object.assign(this, { phase: 'alone', trouble, code: '' });
    this.room = this.pending = this.opened = undefined;
    room?.leave();
    pending?.leave();
    opened?.close();
    if (phase === 'open') this.onLeave();
    if (trouble) this.onTrouble(trouble);
    this.onChange();
  }
}
const troubleOf = (e: unknown): Trouble => (e instanceof LinkError ? e.trouble : 'server');
