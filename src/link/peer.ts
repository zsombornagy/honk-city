import type { DataConnection, Peer, PeerError, PeerOptions } from 'peerjs';
import type { Wire } from './room';

/**
 * Only this file knows PeerJS. Its free server introduces two browsers to each other, and after that they talk without it.
 * Nothing of it is loaded, and nobody is asked for anything, before somebody opens or enters a room.
 */

/** The server is shared with games of other people, so our rooms have a name of their own in front. */
const NAME = 'honk-city-';
/** Seconds until somebody who gets no answer is told so. */
const PATIENCE = 12;
/** Bytes that wait to be sent. With more than that the network is jammed, and one more place of a car would only come later. */
const JAMMED = 64_000;
/** Milliseconds that a closed wire still has to deliver the last word. */
const LAST_WORD = 300;

export type LinkTrouble =
  /** There is no such room. */
  | 'nobody'
  /** The room is there, but the two computers do not reach each other. */
  | 'apart'
  /** The server that introduces them does not answer. */
  | 'server'
  /** This browser cannot do it. */
  | 'browser';
export class LinkError extends Error {
  constructor(readonly trouble: LinkTrouble) {
    super(trouble);
  }
}

/** Tools put the address of their own server here, so that tests need no internet. */
export const testServer: { use?: PeerOptions } = {};

/**
 * No helpers from outside (STUN, TURN): without them two computers only find each other when one can reach the other directly. That is
 * the same network, or something that behaves like one, such as a VPN. It makes a visitor from outside unlikely, but it is no lock. And
 * no other company learns who plays.
 */
const options = (): PeerOptions => ({ config: { iceServers: [] }, ...testServer.use });
const troubleOf = ({ type }: PeerError<string>): LinkTrouble =>
  type === 'peer-unavailable' ? 'nobody' : type === 'browser-incompatible' ? 'browser' : 'server';

/** A wire with two lanes. PeerJS has one on which everything arrives in order, and the browser adds one for news that may get lost. */
function wireOf(connection: DataConnection): Wire {
  const wire: Wire = {
    send(data, asFastAsPossible) {
      const text = JSON.stringify(data);
      if (asFastAsPossible && fast.readyState === 'open') {
        if (fast.bufferedAmount < JAMMED) fast.send(text);
      } else if (connection.open) void connection.send(text);
    },
    close() {
      setTimeout(() => connection.close(), LAST_WORD);
    },
    onData: () => {},
    onClose: () => {},
  };
  const read = (data: unknown) => {
    if (typeof data !== 'string') return;
    let value: unknown;
    try {
      value = JSON.parse(data);
    } catch {
      return;
    }
    wire.onData(value);
  };
  // Both sides open it with the same number, so nobody has to announce it.
  const fast = connection.peerConnection.createDataChannel('fast', {
    negotiated: true,
    id: 9,
    ordered: false,
    maxRetransmits: 0,
  });
  fast.onmessage = (e) => read(e.data);
  connection.on('data', read);
  connection.on('close', () => wire.onClose());
  return wire;
}

/** A peer that has said hello to the server. */
async function register(signal: AbortSignal, id?: string): Promise<Peer> {
  const { Peer } = await import('peerjs').catch(() => {
    throw new LinkError('server');
  });
  return new Promise((done, fail) => {
    if (signal.aborted) {
      fail(new LinkError('server'));
      return;
    }
    const peer = id ? new Peer(id, options()) : new Peer(options()),
      timer = setTimeout(() => give(new LinkError('server')), PATIENCE * 1000),
      give = (error: Error) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        peer.destroy();
        fail(error);
      },
      stop = () => give(new LinkError('server'));
    signal.addEventListener('abort', stop);
    peer.once('open', () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      peer.off('error', give);
      done(peer);
    });
    peer.once('error', give);
  });
}

export interface OpenedRoom {
  /** Four digits: they can be typed with the buttons of a steering wheel as well. */
  code: string;
  close(): void;
}
/** Opens a room under a new number. `onGuest` is called for everybody who comes. `signal` stops it at any moment. */
export async function openRoom(onGuest: (wire: Wire) => void, signal: AbortSignal): Promise<OpenedRoom> {
  for (let attempt = 0; ; attempt++) {
    const code = String(Math.floor(Math.random() * 10_000)).padStart(4, '0');
    let peer: Peer;
    try {
      peer = await register(signal, NAME + code);
    } catch (e) {
      // Somebody else has this number at the moment.
      if ((e as PeerError<string>).type === 'unavailable-id' && attempt < 5 && !signal.aborted) continue;
      throw e instanceof LinkError ? e : new LinkError(troubleOf(e as PeerError<string>));
    }
    peer.on('connection', (connection) => connection.once('open', () => onGuest(wireOf(connection))));
    // Those who are in do not need the server. It is only for the next one who comes.
    peer.on('disconnected', () => {
      if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 3000);
    });
    peer.on('error', () => {});
    return { code, close: () => setTimeout(() => peer.destroy(), LAST_WORD) };
  }
}
/** Finds the room with this number. `signal` stops it at any moment. */
export async function enterRoom(code: string, signal: AbortSignal): Promise<Wire> {
  let peer: Peer;
  try {
    peer = await register(signal);
  } catch (e) {
    throw e instanceof LinkError ? e : new LinkError(troubleOf(e as PeerError<string>));
  }
  return new Promise((done, fail) => {
    const connection = peer.connect(NAME + code, { reliable: true, serialization: 'raw' });
    // Once the wire is there, no trouble with the server may cut it: the two computers talk to each other without it.
    let there = false;
    const give = (trouble: LinkTrouble) => {
        if (there) return;
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        peer.destroy();
        fail(new LinkError(trouble));
      },
      stop = () => give('apart'),
      timer = setTimeout(stop, PATIENCE * 1000);
    signal.addEventListener('abort', stop);
    if (signal.aborted) stop();
    peer.on('error', (e) => give(troubleOf(e)));
    connection.once('error', () => give('apart'));
    connection.once('open', () => {
      // It was stopped at the last moment.
      if (signal.aborted) return;
      there = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      const wire = wireOf(connection),
        { close } = wire;
      wire.close = () => {
        close();
        setTimeout(() => peer.destroy(), LAST_WORD);
      };
      done(wire);
    });
  });
}
