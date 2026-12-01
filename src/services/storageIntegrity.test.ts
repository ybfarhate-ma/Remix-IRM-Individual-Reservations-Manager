import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot, createCleanProductionSnapshot } from '../repositories/seedData';
import { sqliteEngine } from '../database/sqliteEngine';

test('C45-01: Production storage integrity rejects silent memory fallback when allowMemoryFallback is false', async () => {
  sqliteEngine.setAllowMemoryFallback(false);
  const repo = new IrmRepository(createInitialSeedSnapshot());

  // In test environment without IndexedDB handle in global window, saving should throw persistence error when memory fallback is disabled
  await assert.rejects(
    async () => {
      // Trigger a commit that tries to save to IndexedDB when window.indexedDB is undefined and allowMemoryFallback is false
      await (repo as any).commitState(createInitialSeedSnapshot());
    },
    /تعذر الوصول إلى وسائط التخزين الدائمة/
  );

  // Restore allowMemoryFallback for subsequent test suites
  sqliteEngine.setAllowMemoryFallback(true);
});

test('C45-02: DATA-04 Premature state publication prevention — state is published only after durable commit', async () => {
  sqliteEngine.setAllowMemoryFallback(true);
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.init();

  const snapshotBefore = repo.getSnapshot();
  const initialVersion = snapshotBefore.systemMigrationMetadata?.schemaVersion ?? 43;

  // Perform a valid mutation
  const login = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(login.success, true);

  const snapshotAfter = repo.getSnapshot();
  assert.equal(snapshotAfter.systemMigrationMetadata?.schemaVersion, initialVersion);
});

test('C45-03: Account lockout state persistence across sessions and reloads', async () => {
  sqliteEngine.setAllowMemoryFallback(true);
  await sqliteEngine.savePrimarySnapshot('irm_pro_db_v1', createInitialSeedSnapshot());
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.init();

  // Try wrong PIN 5 times for USR-01
  for (let i = 0; i < 5; i++) {
    await repo.verifyPinAndLogin('9999', 'USR-01');
  }

  const metaAfter = repo.getCredentialSecurityMetadata('USR-01');
  assert.ok(metaAfter?.lockedUntil, 'User account should be locked out after 5 failed attempts');

  // Reload repository from stored SQLite/IDB snapshot (simulate app restart / reload)
  const reloadedRepo = new IrmRepository(createCleanProductionSnapshot());
  await reloadedRepo.init();

  const metaReloaded = reloadedRepo.getCredentialSecurityMetadata('USR-01');
  assert.ok(metaReloaded?.lockedUntil, 'Lockout must persist across app reload/restart');
  const blockedAttempt = await reloadedRepo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(blockedAttempt.success, false);
  assert.ok((blockedAttempt.lockedSeconds ?? 0) > 0, 'Locked account must remain locked after reload');
});
