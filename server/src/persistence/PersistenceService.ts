import type { CharacterSave } from "./CharacterSave.js";
import type { GuildSave } from "./GuildSave.js";
import type { CharacterSaveEntry } from './CharacterSaveQueue.js';

export interface CharacterRank { name: string; level: number; pvpKills: number; className: string; }
export interface GuildRank { name: string; tag: string; bossKills: number; }

/** Etapa 21: credenciales de cuenta (nombre = cuenta = personaje). */
export interface AccountRecord { name: string; passwordHash: string; passwordSalt: string; }

export interface PersistenceService {
  load(name: string): Promise<CharacterSave | null>;
  save(name: string, data: CharacterSave): Promise<void>;
  saveMany(entries: CharacterSaveEntry[]): Promise<void>;
  loadGuild(id: string): Promise<GuildSave | null>;
  saveGuild(g: GuildSave): Promise<void>;
  topCharacters(limit: number): Promise<CharacterRank[]>;
  topGuilds(limit: number): Promise<GuildRank[]>;
  /** Etapa 21: cuentas (auth). */
  loadAccount(name: string): Promise<AccountRecord | null>;
  /** Insert-only registration; rejects existing names and failed writes. */
  saveAccount(acct: AccountRecord): Promise<void>;
}

function cloneCharacterSave(data: CharacterSave): CharacterSave {
  return {
    ...data,
    inventory: { ...data.inventory },
    equipment: { ...(data.equipment ?? {}) },
    progress: { ...data.progress, ...(data.progress?.appearance?{appearance:{...data.progress.appearance}}:{}), achievements: [...(data.progress?.achievements ?? [])] },
  };
}

export class InMemoryPersistence implements PersistenceService {
  private readonly store = new Map<string, CharacterSave>();

  async load(name: string): Promise<CharacterSave | null> {
    const found = this.store.get(name);
    return found ? cloneCharacterSave(found) : null;
  }

  async save(name: string, data: CharacterSave): Promise<void> {
    this.store.set(name, cloneCharacterSave(data));
  }

  async saveMany(entries: CharacterSaveEntry[]): Promise<void> {
    const copies=entries.map(({name,data})=>({name,data:cloneCharacterSave(data)}));
    for(const {name,data} of copies)this.store.set(name,data);
  }

  private readonly guilds = new Map<string, GuildSave>();

  async loadGuild(id: string): Promise<GuildSave | null> {
    const g = this.guilds.get(id);
    return g ? { ...g } : null;
  }

  async saveGuild(g: GuildSave): Promise<void> {
    this.guilds.set(g.id, { ...g });
  }

  async topCharacters(limit: number): Promise<CharacterRank[]> {
    return [...this.store.entries()]
      .map(([name, c]) => ({ name, level: c.level, pvpKills: c.pvpKills, className: c.className }))
      .sort((a, b) => b.level - a.level || b.pvpKills - a.pvpKills)
      .slice(0, limit);
  }

  async topGuilds(limit: number): Promise<GuildRank[]> {
    return [...this.guilds.values()]
      .map((g) => ({ name: g.name, tag: g.tag, bossKills: g.bossKills }))
      .sort((a, b) => b.bossKills - a.bossKills)
      .slice(0, limit);
  }

  private readonly accounts = new Map<string, AccountRecord>();

  async loadAccount(name: string): Promise<AccountRecord | null> {
    const a = this.accounts.get(name);
    return a ? { ...a } : null;
  }

  async saveAccount(acct: AccountRecord): Promise<void> {
    if (this.accounts.has(acct.name)) throw new Error('Ese nombre ya está en uso. Usá «Entrar».');
    this.accounts.set(acct.name, { ...acct });
  }
}
