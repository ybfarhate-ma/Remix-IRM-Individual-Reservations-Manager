import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import {
  createCleanProductionSnapshot,
  createInitialSeedSnapshot,
} from '../repositories/seedData';
import {
  hashPinWithSalt,
  hashPinWithSaltAsync,
  legacyHashPinWithSalt,
  parsePinHashMetadata,
  PIN_KDF_ITERATIONS,
  verifyPinHash,
  verifyPinHashAsync,
} from './securityService';
import { RecentItemsService } from './recentItemsService';
import {
  EXPLICIT_FINANCIAL_APPROVAL_PERMISSIONS,
  roleHasSinglePermission,
} from './permissionCatalog';
import { googleDriveAuthService } from './googleDriveAuthService';

// ============================================================================
// COMMAND 42 — COMPLETE USER & ROLE MANAGEMENT, AUTH HARDENING & DATA SAFETY
// Comprehensive Deterministic Unit & Integration Verification Suite
// ============================================================================

test('C42-01 (AUTH-03): Real RFC 2898 PBKDF2-HMAC-SHA256 at 600,000 iterations with sync/async parity and zero silent clamping', async () => {
  assert.equal(PIN_KDF_ITERATIONS, 600_000);
  const salt = 'TEST_SALT_C42_PARITY';
  const pin = '73915';

  const asyncHash = await hashPinWithSaltAsync(pin, salt, PIN_KDF_ITERATIONS);
  const syncHash = hashPinWithSalt(pin, salt, PIN_KDF_ITERATIONS);

  assert.equal(asyncHash, syncHash, 'Async WebCrypto PBKDF2 and Sync PBKDF2 must produce identical RFC 2898 digests');
  assert.ok(asyncHash.startsWith('PBKDF2_SHA256_V1$600000$'));

  const meta = parsePinHashMetadata(asyncHash);
  assert.equal(meta.algorithm, 'PBKDF2-HMAC-SHA256');
  assert.equal(meta.iterations, 600_000);

  assert.equal((await verifyPinHashAsync(pin, asyncHash, salt)).valid, true);
  assert.equal((await verifyPinHashAsync('00000', asyncHash, salt)).valid, false);
  assert.equal(verifyPinHash(pin, syncHash, salt), true);
  assert.equal(verifyPinHash('00000', syncHash, salt), false);
});

test('C42-02 (AUTH-03): Legacy SHA-256 hash verifies for backward compatibility and auto-upgrades to 600,000-iteration PBKDF2 on login', async () => {
  const seed = createInitialSeedSnapshot();
  const legacySalt = 'LEGACY_SALT_2025';
  const legacyDigest = legacyHashPinWithSalt('4321', legacySalt);
  assert.equal(legacyDigest.length, 64);

  const u = seed.users.find((x) => x.id === 'USR-01')!;
  u.pinSalt = legacySalt;
  u.pinHash = legacyDigest;

  const repo = new IrmRepository(seed);
  assert.equal(repo.getCredentialSecurityMetadata('USR-01')?.iterations, 1);

  const loginRes = await repo.verifyPinAndLogin('4321', 'USR-01');
  assert.equal(loginRes.success, true);
  assert.equal(loginRes.upgradedHash, true);

  const upgradedMeta = repo.getCredentialSecurityMetadata('USR-01');
  assert.equal(upgradedMeta?.algorithm, 'PBKDF2-HMAC-SHA256');
  assert.equal(upgradedMeta?.iterations, 600_000);
});

