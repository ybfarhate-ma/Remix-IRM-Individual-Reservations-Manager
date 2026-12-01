import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createCleanProductionSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import { sqliteEngine } from '../database/sqliteEngine';
import {
  generatePinSalt,
  hashPinWithSaltAsync,
  hashRecoveryKeyAsync,
  PIN_KDF_ITERATIONS,
} from './securityService';
import { BUILT_IN_ROLE_DEFAULT_PERMISSIONS } from './permissionCatalog';
import { BackupFormatEngine } from './backupFormatEngine';
import type { User } from '../types/irm';

/**
 * Isolates sqliteEngine primary snapshot storage in an in-memory map for a single test
 * while optionally injecting a controlled load failure, always restoring original methods.
 */
async function withIsolatedStorage<T>(
  initialStore: Record<string, unknown>,
  fn: (store: Map<string, unknown>) => Promise<T>
): Promise<T> {
  const store = new Map<string, unknown>(
    Object.entries(initialStore).map(([k, v]) => [k, structuredClone(v)])
  );
  sqliteEngine.setAllowMemoryFallback(true);
  const origInit = sqliteEngine.initialize.bind(sqliteEngine);
  const origLoad = sqliteEngine.loadPrimarySnapshot.bind(sqliteEngine);
  const origSave = sqliteEngine.savePrimarySnapshot.bind(sqliteEngine);

  sqliteEngine.initialize = async () => ({ walMode: true, mode: 'INDEXED_DB_WEB' });
  sqliteEngine.loadPrimarySnapshot = async <S>(key: string): Promise<S | null> => {
    const val = store.get(key);
    return val ? (structuredClone(val) as S) : null;
  };
  sqliteEngine.savePrimarySnapshot = async <S>(key: string, snap: S): Promise<void> => {
    store.set(key, structuredClone(snap));
  };

  try {
    return await fn(store);
  } finally {
    sqliteEngine.initialize = origInit;
    sqliteEngine.loadPrimarySnapshot = origLoad;
    sqliteEngine.savePrimarySnapshot = origSave;
  }
}

async function buildExistingAdminSnapshot(params?: {
  username?: string;
  pin?: string;
  adminId?: string;
  withCommercialRecords?: boolean;
}): Promise<IrmDatabaseSnapshot> {
  const snap = createCleanProductionSnapshot();
  const username = params?.username ?? 'ybfarhate';
  const pin = params?.pin ?? 'StrongOwner#2026';
  const adminId = params?.adminId ?? 'USR-ADMIN-YBFARHATE';
  const salt = 'YBFARHATE_FIXED_SALT_2026';
  const pinHash = await hashPinWithSaltAsync(pin, salt, PIN_KDF_ITERATIONS);

  const adminUser: User = {
    id: adminId,
    fullName: 'يوسف بن فرحات',
    username,
    jobTitle: 'المدير العام للنظام',
    emailOrPhone: 'ybfarhate@example.com',
    roleId: 'ROLE-ADMIN',
    pinHash,
    pinSalt: salt,
    isActive: true,
    accountStatus: 'ACTIVE',
    mustChangePin: false,
    isDefaultCredential: false,
    isSeedAccount: false,
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    lastPinChangedAt: '2026-10-01T10:00:00.000Z',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
  };

  snap.users = [adminUser];
  snap.systemMigrationMetadata = {
    schemaVersion: 43,
    usersAndRolesSeededVersion: 1,
    permissionCatalogMigratedVersion: 1,
    demoOperationalDataCleanedVersion: 1,
    isCleanProductionMode: true,
    firstRunAdminCompleted: true,
    appliedMigrations: ['MIGRATION_V1_INITIAL_ROLES_USERS', 'MIGRATION_42_AUTH_RBAC_V1'],
    lastMigratedAt: '2026-10-01T10:00:00.000Z',
  };

  if (params?.withCommercialRecords) {
    snap.customers = [
      {
        id: 'CUST-YBF-001',
        code: 'CUST-YBF-001',
        type: 'TRAVEL_AGENCY',
        fullName: 'شركة الضيافة المكية',
        tradeName: 'الضيافة المكية',
        legalName: 'شركة الضيافة المكية للسياحة',
        contactPerson: 'أحمد المالكي',
        phone: '+966501112233',
        email: 'ops@makkah-hosp.example',
        country: 'SA',
        city: 'مكة المكرمة',
        address: 'حي العزيزية',
        idDocumentNumber: 'CR-101010',
        preferredCurrency: 'SAR',
        paymentTerms: 'آجل 15 يوم',
        creditLimit: 50000,
        notes: 'عميل قائم موثق',
        isActive: true,
        version: 1,
        createdAt: '2026-10-05',
      },
    ];
    snap.auditLogs = [
      {
        id: 'AUD-EXISTING-1',
        userId: adminId,
        userName: adminUser.fullName,
        actionType: 'CREATE',
        entityName: 'Customer',
        entityId: 'CUST-YBF-001',
        previousValue: '',
        newValue: 'شركة الضيافة المكية',
        reason: 'سجل تجاري تاريخي قائم',
        timestamp: '2026-10-05T12:00:00.000Z',
      },
    ];
  }

  return snap;
}

