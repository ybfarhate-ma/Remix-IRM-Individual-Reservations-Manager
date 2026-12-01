import test from 'node:test';
import assert from 'node:assert/strict';
import { createCleanProductionSnapshot, createInitialSeedSnapshot } from '../repositories/seedData';
import { simulationCenterEngine, SIMULATION_SCENARIOS_CATALOG } from './simulationCenterEngine';

test('C44-01: Simulation Center Catalog contains all 16 expected scenarios across categories', () => {
  assert.equal(SIMULATION_SCENARIOS_CATALOG.length, 16, 'Catalog should have all 16 simulation scenarios');
  const categories = new Set(SIMULATION_SCENARIOS_CATALOG.map((s) => s.category));
  assert.ok(categories.has('RESERVATIONS'), 'Should have reservation scenarios');
  assert.ok(categories.has('INVENTORY_CONTRACTS'), 'Should have inventory & contract scenarios');
  assert.ok(categories.has('FINANCE'), 'Should have finance scenarios');
  assert.ok(categories.has('TAXES_COMMISSIONS'), 'Should have taxes & commissions scenarios');
  assert.ok(categories.has('SECURITY_PERMISSIONS'), 'Should have security scenarios');
  assert.ok(categories.has('PARTNER_RELATIONSHIPS'), 'Should have dual-role partner scenarios');
  assert.ok(categories.has('DOCUMENTS_ARCHIVE'), 'Should have documents & archive scenarios');
  assert.ok(categories.has('BACKUP_RESTORE'), 'Should have backup & restore scenarios');
});

test('C44-02: All 16 simulation scenarios execute real domain functions and leave production snapshot 100% untainted', async () => {
  simulationCenterEngine.clearHistory();
  const snapshot = createInitialSeedSnapshot();
  const initialSerialized = JSON.stringify(snapshot);

  for (const scenario of SIMULATION_SCENARIOS_CATALOG) {
    const res = await simulationCenterEngine.runScenarioSimulation(scenario.id, snapshot);
    assert.equal(
      res.success,
      true,
      `Scenario ${scenario.id} (${scenario.titleEn}) must succeed with real domain execution. Summary: ${res.summaryAr}`
    );
    assert.equal(res.sandboxUntainted, true, `Scenario ${scenario.id} must report sandboxUntainted = true`);
    assert.ok(
      Array.isArray(res.executedFunctions) && res.executedFunctions.length > 0,
      `Scenario ${scenario.id} must report the actual domain functions executed`
    );
    assert.ok(
      res.details.some((d) => d.includes('الدالة المنفذة') || d.includes('الدوال المنفذة')),
      `Scenario ${scenario.id} details must include executed domain function evidence`
    );
  }

  // Verify production snapshot was never mutated across all 16 scenario executions
  const finalSerialized = JSON.stringify(snapshot);
  assert.equal(
    finalSerialized,
    initialSerialized,
    'Production snapshot must remain 100% byte-identical after running all 16 simulations'
  );
  assert.equal(
    simulationCenterEngine.getDiagnosticHistory().length,
    16,
    'All 16 scenario runs must be recorded in diagnostic history'
  );
});

test('C44-03: Invalid or sabotaged fixtures in strict mode produce honest FAIL results (no fake PASS)', async () => {
  simulationCenterEngine.clearHistory();

  // 1. Unknown scenario ID must fail
  const cleanSnapshot = createCleanProductionSnapshot();
  const unknownRes = await simulationCenterEngine.runScenarioSimulation('SIM-NON-EXISTENT-99', cleanSnapshot);
  assert.equal(unknownRes.success, false, 'Unknown scenario ID must fail');

  // 2. Strict empty fixture lacking contracts/customers/reservations must fail honestly when domain preconditions are missing
  const scenariosRequiringEntities = [
    'SIM-RES-01',
    'SIM-RES-02',
    'SIM-INV-01',
    'SIM-INV-02',
    'SIM-FIN-01',
    'SIM-FIN-02',
    'SIM-TAX-02',
    'SIM-PRT-02',
    'SIM-DOC-02',
  ];

  for (const scenarioId of scenariosRequiringEntities) {
    const emptyFixture = createCleanProductionSnapshot();
    const res = await simulationCenterEngine.runScenarioSimulation(scenarioId, emptyFixture, {
      strictProvidedFixture: true,
    });
    assert.equal(
      res.success,
      false,
      `Scenario ${scenarioId} must FAIL honestly when executed with an invalid/empty strict fixture instead of returning a fake PASS`
    );
  }

  // 3. Sabotaged RBAC fixture where restricted role ROLE-BOOKING is granted USERS_MANAGE must fail SIM-SEC-01
  const sabotagedRbacSnapshot = createInitialSeedSnapshot();
  const bookingRole = sabotagedRbacSnapshot.roles.find((r) => r.id === 'ROLE-BOOKING')!;
  bookingRole.permissions.push('USERS_MANAGE');
  const rbacFailRes = await simulationCenterEngine.runScenarioSimulation('SIM-SEC-01', sabotagedRbacSnapshot, {
    strictProvidedFixture: true,
  });
  assert.equal(
    rbacFailRes.success,
    false,
    'SIM-SEC-01 must FAIL if restricted booking role unexpectedly has USERS_MANAGE privilege'
  );

  // 4. Sabotaged Admin fixture with zero active admins must fail SIM-SEC-02
  const zeroAdminSnapshot = createInitialSeedSnapshot();
  for (const u of zeroAdminSnapshot.users) {
    u.isActive = false;
    u.accountStatus = 'SUSPENDED';
  }
  const lastAdminFailRes = await simulationCenterEngine.runScenarioSimulation('SIM-SEC-02', zeroAdminSnapshot, {
    strictProvidedFixture: true,
  });
  assert.equal(
    lastAdminFailRes.success,
    false,
    'SIM-SEC-02 must FAIL if no active system administrator exists in the snapshot'
  );
});