test('C42-03 (AUTH-02): Unauthenticated state has null activeUser, rejects mutations, and redacts credential secrets from getSnapshot()', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());

  // Must start completely unauthenticated (zero silent fallback to users[0])
  assert.equal(repo.hasValidAuthenticatedSession(), false);
  assert.equal(repo.getActiveSession(), null);
  assert.equal(repo.getActiveUser(), null);
  assert.equal(repo.getActiveRole(), undefined);
  assert.equal(repo.hasPermission(['VIEW_DASHBOARD']), false);
  assert.equal(repo.canAccessModule('DASHBOARD'), false);

  // Credential secrets MUST be redacted from public getSnapshot()
  const snap = repo.getSnapshot();
  for (const user of snap.users) {
    assert.equal(user.pinHash, '', `pinHash must be redacted for ${user.id}`);
    assert.equal(user.pinSalt, '', `pinSalt must be redacted for ${user.id}`);
    assert.equal(user.recoveryKeyHash ?? '', '', `recoveryKeyHash must be redacted for ${user.id}`);
    assert.equal(user.recoveryKeySalt ?? '', '', `recoveryKeySalt must be redacted for ${user.id}`);
  }

  // Protected mutations must fail without an authenticated session
  const unauthCreateUser = await repo.createUser({
    fullName: 'Unauthorized Attempt',
    username: 'unauth_user',
    roleId: 'ROLE-BOOKING',
    initialPin: '5678',
    reason: 'Should fail',
  });
  assert.equal(unauthCreateUser.success, false);
});

test('C42-04 (AUTH-04): Unified lockout enforcement (5 failures = 15s) across verifyPinAndLogin() and switchActiveUser()', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());

  // 5 failed login attempts on USR-02 -> 15s progressive lockout
  for (let i = 0; i < 5; i++) {
    const res = await repo.verifyPinAndLogin('9999', 'USR-02');
    assert.equal(res.success, false);
  }
  const lockedLogin = await repo.verifyPinAndLogin('1234', 'USR-02');
  assert.equal(lockedLogin.success, false);
  assert.equal(lockedLogin.lockedSeconds, 15, 'USR-02 must be locked (15s) after 5 failed login attempts');

  // Log in as USR-01 and try switching to USR-02 with the VALID PIN -> must STILL be blocked by lockout
  const adminLogin = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(adminLogin.success, true);

  const lockedSwitch = await repo.switchActiveUser('USR-02', '1234');
  assert.equal(lockedSwitch.success, false);
  assert.equal(lockedSwitch.lockedSeconds, 15, 'switchActiveUser must obey the exact same lockout state');

  // 5 failed attempts via switchActiveUser against USR-03 must also trigger lockout
  for (let i = 0; i < 5; i++) {
    const swFail = await repo.switchActiveUser('USR-03', '0000');
    assert.equal(swFail.success, false);
  }
  const lockedSwitchUsr03 = await repo.switchActiveUser('USR-03', '1234');
  assert.equal(lockedSwitchUsr03.success, false);
  assert.equal(lockedSwitchUsr03.lockedSeconds, 15);

  // Admin can unlock USR-02 and switch succeeds immediately
  const unlockRes = await repo.unlockLockedUserAccount('USR-02', 'فك القفل بعد التحقق الإداري');
  assert.equal(unlockRes.success, true);
  const swAfterUnlock = await repo.switchActiveUser('USR-02', '1234');
  assert.equal(swAfterUnlock.success, true);
  assert.equal(repo.getActiveUser()?.id, 'USR-02');
});

test('C42-05 (AUTH-05): One-time recovery key requires current PIN reauth and invalidates immediately after single use', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());

  // Generating recovery key while unauthenticated must fail
  const unauthGen = await repo.generateOneTimeRecoveryKey('1234');
  assert.equal(unauthGen.success, false);

  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Wrong current PIN during recovery key generation must fail
  const wrongPinGen = await repo.generateOneTimeRecoveryKey('9999');
  assert.equal(wrongPinGen.success, false);

  // Correct current PIN generates one-time recovery key
  const genRes = await repo.generateOneTimeRecoveryKey('1234');
  assert.equal(genRes.success, true);
  assert.ok(genRes.recoveryKey && genRes.recoveryKey.startsWith('IRM-'));
  const recoveryKey = genRes.recoveryKey!;

  await repo.logout();

  // First use succeeds and changes PIN
  const firstReset = await repo.resetPinWithRecovery(recoveryKey, '5678', '5678', 'USR-01');
  assert.equal(firstReset.success, true);
  assert.equal(repo.hasConfiguredRecoveryKey('USR-01'), false, 'Recovery key must be invalidated immediately after use');

  // Second replay with the exact same recovery key MUST fail
  const replayReset = await repo.resetPinWithRecovery(recoveryKey, '9012', '9012', 'USR-01');
  assert.equal(replayReset.success, false);

  // Verify new PIN works
  const loginNewPin = await repo.verifyPinAndLogin('5678', 'USR-01');
  assert.equal(loginNewPin.success, true);
});

