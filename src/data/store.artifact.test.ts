// @vitest-environment jsdom
/* createStore() wired to the artifact runtime (window.claude.use → user, db). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSkillState } from '../engine/mastery';
import { type FakeClaude, installFakeClaude } from '../platform/testing/fake-claude';
import { createStore } from './store';
import { FakeBackend, fakeUser } from './testing/fake-db';

let fake: FakeClaude | null = null;
const wait = { timeout: 5_000, interval: 20 };

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  fake?.uninstall();
  fake = null;
  vi.restoreAllMocks();
});

describe('createStore inside an artifact', () => {
  it('syncs through the runtime user and db capabilities, and keeps a local copy', async () => {
    const backend = new FakeBackend();
    backend.seed('data/users/u_art/skill-w1.ratio', {
      kind: 'skill', v: 1, updatedAt: '2026-01-01T00:00:00.000Z',
      data: defaultSkillState('w1.ratio', 'learning', '2026-01-01T00:00:00.000Z'),
    });
    fake = installFakeClaude({ user: fakeUser('u_art'), db: backend.client('laptop', { latencyMs: 1 }) });
    const store = createStore();
    expect(store.syncState()).toBe('syncing');
    await vi.waitFor(() => expect(store.syncState()).toBe('synced'), wait);
    expect(store.getSkill('w1.ratio').status).toBe('learning'); // merged from the db

    store.putSkill(defaultSkillState('w1.simplify', 'learning', new Date().toISOString()));
    await vi.waitFor(() => expect(backend.ids('data/users/u_art')).toContain('skill-w1.simplify'), wait);
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('torque:v1:main')).toContain('w1.simplify');
    expect([...fake.calls].sort()).toEqual(['db', 'user']);
  });

  it('stays on this device with remote: false: the db is never requested', async () => {
    const backend = new FakeBackend();
    fake = installFakeClaude({ user: fakeUser('u_art'), db: backend.client() });
    const store = createStore({ namespace: 'preview', remote: false });
    expect(store.syncState()).toBe('local');
    store.setMeta({ visitsToday: 2 });
    await new Promise((r) => setTimeout(r, 400));
    expect(backend.writes).toEqual([]);
    expect(fake.calls).toEqual([]);
    expect(localStorage.getItem('torque:v1:preview')).toContain('"visitsToday":2');
  });

  it('keeps other namespaces in their own sub-collection', async () => {
    const backend = new FakeBackend();
    fake = installFakeClaude({ user: fakeUser('u_art'), db: backend.client('laptop', { latencyMs: 1 }) });
    const store = createStore({ namespace: 'lab' });
    await vi.waitFor(() => expect(store.syncState()).toBe('synced'), wait);
    store.setMeta({ visitsToday: 4 });
    await vi.waitFor(() => expect(backend.ids('data/users/u_art/ns/lab')).toEqual(['meta']), wait);
    expect(backend.ids('data/users/u_art')).toEqual([]);
  });

  it('stays local when the runtime grants no db', async () => {
    fake = installFakeClaude({ user: fakeUser('u_art') });
    const store = createStore({ namespace: 'no-db' });
    await vi.waitFor(() => expect(store.syncState()).toBe('local'), wait);
    store.setMeta({ visitsToday: 1 });
    expect(store.getMeta().visitsToday).toBe(1);
  });
});
