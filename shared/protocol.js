// ══ NETWORK PROTOCOL CONSTANTS (v2.0) ══
export const PROTOCOL_VERSION = 1;

export const MSG = {
  // Client -> Server
  HELLO: 'hello',
  CREATE_ROOM: 'createRoom',
  JOIN_ROOM: 'joinRoom',
  READY: 'ready',
  INPUT: 'input',

  // Server -> Client
  WELCOME: 'welcome',
  LOBBY: 'lobby',
  START: 'start',
  SNAP: 'snap',
  EVENT: 'event',
  ERROR: 'error',

  // Bidirectional
  PING: 'ping',
  PONG: 'pong',
};

export function createEmptyInput(seq = 0) {
  return {
    seq,
    mx: 0,
    my: 0,
    aim: 0,
    fire: false,
    dash: false,
    interact: false,
  };
}