test('C42-06 (AUTH-05): Google Auth PIN recovery enforces boundGoogleEmail and prevents role elevation', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Bind Google email to USR-01 with current PIN reauth
  const bindWrongPin = await repo.bindGoogleRecoveryEmail('admin@agency.example', '0000');
  assert.equal(bindWrongPin.success, false);

  const bindOk = await repo.bindGoogleRecoveryEmail('admin@agency.example', '1234');
  assert.equal(bindOk.success, true);

  await repo.logout();

  const origRequestToken = googleDriveAuthService.requestAccessToken.bind(googleDriveAuthService);
  const origIsValid = googleDriveAuthService.isValidOAuthToken.bind(googleDriveAuthService);
  let mockedEmail = 'other@evil.example';

  (googleDriveAuthService as any).isValidOAuthToken = () => true;
  (googleDriveAuthService as any).requestAccessToken = async () => ({
    accessToken: 'ya29.TEST_VERIFIED_TOKEN_1234567890',
    profile: {
      email: mockedEmail,
      name: 'Test Google Account',
      connectedAt: new Date().toISOString(),
    },
  });

  try {
    // Recovery attempt with mismatched email must fail
    mockedEmail = 'other@evil.example';
    const mismatchRes = await repo.resetPinWithGoogleAuth('6543', '6543', 'USR-01');
    assert.equal(mismatchRes.success, false);

    // Recovery attempt against USR-02 (no bound email) must fail
    mockedEmail = 'admin@agency.example';
    const unboundRes = await repo.resetPinWithGoogleAuth('6543', '6543', 'USR-02');
    assert.equal(unboundRes.success, false);

    // Recovery attempt with matching bound email succeeds without changing role or auto-unlocking
    mockedEmail = 'ADMIN@agency.example';
    const okReset = await repo.resetPinWithGoogleAuth('6543', '6543', 'USR-01');
    assert.equal(okReset.success, true);
    assert.equal(repo.hasValidAuthenticatedSession(), false, 'PIN reset must require fresh PIN login rather than bypassing lock');
    assert.equal(repo.getSnapshot().users.length, 0, 'Section 5: Unauthenticated getSnapshot() must redact users list');

    const loginAfter = await repo.verifyPinAndLogin('6543', 'USR-01');
    assert.equal(loginAfter.success, true);
    assert.equal(repo.getSnapshot().users.find((u) => u.id === 'USR-01')?.roleId, 'ROLE-ADMIN');
  } finally {
    (googleDriveAuthService as any).requestAccessToken = origRequestToken;
    (googleDriveAuthService as any).isValidOAuthToken = origIsValid;
  }
});