test('C44-04: Clean Production Mode auto-provisions an isolated synthetic fixture without touching the clean production snapshot', async () => {
  const cleanProd = createCleanProductionSnapshot();
  const cleanBefore = JSON.stringify(cleanProd);

  const res = await simulationCenterEngine.runScenarioSimulation('SIM-RES-01', cleanProd);
  assert.equal(res.success, true, 'Simulation should succeed using isolated synthetic fixture when in Clean Production Mode');
  assert.equal(
    JSON.stringify(cleanProd),
    cleanBefore,
    'Clean production snapshot must remain completely empty and untainted'
  );
  assert.equal(cleanProd.reservations.length, 0, 'Clean production reservations must still be 0');
});

test('C44-05: Read-only production diagnostics detect injected integrity defects without mutating state', async () => {
  const snapshot = createInitialSeedSnapshot();
  const initialStringified = JSON.stringify(snapshot);

  const healthyReport = await simulationCenterEngine.runProductionIntegrityDiagnostics(snapshot);
  assert.ok(healthyReport.runId, 'Report should have a runId');
  assert.equal(healthyReport.summaryCounts.fail, 0, 'Healthy seed snapshot should have 0 FAIL checks');
  assert.equal(
    JSON.stringify(snapshot),
    initialStringified,
    'Diagnostics must be strictly read-only and never mutate production state'
  );

  // Inject referential & currency defects into a separate copy and verify detection
  const defectiveSnapshot = createInitialSeedSnapshot();
  defectiveSnapshot.contracts[0].hotelId = 'HOTEL-ORPHAN-999';
  (defectiveSnapshot.customerTransactions[0] as any).currency = 'USD';
  defectiveSnapshot.partnerRelationships = [
    {
      id: 'PRL-BROKEN-01',
      customerId: 'CUS-NON-EXISTENT',
      supplierId: 'SUP-NON-EXISTENT',
      partnerType: 'TRAVEL_AGENCY',
      status: 'ACTIVE',
      linkedMode: 'CREATED_TOGETHER',
      sharedIdentity: {
        tradeName: 'وكالة مفقودة',
        legalName: 'وكالة مفقودة',
        registrationNumber: '',
        taxId: '',
        phone: '',
        email: '',
        contactPerson: '',
        country: 'السعودية',
        city: 'الرياض',
        address: '',
        website: '',
      },
      createdByUserId: 'USR-01',
      createdBy: 'Admin',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      updatedByUserId: 'USR-01',
      updatedBy: 'Admin',
      version: 1,
    },
  ];

  const defectiveBefore = JSON.stringify(defectiveSnapshot);
  const defectiveReport = await simulationCenterEngine.runProductionIntegrityDiagnostics(defectiveSnapshot);

  assert.equal(defectiveReport.overallStatus, 'FAIL', 'Defective snapshot must produce overallStatus = FAIL');
  assert.ok(defectiveReport.summaryCounts.fail >= 3, 'Should detect at least 3 FAIL checks');
  const hotelCheck = defectiveReport.checks.find((c) => c.checkId === 'CHK-REF-HOTELS');
  const currencyCheck = defectiveReport.checks.find((c) => c.checkId === 'CHK-CURRENCY-ISO');
  const partnerCheck = defectiveReport.checks.find((c) => c.checkId === 'CHK-PARTNER-RELS');
  assert.equal(hotelCheck?.status, 'FAIL');
  assert.equal(currencyCheck?.status, 'FAIL');
  assert.equal(partnerCheck?.status, 'FAIL');
  assert.equal(
    JSON.stringify(defectiveSnapshot),
    defectiveBefore,
    'Diagnostics on defective snapshot must still be 100% read-only'
  );
});

test('C44-06: Diagnostic history recording and clearing operations function correctly', async () => {
  simulationCenterEngine.clearHistory();
  assert.equal(simulationCenterEngine.getDiagnosticHistory().length, 0, 'History should be empty after clear');

  const snapshot = createInitialSeedSnapshot();
  await simulationCenterEngine.runProductionIntegrityDiagnostics(snapshot);

  const history = simulationCenterEngine.getDiagnosticHistory();
  assert.equal(history.length, 1, 'History should record the diagnostic run');

  simulationCenterEngine.clearHistory();
  assert.equal(simulationCenterEngine.getDiagnosticHistory().length, 0, 'History should be cleared successfully');
});