test('REG-01: Fresh empty database enters SETUP_REQUIRED only after init(), while pre-init stays LOADING', async () => {
  await withIsolatedStorage({}, async () => {
    const repo = new IrmRepository();
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOADING');
    assert.equal(repo.needsFirstRunAdminSetup(), false);

    await repo.init();
    assert.equal(repo.getAuthBootstrapStatus().state, 'SETUP_REQUIRED');
    assert.equal(repo.needsFirstRunAdminSetup(), true);
  });
});

test('REG-02: Database containing existing active administrator enters LOGIN_REQUIRED and never SETUP_REQUIRED', async () => {
  const existingSnap = await buildExistingAdminSnapshot({ username: 'ybfarhate' });
  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOADING');

    await repo.init();
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(repo.needsFirstRunAdminSetup(), false);
  });
});

test('REG-03: Redacted unauthenticated snapshot and empty getLoginCandidates() never cause SETUP_REQUIRED', async () => {
  const existingSnap = await buildExistingAdminSnapshot({ username: 'ybfarhate' });
  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    // Unauthenticated API views must remain strictly redacted/empty
    assert.equal(repo.hasValidAuthenticatedSession(), false);
    assert.deepEqual(repo.getSnapshot().users, []);
    assert.deepEqual(repo.getLoginCandidates(), []);

    // Bootstrap status still reads authoritative internal DB state cleanly
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(repo.needsFirstRunAdminSetup(), false);
  });
});

test('REG-04: completeFirstRunAdminSetup rejects when an active administrator already exists', async () => {
  const existingSnap = await buildExistingAdminSnapshot({ username: 'ybfarhate' });
  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    const attempt = await repo.completeFirstRunAdminSetup({
      fullName: 'محاولة إعداد ثانية',
      username: 'second_admin',
      pin: 'Second#2026',
      confirmPin: 'Second#2026',
    });

    assert.equal(attempt.success, false);
    assert.equal(attempt.code, 'ADMIN_ALREADY_EXISTS');
    assert.match(attempt.messageAr, /يوجد بالفعل مدير نظام نشط/);
  });
});

test('REG-05: Rejected setup returns ADMIN_ALREADY_EXISTS, keeps LOGIN_REQUIRED, and never auto-authenticates', async () => {
  const existingSnap = await buildExistingAdminSnapshot({ username: 'ybfarhate' });
  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    const attempt = await repo.completeFirstRunAdminSetup({
      fullName: 'Another Owner',
      username: 'intruder',
      pin: 'Intrude#99',
      confirmPin: 'Intrude#99',
    });

    assert.equal(attempt.success, false);
    assert.equal(attempt.code, 'ADMIN_ALREADY_EXISTS');
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(repo.hasValidAuthenticatedSession(), false);
    assert.equal(repo.getActiveSession(), null);
    assert.equal(repo.getActiveUser(), null);
  });
});