test('C42-07 (Section 4): Complete User CRUD, Last Active Admin protection, historical reference archive vs delete, and mandatory PIN change', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Last Active Admin protection: cannot suspend, archive, demote, or delete the sole active admin (USR-01)
  const suspendSoleAdmin = await repo.setUserAccountStatus({
    targetUserId: 'USR-01',
    status: 'SUSPENDED',
    reason: 'Test suspend sole admin',
  });
  assert.equal(suspendSoleAdmin.success, false);

  const demoteSoleAdmin = await repo.updateUser({
    targetUserId: 'USR-01',
    roleId: 'ROLE-BOOKING',
    reason: 'Test demote sole admin',
  });
  assert.equal(demoteSoleAdmin.success, false);

  const deleteSoleAdmin = await repo.deleteOrArchiveUser('USR-01', 'Test delete sole admin');
  assert.equal(deleteSoleAdmin.success, false);

  // Create a new user with mustChangePin = true
  const createRes = await repo.createUser({
    fullName: 'نادية بنعلي',
    username: 'nadia_ops',
    jobTitle: 'منسقة حجوزات',
    emailOrPhone: 'nadia@agency.ma',
    roleId: 'ROLE-BOOKING',
    initialPin: '4455',
    mustChangePin: true,
    reason: 'توظيف موظفة حجوزات جديدة',
  });
  assert.equal(createRes.success, true);
  assert.ok(createRes.user?.id);
  const newUserId = createRes.user!.id;

  // Duplicate username rejected
  const dupRes = await repo.createUser({
    fullName: 'مكرر',
    username: 'NADIA_OPS',
    roleId: 'ROLE-BOOKING',
    initialPin: '7788',
    reason: 'Duplicate test',
  });
  assert.equal(dupRes.success, false);

  // Edit user details
  const editRes = await repo.updateUser({
    targetUserId: newUserId,
    fullName: 'نادية بنعلي الإدريسي',
    jobTitle: 'مشرفة حجوزات',
    reason: 'تحديث المسمى الوظيفي',
  });
  assert.equal(editRes.success, true);
  assert.equal(repo.getSnapshot().users.find((u) => u.id === newUserId)?.fullName, 'نادية بنعلي الإدريسي');

  // Switch to new user -> requiresPinChange = true
  const loginNew = await repo.switchActiveUser(newUserId, '4455');
  assert.equal(loginNew.success, true);
  assert.equal(loginNew.requiresPinChange, true);

  // Complete mandatory PIN change (rejects same PIN, accepts new PIN)
  const samePinChange = await repo.completeMandatoryPinChange('4455', '4455', '4455');
  assert.equal(samePinChange.success, false);

  const goodPinChange = await repo.completeMandatoryPinChange('4455', '8899', '8899');
  assert.equal(goodPinChange.success, true);
  assert.equal(repo.getActiveUser()?.mustChangePin, false);

  // Switch back to Admin
  await repo.switchActiveUser('USR-01', '1234');

  // Admin reset PIN for new user
  const adminReset = await repo.adminResetUserPin({
    targetUserId: newUserId,
    temporaryPin: '2233',
    requireChangeOnNextLogin: true,
    reason: 'إعادة تعيين إداري',
  });
  assert.equal(adminReset.success, true);

  // Suspend user -> suspended user cannot log in
  const susp = await repo.setUserAccountStatus({
    targetUserId: newUserId,
    status: 'SUSPENDED',
    reason: 'إجازة مفتوحة',
  });
  assert.equal(susp.success, true);
  const loginSuspended = await repo.switchActiveUser(newUserId, '2233');
  assert.equal(loginSuspended.success, false);

  // User with historical audit references must be ARCHIVED (not hard-deleted)
  const archiveReferenced = await repo.deleteOrArchiveUser(newUserId, 'إنهاء خدمة مع حفظ الأثر التاريخي');
  assert.equal(archiveReferenced.success, true);
  assert.equal(archiveReferenced.actionTaken, 'ARCHIVED');
  const archivedRec = repo.getSnapshot().users.find((u) => u.id === newUserId);
  assert.equal(archivedRec?.accountStatus, 'ARCHIVED');
  assert.equal(archivedRec?.isActive, false);

  // Brand-new temporary user archive/delete check
  const createUnused = await repo.createUser({
    fullName: 'حساب مؤقت',
    username: 'temp_user_c42',
    roleId: 'ROLE-BOOKING',
    initialPin: '1122',
    reason: 'Temporary test user',
  });
  assert.equal(createUnused.success, true);
  const delUnused = await repo.deleteOrArchiveUser(createUnused.user!.id, 'Cleanup temporary account');
  assert.equal(delUnused.success, true);
  assert.ok(delUnused.actionTaken === 'DELETED' || delUnused.actionTaken === 'ARCHIVED');
});

