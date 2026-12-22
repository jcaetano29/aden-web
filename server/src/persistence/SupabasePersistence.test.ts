import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupabasePersistence } from './SupabasePersistence.js';
import type { Client } from 'colyseus';
import { GameRoom } from '../rooms/GameRoom.js';
import { GameState } from '../state/GameState.js';
import { CharacterSaveQueue } from './CharacterSaveQueue.js';

const account = { name: 'ProtectedHero', passwordHash: 'first-hash', passwordSalt: 'first-salt' };
const databaseError = { code: '08006', message: 'internal database credentials must not reach the client', details: '', hint: '' };
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
function persistence(): SupabasePersistence {
  return new SupabasePersistence('https://example.supabase.co', 'fake-service-key');
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('Supabase persistence failure boundaries', () => {
  it.each(['load', 'loadAccount'] as const)('%s rejects a database error instead of reporting a missing record', async method => {
    vi.stubGlobal('fetch', async () => json(databaseError, 400));
    const result = persistence()[method]('ProtectedHero');
    await expect(result).rejects.toThrow(/Intentá/);
    await expect(result).rejects.not.toThrow(databaseError.message);
  });

  it.each(['load', 'loadAccount'] as const)('%s still returns null for a confirmed missing row', async method => {
    vi.stubGlobal('fetch', async () => json([]));
    expect(await persistence()[method]('MissingHero')).toBeNull();
  });

  it('rejects account registration when the database does not confirm the write', async () => {
    vi.stubGlobal('fetch', async () => json(databaseError, 400));
    const result = persistence().saveAccount(account);
    await expect(result).rejects.toThrow(/Intentá/);
    await expect(result).rejects.not.toThrow(databaseError.message);
  });

  it('rejects entry after a character read failure without saving defaults and releases the account for retry', async () => {
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
      requests.push(options.method ?? 'GET');
      return json(databaseError, 400);
    });
    const store = persistence();
    const room = new GameRoom();
    room.setState(new GameState());
    room['persistence'] = store;
    room['saveQueue'] = new CharacterSaveQueue(entries => store.saveMany(entries));
    const client = { sessionId: 'failed-load', auth: { name: 'SavedHero' } } as Client;
    await expect(room.onJoin(client, {})).rejects.toThrow(/Intentá/);
    await room['saveAll']();
    expect(room.state.players.size).toBe(0);
    // A second attempt reaches storage, rather than being stuck as an active account.
    await expect(room.onJoin(client, {})).rejects.toThrow(/Intentá/);
    expect(requests).toEqual(['GET', 'GET']);
  });

  it('rejects registration after an account read error without attempting a credential write', async () => {
    const requests: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
      requests.push(options.method ?? 'GET');
      return json(databaseError, 400);
    });
    const room = new GameRoom();
    room['persistence'] = persistence();
    await expect(room.onAuth({ sessionId: 'failed-auth' } as Client, { name: 'SavedAccount', password: 'test123', mode: 'create' }))
      .rejects.toThrow(/Intentá/);
    expect(requests).toEqual(['GET']);
  });

  it('uses insert-only registration so competing requests cannot replace the winning credentials', async () => {
    // Emulate the existing unique accounts.name constraint at the HTTP boundary.
    // Real Supabase query construction determines whether a duplicate overwrites.
    const rows = new Map<string, Record<string, string>>();
    vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
      const row = JSON.parse(String(options.body)) as Record<string, string>;
      const merge = new Headers(options.headers).get('Prefer')?.includes('resolution=merge-duplicates');
      if (rows.has(row.name) && !merge) return json({ code: '23505', message: 'duplicate key', details: '', hint: '' }, 409);
      rows.set(row.name, row);
      return new Response(null, { status: 201 });
    });
    const store = persistence();
    const results = await Promise.allSettled([
      store.saveAccount(account),
      store.saveAccount({ ...account, passwordHash: 'replacement-hash', passwordSalt: 'replacement-salt' }),
    ]);
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
    expect(rows.get('ProtectedHero')).toEqual({ name: 'ProtectedHero', password_hash: 'first-hash', password_salt: 'first-salt' });
  });
});