test('REG-06: Existing admin account ybfarhate can authenticate normally using existing credentials', async () => {
  const existingSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerSecret#2026',
  });
  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    const badLogin = await repo.verifyPinAndLogin('WrongPin99', 'ybfarhate');
    assert.equal(badLogin.success, false);

    const loginRes = await repo.verifyPinAndLogin('OwnerSecret#2026', 'ybfarhate');
    assert.equal(loginRes.success, true, loginRes.messageAr);
    assert.equal(repo.hasValidAuthenticatedSession(), true);
    assert.equal(repo.getActiveUser()?.username, 'ybfarhate');
    assert.equal(repo.getActiveUser()?.id, 'USR-ADMIN-YBFARHATE');
    assert.equal(repo.getActiveUser()?.roleId, 'ROLE-ADMIN');
  });
});

test('REG-07: Rejected setup and subsequent login preserve all existing users, credentials, roles, and commercial records intact', async () => {
  const existingSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerSecret#2026',
    withCommercialRecords: true,
  });
  const originalPinHash = existingSnap.users[0].pinHash;
  const originalPinSalt = existingSnap.users[0].pinSalt;

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async (store) => {
    const repo = new IrmRepository();
    await repo.init();

    // Trigger rejected first-run setup attempt
    const rejected = await repo.completeFirstRunAdminSetup({
      fullName: 'Duplicate Admin',
      username: 'dupadmin',
      pin: 'DupPin#2026',
      confirmPin: 'DupPin#2026',
    });
    assert.equal(rejected.success, false);

    // Log in with real admin account
    const loginRes = await repo.verifyPinAndLogin('OwnerSecret#2026', 'ybfarhate');
    assert.equal(loginRes.success, true);

    const snap = repo.getSnapshot();
    assert.equal(snap.users.length, 1);
    assert.equal(snap.users[0].id, 'USR-ADMIN-YBFARHATE');
    assert.equal(snap.users[0].username, 'ybfarhate');
    assert.equal(snap.customers.length, 1);
    assert.equal(snap.customers[0].id, 'CUST-YBF-001');
    assert.equal(snap.customers[0].fullName, 'شركة الضيافة المكية');
    assert.equal(snap.auditLogs.some((a) => a.id === 'AUD-EXISTING-1'), true);

    // Verify stored credential hash/salt were NOT overwritten by rejected setup
    const persisted = store.get('IRM_SQLITE_WAL_SNAPSHOT_V1') as IrmDatabaseSnapshot;
    assert.equal(persisted.users[0].pinHash, originalPinHash);
    assert.equal(persisted.users[0].pinSalt, originalPinSalt);
  });
});

test('REG-08: Reloading/recreating repository against existing database consistently opens in LOGIN_REQUIRED and preserves session barrier', async () => {
  const existingSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerSecret#2026',
    withCommercialRecords: true,
  });

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const firstBoot = new IrmRepository();
    await firstBoot.init();
    assert.equal(firstBoot.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    const login1 = await firstBoot.verifyPinAndLogin('OwnerSecret#2026', 'ybfarhate');
    assert.equal(login1.success, true);

    // Simulate full page reload with fresh IrmRepository instance backed by same persistent DB
    const secondBoot = new IrmRepository();
    assert.equal(secondBoot.getAuthBootstrapStatus().state, 'LOADING');
    assert.equal(secondBoot.needsFirstRunAdminSetup(), false);

    await secondBoot.init();
    assert.equal(secondBoot.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(secondBoot.needsFirstRunAdminSetup(), false);
    assert.equal(secondBoot.hasValidAuthenticatedSession(), false);

    const login2 = await secondBoot.verifyPinAndLogin('OwnerSecret#2026', 'ybfarhate');
    assert.equal(login2.success, true);
    assert.equal(secondBoot.getSnapshot().customers.length, 1);
  });
});