test('C42-08 (Section 5): Role & Permission Group CRUD, privilege escalation prevention, and strict separation of duties', async () => {
  // Separation of duties unit check: MANAGE_SETTINGS and ALL_MODULES must NEVER implicitly satisfy explicit financial approvals
  for (const explicitPerm of EXPLICIT_FINANCIAL_APPROVAL_PERMISSIONS) {
    assert.equal(
      roleHasSinglePermission(['MANAGE_SETTINGS'], explicitPerm),
      false,
      `MANAGE_SETTINGS must NOT implicitly satisfy ${explicitPerm}`
    );
    assert.equal(
      roleHasSinglePermission(['ALL_MODULES'], explicitPerm),
      false,
      `ALL_MODULES must NOT implicitly satisfy ${explicitPerm}`
    );
    assert.equal(
      roleHasSinglePermission([explicitPerm], explicitPerm),
      true,
      `Explicit grant of ${explicitPerm} must succeed`
    );
  }

  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Create custom role
  const createRoleRes = await repo.createRole({
    nameAr: 'مشرف حجوزات بدون مالية',
    nameEn: 'Booking Supervisor',
    descriptionAr: 'دور مخصص لإدارة الحجوزات والتقارير التشغيلية فقط',
    permissions: ['VIEW_DASHBOARD', 'MANAGE_RESERVATIONS', 'VIEW_INVENTORY', 'MANAGE_OPERATIONS'],
    reason: 'تخصيص صلاحيات فريق الحجوزات',
  });
  assert.equal(createRoleRes.success, true);
  const customRoleId = createRoleRes.role!.id;

  // Duplicate role
  const dupRoleRes = await repo.duplicateRole({
    sourceRoleId: customRoleId,
    newNameAr: 'مشرف حجوزات فرعي',
    descriptionAr: 'نسخ الدور للفروع',
  });
  assert.equal(dupRoleRes.success, true);
  const dupRoleId = dupRoleRes.role!.id;

  // Privilege escalation prevention: give a custom sub-admin role ROLES_MANAGE without APPROVE_FINANCE
  const subAdminRole = await repo.createRole({
    nameAr: 'مدير صلاحيات فرعي',
    nameEn: 'Sub Role Manager',
    permissions: ['VIEW_DASHBOARD', 'ROLES_MANAGE', 'USERS_VIEW', 'USERS_MANAGE'],
    reason: 'إدارة المستخدمين بدون صلاحيات مالية',
  });
  assert.equal(subAdminRole.success, true);

  const subAdminUser = await repo.createUser({
    fullName: 'سعيد المشرف',
    username: 'saeed_subadmin',
    roleId: subAdminRole.role!.id,
    initialPin: '3344',
    mustChangePin: false,
    reason: 'مشرف مستخدمين محدود',
  });
  assert.equal(subAdminUser.success, true);

  // Switch to sub-admin and attempt to create a role with APPROVE_FINANCE (which they don't hold!) -> MUST BE BLOCKED
  await repo.switchActiveUser(subAdminUser.user!.id, '3344');
  const escalationAttempt = await repo.createRole({
    nameAr: 'دور تصعيد غير مشروع',
    permissions: ['VIEW_DASHBOARD', 'APPROVE_FINANCE'],
    reason: 'Escalation attempt',
  });
  assert.equal(escalationAttempt.success, false, 'Privilege escalation via role creation must be blocked');

  // Attempt to assign ROLE-ADMIN (which has permissions the caller doesn't hold) to a user -> MUST BE BLOCKED
  const userEscalation = await repo.updateUser({
    targetUserId: 'USR-02',
    roleId: 'ROLE-ADMIN',
    reason: 'Attempt to elevate USR-02 to admin',
  });
  assert.equal(userEscalation.success, false, 'Privilege escalation via user role assignment must be blocked');

  // Switch back to Admin and test role retirement/deletion with user reassignment
  await repo.switchActiveUser('USR-01', '1234');
  const delEmptyCustom = await repo.retireOrDeleteRole({
    roleId: dupRoleId,
    reason: 'تنظيف دور غير مستخدم',
  });
  assert.equal(delEmptyCustom.success, true);

  // Assign USR-02 to customRoleId, then retire customRoleId with reassignment back to ROLE-BOOKING
  await repo.updateUser({ targetUserId: 'USR-02', roleId: customRoleId, reason: 'Assign custom role' });
  const retireWithoutReassign = await repo.retireOrDeleteRole({
    roleId: customRoleId,
    reason: 'Try without reassign',
  });
  assert.equal(retireWithoutReassign.success, false);

  const retireWithReassign = await repo.retireOrDeleteRole({
    roleId: customRoleId,
    reassignUsersToRoleId: 'ROLE-BOOKING',
    reason: 'Reassign and retire',
  });
  assert.equal(retireWithReassign.success, true);
  assert.equal(repo.getSnapshot().users.find((u) => u.id === 'USR-02')?.roleId, 'ROLE-BOOKING');
});

