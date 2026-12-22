import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Client } from 'colyseus';
import { GameRoom } from './GameRoom.js';
import { InMemoryPersistence } from '../persistence/PersistenceService.js';

function fixture() {
  const room = new GameRoom();
  const store = new InMemoryPersistence();
  room['persistence'] = store;
  const client = { sessionId: 'auth-test' } as Client;
  return { room, store, client };
}

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('production authentication boundary', () => {
  it.each([undefined, '', 'guest', 'invalid'])('rejects mode %s before creating credentials in production', async mode => {
    vi.stubEnv('NODE_ENV', 'production');
    const { room, store, client } = fixture();
    await expect(room.onAuth(client, { name: 'PublicHero', password: 'test123', mode })).rejects.toThrow();
    expect(await store.loadAccount('PublicHero')).toBeNull();
  });

  it('allows explicit registration and password-verified login in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { room, client } = fixture();
    await expect(room.onAuth(client, { name: 'RealHero', password: 'test123', mode: 'create' })).resolves.toEqual({ name: 'RealHero' });
    await expect(room.onAuth(client, { name: 'RealHero', password: 'wrong', mode: 'login' })).rejects.toThrow();
    await expect(room.onAuth(client, { name: 'RealHero', password: 'test123', mode: 'login' })).resolves.toEqual({ name: 'RealHero' });
  });

  it.each(['test', 'development'])('preserves guest fixtures in %s', async environment => {
    vi.stubEnv('NODE_ENV', environment);
    const { room, client } = fixture();
    await expect(room.onAuth(client, { name: 'LocalFixture' })).resolves.toEqual({ name: 'LocalFixture' });
  });

  it('does not authenticate when saving a new account fails', async () => {
    const { room, store, client } = fixture();
    vi.spyOn(store, 'saveAccount').mockRejectedValueOnce(new Error('temporary outage'));
    await expect(room.onAuth(client, { name: 'FailedCreate', password: 'test123', mode: 'create' })).rejects.toThrow();
    expect(await store.loadAccount('FailedCreate')).toBeNull();
  });
});