test('REG-09: Storage error during initialization never masquerades as first-run setup or wipes data, and recovers on retry', async () => {
  const existingSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerSecret#2026',
    withCommercialRecords: true,
  });

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async (store) => {
    const origLoad = sqliteEngine.loadPrimarySnapshot;
    let shouldFail = true;
    sqliteEngine.loadPrimarySnapshot = async <S>(key: string): Promise<S | null> => {
      if (shouldFail) {
        throw new Error('SIMULATED_INDEXEDDB_READ_FAILURE');
      }
      return origLoad<S>(key);
    };

    const repo = new IrmRepository();
    await assert.rejects(() => repo.init(), /SIMULATED_INDEXEDDB_READ_FAILURE/);

    assert.equal(repo.getAuthBootstrapStatus().state, 'STORAGE_ERROR');
    assert.equal(repo.needsFirstRunAdminSetup(), false);

    // Must refuse setup while in storage error, without overwriting persistent DB
    const setupAttempt = await repo.completeFirstRunAdminSetup({
      fullName: 'Should Be Blocked',
      username: 'blocked_admin',
      pin: 'Block#2026',
      confirmPin: 'Block#2026',
    });
    assert.equal(setupAttempt.success, false);
    assert.equal(setupAttempt.code, 'STORAGE_ERROR');

    // Recover storage and retry without clearing data
    shouldFail = false;
    await repo.init(true);
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(repo.needsFirstRunAdminSetup(), false);

    const storedAfter = store.get('IRM_SQLITE_WAL_SNAPSHOT_V1') as IrmDatabaseSnapshot;
    assert.equal(storedAfter.users[0].username, 'ybfarhate');
    assert.equal(storedAfter.customers.length, 1);
  });
});

test('REG-10: Initialized DB without active admin enters RECOVERY_REQUIRED, blocks unrestricted setup, suspends untrusted recovery, and allows authorized encrypted .irmbak restore', async () => {
  // Case A: Existing DB in RECOVERY_REQUIRED with a suspended admin holding an owner one-time recovery key
  const ownerRecoveryKey = 'IRM-9921-4472-8831';
  const recoveryKeySalt = generatePinSalt();
  const recoveryKeyHash = await hashRecoveryKeyAsync(ownerRecoveryKey, recoveryKeySalt);

  const suspendedAdminSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OldPass#2026',
    withCommercialRecords: true,
  });
  suspendedAdminSnap.users[0].isActive = false;
  suspendedAdminSnap.users[0].accountStatus = 'SUSPENDED';
  suspendedAdminSnap.users[0].recoveryKeyHash = recoveryKeyHash;
  suspendedAdminSnap.users[0].recoveryKeySalt = recoveryKeySalt;

  // Build genuine encrypted backup containing active restored admin ybfarhate
  const backupSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'Recovered#2026',
    withCommercialRecords: true,
  });
  backupSnap.roles = [
    {
      id: 'ROLE-ADMIN',
      code: 'ADMIN',
      nameAr: 'المدير العام',
      nameEn: 'Admin',
      descriptionAr: 'مدير النظام',
      permissions: [...BUILT_IN_ROLE_DEFAULT_PERMISSIONS['ROLE-ADMIN']],
      isBuiltIn: true,
      isRetired: false,
      createdAt: '2026-10-01T10:00:00.000Z',
    },
  ];
  const encryptedBackup = await BackupFormatEngine.createIrmbakArchive({
    snapshot: backupSnap,
    passphrase: 'BackupVault#2026',
  });

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: suspendedAdminSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    assert.equal(repo.getAuthBootstrapStatus().state, 'RECOVERY_REQUIRED');
    assert.equal(repo.needsFirstRunAdminSetup(), false);

    // Unrestricted first-run admin setup MUST be blocked in RECOVERY_REQUIRED
    const setupRes = await repo.completeFirstRunAdminSetup({
      fullName: 'Attacker Setup',
      username: 'attacker',
      pin: 'Attack#2026',
      confirmPin: 'Attack#2026',
    });
    assert.equal(setupRes.success, false);
    assert.equal(setupRes.code, 'RECOVERY_REQUIRED');

    // Wrong passphrase with valid recovery key fails cryptographic AES-GCM check
    const badRestore = await repo.restoreBackupDuringRecovery({
      archiveBuffer: encryptedBackup.binaryBuffer,
      passphrase: 'WrongPassphrase',
      recoveryKey: ownerRecoveryKey,
    });
    assert.equal(badRestore.success, false);
    assert.equal(badRestore.code, 'ARCHIVE_VERIFICATION_FAILED');
    assert.equal(repo.getAuthBootstrapStatus().state, 'RECOVERY_REQUIRED');

    // Valid encrypted archive + valid passphrase + valid owner recoveryKey restores admin WITHOUT auto-authenticating
    const goodRestore = await repo.restoreBackupDuringRecovery({
      archiveBuffer: encryptedBackup.binaryBuffer,
      passphrase: 'BackupVault#2026',
      recoveryKey: ownerRecoveryKey,
    });
    assert.equal(goodRestore.success, true, goodRestore.messageAr);
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
    assert.equal(repo.hasValidAuthenticatedSession(), false);

    const loginRes = await repo.verifyPinAndLogin('Recovered#2026', 'ybfarhate');
    assert.equal(loginRes.success, true);
    assert.equal(repo.getSnapshot().customers.length, 1);
  });
});