test('C42-09 (Section 5.4): Financial account mutation requires explicit APPROVE_FINANCE (MANAGE_SETTINGS + ALL_MODULES alone is denied)', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Create a role with MANAGE_SETTINGS + ALL_MODULES but WITHOUT APPROVE_FINANCE
  const settingsOnlyRole = await repo.createRole({
    nameAr: 'مدير إعدادات بدون اعتماد مالي',
    permissions: ['VIEW_DASHBOARD', 'MANAGE_SETTINGS', 'ALL_MODULES'],
    reason: 'فصل الصلاحيات المالية عن إعدادات النظام',
  });
  assert.equal(settingsOnlyRole.success, true);

  const settingsOnlyUser = await repo.createUser({
    fullName: 'إعدادات فقط',
    username: 'settings_only_c42',
    roleId: settingsOnlyRole.role!.id,
    initialPin: '5566',
    mustChangePin: false,
    reason: 'اختبار فصل الصلاحيات',
  });
  assert.equal(settingsOnlyUser.success, true);

  await repo.switchActiveUser(settingsOnlyUser.user!.id, '5566');

  // Attempting to create a financial account must be rejected without explicit APPROVE_FINANCE
  const deniedAcc = await repo.createFinancialAccount({
    code: 'CASH-UNAUTH-01',
    nameAr: 'صندوق غير مصرح',
    accountType: 'CASH',
    currency: 'SAR',
    bankName: '',
    ibanOrAccountNumber: '',
    openingBalance: 1000,
  });
  assert.equal(deniedAcc.success, false);
  assert.ok(deniedAcc.messageAr.includes('APPROVE_FINANCE') || deniedAcc.messageAr.includes('رفض الصلاحية'));
});

test('C42-10 (Section 6 & 7): Versioned idempotent migrations preserve role customizations, keep clean production clean, and disable conflict simulation mutation', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');

  // Customize ROLE-BOOKING permissions and confirm subsequent commits do NOT overwrite them
  const customBookingPerms = ['VIEW_DASHBOARD', 'MANAGE_RESERVATIONS', 'VIEW_INVENTORY'];
  const updRole = await repo.updateRole({
    roleId: 'ROLE-BOOKING',
    permissions: customBookingPerms,
    reason: 'تخصيص صلاحيات موظف الحجوزات',
  });
  assert.equal(updRole.success, true);

  // Trigger another commit and verify ROLE-BOOKING keeps exact customized permissions
  await repo.saveBusinessProfile({
    ...repo.getSnapshot().businessProfile,
    tradeNameEn: 'IRM Pro Verified Enterprise',
  });
  const afterCommitRole = repo.getSnapshot().roles.find((r) => r.id === 'ROLE-BOOKING');
  assert.deepEqual(afterCommitRole?.permissions, customBookingPerms);

  // Clean production mode: clear seed data and verify zero demo reservations remain & clean production flag persists
  const clearRes = await repo.clearSeedDataKeepProduction();
  assert.ok(clearRes.clearedSeedReservations >= 1);
  const cleanSnap = repo.getSnapshot();
  assert.equal(cleanSnap.reservations.length, 0);
  assert.equal(cleanSnap.systemMigrationMetadata?.isCleanProductionMode, true);
  assert.equal(cleanSnap.systemMigrationMetadata?.demoOperationalDataCleanedVersion, 1);

  // Verify createCleanProductionSnapshot starts cleanly with 0 demo reservations and needsFirstRunAdminSetup = true
  const freshProdRepo = new IrmRepository(createCleanProductionSnapshot());
  assert.equal(freshProdRepo.getSnapshot().reservations.length, 0);
  assert.equal(freshProdRepo.needsFirstRunAdminSetup(), true);

  const firstAdmin = await freshProdRepo.completeFirstRunAdminSetup({
    fullName: 'المدير الأول للإنتاج',
    username: 'prod_admin',
    pin: '7744',
    confirmPin: '7744',
    jobTitle: 'المدير العام',
  });
  assert.equal(firstAdmin.success, true);
  assert.equal(freshProdRepo.needsFirstRunAdminSetup(), false);
  assert.equal(freshProdRepo.hasValidAuthenticatedSession(), true);
  assert.equal(freshProdRepo.getActiveUser()?.username, 'prod_admin');

  // Verify createSimulatedInventoryConflictBooking() is disabled and does NOT mutate production reservations
  const beforeResCount = repo.getSnapshot().reservations.length;
  const simRes = await repo.createSimulatedInventoryConflictBooking();
  assert.equal(simRes.success, false);
  assert.equal(simRes.reservation, undefined);
  assert.equal(repo.getSnapshot().reservations.length, beforeResCount);
});

test('C42-11 (Section 8.3): Per-user RecentItemsService isolation prevents cross-user history leakage', () => {
  // Mock window.localStorage in Node environment
  const store = new Map<string, string>();
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };

  try {
    // Unauthenticated returns empty list
    RecentItemsService.setActiveUserContext(null);
    assert.deepEqual(RecentItemsService.getRecentItems(), []);

    // User 1 adds finance and reservation recent items
    RecentItemsService.setActiveUserContext('USR-01');
    RecentItemsService.addRecentItem({
      id: 'FINANCE-CUST-01',
      title: 'كشف حساب سري',
      subtitle: 'SAR',
      module: 'FINANCE',
      recordId: 'CUST-01',
    });
    RecentItemsService.addRecentItem({
      id: 'RESERVATIONS-RES-01',
      title: 'حجز عميل',
      subtitle: 'فندق مكة',
      module: 'RESERVATIONS',
      recordId: 'RES-01',
    });

    assert.equal(RecentItemsService.getRecentItems().length, 2);

    // Switching to User 2 MUST NOT expose User 1's recent items
    RecentItemsService.setActiveUserContext('USR-02');
    assert.deepEqual(RecentItemsService.getRecentItems(), []);

    // Even if User 1 calls with restricted allowedModules, FINANCE is filtered out
    const filteredForLimited = RecentItemsService.getRecentItems('USR-01', new Set(['RESERVATIONS']));
    assert.equal(filteredForLimited.length, 1);
    assert.equal(filteredForLimited[0].module, 'RESERVATIONS');
  } finally {
    (globalThis as any).window = prevWindow;
    RecentItemsService.setActiveUserContext(null);
  }
});