test('REG-13 (FIX 1): Pre-auth recovery rejects unencrypted archives, arbitrary encrypted archives without trusted authorization, and suspends untrusted DBs without data loss', async () => {
  // 1) Initialized DB with NO owner recovery anchor (no admin recovery key, no bound Google email, no verified manifest)
  const untrustedSnap = createCleanProductionSnapshot();
  const staffSalt = 'STAFF_SALT_NEG';
  const staffHash = await hashPinWithSaltAsync('Staff#2026', staffSalt, PIN_KDF_ITERATIONS);
  untrustedSnap.users = [
    {
      id: 'USR-STAFF-NEG',
      fullName: 'موظف قائم',
      username: 'staff_neg',
      roleId: 'ROLE-BOOKING',
      pinHash: staffHash,
      pinSalt: staffSalt,
      recoveryKeyHash: await hashRecoveryKeyAsync('IRM-STAFF-NOT-ADMIN-1111', staffSalt),
      recoveryKeySalt: staffSalt,
      isActive: true,
      accountStatus: 'ACTIVE',
      mustChangePin: false,
      isDefaultCredential: false,
      isSeedAccount: false,
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: '2026-10-10T10:00:00.000Z',
      updatedAt: '2026-10-10T10:00:00.000Z',
    },
  ];
  untrustedSnap.customers = [
    {
      id: 'CUST-PROTECTED-01',
      code: 'CUST-PROTECTED-01',
      type: 'TRAVEL_AGENCY',
      fullName: 'وكالة العميل المحمي',
      tradeName: 'العميل المحمي',
      legalName: 'وكالة العميل المحمي',
      contactPerson: 'عمر',
      phone: '+966501234567',
      email: 'cust@protected.example',
      country: 'SA',
      city: 'مكة',
      address: 'مكة',
      idDocumentNumber: 'CR-999',
      preferredCurrency: 'SAR',
      paymentTerms: 'آجل',
      creditLimit: 25000,
      notes: '',
      isActive: true,
      version: 1,
      createdAt: '2026-10-10',
    },
  ];
  untrustedSnap.systemMigrationMetadata = {
    schemaVersion: 43,
    usersAndRolesSeededVersion: 1,
    permissionCatalogMigratedVersion: 1,
    demoOperationalDataCleanedVersion: 1,
    isCleanProductionMode: true,
    firstRunAdminCompleted: true,
    appliedMigrations: ['MIGRATION_V1_INITIAL_ROLES_USERS'],
    lastMigratedAt: '2026-10-10T10:00:00.000Z',
  };

  // Attacker crafts BOTH an unencrypted archive AND an arbitrary encrypted archive with caller-selected passphrase
  const attackerSnap = await buildExistingAdminSnapshot({
    username: 'attacker_admin',
    pin: 'EvilAdmin#2026',
  });
  const unencryptedArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: attackerSnap,
  });
  const attackerEncryptedArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: attackerSnap,
    passphrase: 'CallerSelectedPass2026!',
  });

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: untrustedSnap }, async (store) => {
    const repo = new IrmRepository();
    await repo.init();
    assert.equal(repo.getAuthBootstrapStatus().state, 'RECOVERY_REQUIRED');

    // Probe A: Unencrypted .irmbak without passphrase MUST be rejected
    const plainNoPass = await repo.restoreBackupDuringRecovery({
      archiveBuffer: unencryptedArchive.binaryBuffer,
    });
    assert.equal(plainNoPass.success, false);
    assert.equal(plainNoPass.code, 'UNENCRYPTED_ARCHIVE_REJECTED');

    // Probe B: Unencrypted .irmbak even WITH dummy passphrase MUST be rejected
    const plainWithPass = await repo.restoreBackupDuringRecovery({
      archiveBuffer: unencryptedArchive.binaryBuffer,
      passphrase: 'DummyPassword',
    });
    assert.equal(plainWithPass.success, false);
    assert.equal(plainWithPass.code, 'UNENCRYPTED_ARCHIVE_REJECTED');

    // Probe C: Arbitrary encrypted .irmbak with caller-selected passphrase MUST be suspended/rejected
    const arbitraryEncrypted = await repo.restoreBackupDuringRecovery({
      archiveBuffer: attackerEncryptedArchive.binaryBuffer,
      passphrase: 'CallerSelectedPass2026!',
    });
    assert.equal(arbitraryEncrypted.success, false);
    assert.equal(arbitraryEncrypted.code, 'RECOVERY_SUSPENDED');

    // Probe D: Non-admin staff recoveryKey MUST NOT authorize pre-auth admin restoration
    const staffKeyAttempt = await repo.restoreBackupDuringRecovery({
      archiveBuffer: attackerEncryptedArchive.binaryBuffer,
      passphrase: 'CallerSelectedPass2026!',
      recoveryKey: 'IRM-STAFF-NOT-ADMIN-1111',
    });
    assert.equal(staffKeyAttempt.success, false);
    assert.equal(staffKeyAttempt.code, 'RECOVERY_SUSPENDED');

    // Verify existing DB remained 100% unmodified and still in RECOVERY_REQUIRED
    assert.equal(repo.getAuthBootstrapStatus().state, 'RECOVERY_REQUIRED');
    const persisted = store.get('IRM_SQLITE_WAL_SNAPSHOT_V1') as IrmDatabaseSnapshot;
    assert.equal(persisted.users.length, 1);
    assert.equal(persisted.users[0].username, 'staff_neg');
    assert.equal(persisted.customers.length, 1);
    assert.equal(persisted.customers[0].id, 'CUST-PROTECTED-01');
  });

  // 2) Existing DB WITH an admin trust anchor still rejects arbitrary encrypted archive without valid owner authorization
  const ownerRecoveryKey = 'IRM-7711-2233-9900';
  const adminSalt = generatePinSalt();
  const anchoredSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerPass#2026',
    withCommercialRecords: true,
  });
  anchoredSnap.users[0].isActive = false;
  anchoredSnap.users[0].accountStatus = 'SUSPENDED';
  anchoredSnap.users[0].recoveryKeyHash = await hashRecoveryKeyAsync(ownerRecoveryKey, adminSalt);
  anchoredSnap.users[0].recoveryKeySalt = adminSalt;

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: anchoredSnap }, async (store) => {
    const repo = new IrmRepository();
    await repo.init();
    assert.equal(repo.getAuthBootstrapStatus().state, 'RECOVERY_REQUIRED');

    // Unencrypted still rejected
    const plainAttempt = await repo.restoreBackupDuringRecovery({
      archiveBuffer: unencryptedArchive.binaryBuffer,
      recoveryKey: ownerRecoveryKey,
    });
    assert.equal(plainAttempt.success, false);
    assert.equal(plainAttempt.code, 'UNENCRYPTED_ARCHIVE_REJECTED');

    // Arbitrary encrypted archive WITHOUT recoveryKey or registered manifest MUST fail
    const noAuthAttempt = await repo.restoreBackupDuringRecovery({
      archiveBuffer: attackerEncryptedArchive.binaryBuffer,
      passphrase: 'CallerSelectedPass2026!',
    });
    assert.equal(noAuthAttempt.success, false);
    assert.equal(noAuthAttempt.code, 'RECOVERY_AUTHORIZATION_REQUIRED');

    // Arbitrary encrypted archive WITH wrong recoveryKey MUST fail
    const badKeyAttempt = await repo.restoreBackupDuringRecovery({
      archiveBuffer: attackerEncryptedArchive.binaryBuffer,
      passphrase: 'CallerSelectedPass2026!',
      recoveryKey: 'IRM-0000-0000-0000',
    });
    assert.equal(badKeyAttempt.success, false);
    assert.equal(badKeyAttempt.code, 'RECOVERY_AUTHORIZATION_FAILED');

    // Existing ybfarhate account and commercial customer remain untouched
    const persisted = store.get('IRM_SQLITE_WAL_SNAPSHOT_V1') as IrmDatabaseSnapshot;
    assert.equal(persisted.users[0].username, 'ybfarhate');
    assert.equal(persisted.customers[0].id, 'CUST-YBF-001');
  });
});

test('REG-11: Pre-authentication bootstrap API returns only minimal state tags and exposes zero account or commercial data', async () => {
  const existingSnap = await buildExistingAdminSnapshot({
    username: 'ybfarhate',
    pin: 'OwnerSecret#2026',
    withCommercialRecords: true,
  });

  await withIsolatedStorage({ IRM_SQLITE_WAL_SNAPSHOT_V1: existingSnap }, async () => {
    const repo = new IrmRepository();
    await repo.init();

    const bootstrap = repo.getAuthBootstrapStatus();
    const serialized = JSON.stringify(bootstrap);

    assert.deepEqual(Object.keys(bootstrap), ['state']);
    assert.equal(bootstrap.state, 'LOGIN_REQUIRED');
    assert.equal(serialized.includes('ybfarhate'), false);
    assert.equal(serialized.includes('USR-ADMIN'), false);
    assert.equal(serialized.includes('PBKDF2'), false);
    assert.equal(serialized.includes('CUST-YBF'), false);
    assert.equal(serialized.includes('الضيافة المكية'), false);
  });
});

test('REG-12: Concurrent completeFirstRunAdminSetup calls serialize cleanly so only one initial administrator can be created', async () => {
  await withIsolatedStorage({}, async () => {
    const repo = new IrmRepository();
    await repo.init();

    const [first, second] = await Promise.all([
      repo.completeFirstRunAdminSetup({
        fullName: 'المدير الأول',
        username: 'owner_one',
        pin: 'FirstOwner#2026',
        confirmPin: 'FirstOwner#2026',
      }),
      repo.completeFirstRunAdminSetup({
        fullName: 'المدير المنافس',
        username: 'owner_two',
        pin: 'SecondOwner#2026',
        confirmPin: 'SecondOwner#2026',
      }),
    ]);

    const successes = [first, second].filter((r) => r.success);
    const failures = [first, second].filter((r) => !r.success);

    assert.equal(successes.length, 1, 'Exactly one concurrent first-run setup call may succeed');
    assert.equal(failures.length, 1, 'Second concurrent first-run setup call must be rejected');
    assert.equal(failures[0].code, 'ADMIN_ALREADY_EXISTS');
    assert.equal(repo.getSnapshot().users.length, 1);
    assert.equal(repo.getSnapshot().users[0].username, successes[0].activeUser?.username);
    assert.equal(repo.getAuthBootstrapStatus().state, 'LOGIN_REQUIRED');
  });
});