test('C42-12 (AUTH-03 Compat): Pre-COMMAND-42 clamped, 4-part, and raw-hex-salt PBKDF2 hashes verify once and auto-upgrade to genuine 600,000-iteration RFC 2898 PBKDF2', async () => {
  const seed = createInitialSeedSnapshot();
  const legacySalt = 'PRE42_CLAMPED_SALT';
  // 1. Simulate pre-COMMAND-42 bug: header claimed 600000 iterations, but actual PBKDF2 digest ran only 4096 rounds
  const real4096 = await hashPinWithSaltAsync('1234', legacySalt, 4096);
  const clampedHex = real4096.split('$')[2];
  const fakeHeaderHash = `PBKDF2_SHA256_V1$600000$${clampedHex}`;

  const u = seed.users.find((x) => x.id === 'USR-01')!;
  u.pinSalt = legacySalt;
  u.pinHash = fakeHeaderHash;

  const repo = new IrmRepository(seed);

  // Wrong PIN must still fail
  const wrongLogin = await repo.verifyPinAndLogin('9999', 'USR-01');
  assert.equal(wrongLogin.success, false);

  // Real PIN verifies and immediately upgrades to genuine 600,000-iteration RFC 2898 PBKDF2 with fresh salt
  const okLogin = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(okLogin.success, true);
  assert.equal(okLogin.upgradedHash, true);

  // Subsequent login verifies cleanly against the upgraded 600,000-iteration hash (no further upgrade needed)
  await repo.logout();
  const secondLogin = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(secondLogin.success, true);
  assert.equal(secondLogin.upgradedHash, false);

  // 2. 4-part legacy PBKDF2 format (PBKDF2_SHA256_V1$<iter>$<salt>$<hex>) verifies and flags needsUpgrade
  const fourPartHash = `PBKDF2_SHA256_V1$4096$${legacySalt}$${clampedHex}`;
  const fourPartWrong = await verifyPinHashAsync('0000', fourPartHash, '');
  assert.equal(fourPartWrong.valid, false);
  const fourPartOk = await verifyPinHashAsync('1234', fourPartHash, '');
  assert.equal(fourPartOk.valid, true);
  assert.equal(fourPartOk.needsUpgrade, true);

  // 3. Raw hex-decoded salt PBKDF2 variant verifies and flags needsUpgrade while rejecting wrong PIN
  const hexSalt = '00112233445566778899aabbccddeeff';
  const rawSaltBytes = new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff]);
  const key = await globalThis.crypto.subtle.importKey('raw', new TextEncoder().encode('1234'), { name: 'PBKDF2' }, false, ['deriveBits']);
  const derived = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: rawSaltBytes, iterations: 10000, hash: 'SHA-256' }, key, 256)
  );
  const derivedHex = Array.from(derived).map((b) => b.toString(16).padStart(2, '0')).join('');
  const rawSaltHash = `PBKDF2_SHA256_V1$600000$${derivedHex}`;

  assert.equal((await verifyPinHashAsync('4321', rawSaltHash, hexSalt)).valid, false);
  const rawSaltOk = await verifyPinHashAsync('1234', rawSaltHash, hexSalt);
  assert.equal(rawSaltOk.valid, true);
  assert.equal(rawSaltOk.needsUpgrade, true);
});

test('C42-13: Progressive lockout tiers (15s, 30s, 60s, 120s max) and Alphanumeric Password authentication', async () => {
  // Test calculateLockoutSeconds function directly
  const { calculateLockoutSeconds, hashPinWithSalt } = await import('./securityService');
  assert.equal(calculateLockoutSeconds(4), 0);
  assert.equal(calculateLockoutSeconds(5), 15);
  assert.equal(calculateLockoutSeconds(9), 15);
  assert.equal(calculateLockoutSeconds(10), 30);
  assert.equal(calculateLockoutSeconds(14), 30);
  assert.equal(calculateLockoutSeconds(15), 60);
  assert.equal(calculateLockoutSeconds(19), 60);
  assert.equal(calculateLockoutSeconds(20), 120);
  assert.equal(calculateLockoutSeconds(25), 120);

  // Test Alphanumeric Password authentication for admin user (USR-01)
  const seed = createInitialSeedSnapshot();
  const adminUser = seed.users.find(u => u.id === 'USR-01')!;
  const newSalt = 'ALPHA_TEST_SALT';
  adminUser.pinSalt = newSalt;
  adminUser.pinHash = hashPinWithSalt('admin123', newSalt, 600000);

  const repo = new IrmRepository(seed);
  const loginAlpha = await repo.verifyPinAndLogin('admin123', 'USR-01');
  assert.equal(loginAlpha.success, true, 'Must successfully authenticate with alphanumeric password admin123');
  assert.equal(repo.getActiveUser()?.id, 'USR-01');
});



