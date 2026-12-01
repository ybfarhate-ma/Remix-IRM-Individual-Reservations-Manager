import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IRM_DESIGN_TOKENS,
  densityBus,
  getBookingStatusSpec,
  getDensityTokens,
  getOperationalStatusSpec,
  getPaymentStatusSpec,
  getSupplierRequestStatusSpec,
  getSupplyTypeSpec,
} from '../utils/irmUiHelpers';

test('COMMAND 38 — Enterprise Design Tokens preserve Royal Navy, Burgundy, Hotel Gold, Emerald, Warm Ivory, Soft Background', () => {
  assert.equal(IRM_DESIGN_TOKENS.colors.royalNavy, '#0F1D3A');
  assert.equal(IRM_DESIGN_TOKENS.colors.burgundy, '#6E1423');
  assert.equal(IRM_DESIGN_TOKENS.colors.hotelGold, '#C9A84C');
  assert.equal(IRM_DESIGN_TOKENS.colors.emerald, '#0D684E');
  assert.equal(IRM_DESIGN_TOKENS.colors.warmIvory, '#FAF8F5');
  assert.equal(IRM_DESIGN_TOKENS.colors.softBackground, '#F1EFEA');
  assert.equal(IRM_DESIGN_TOKENS.typography.tabularClass, 'font-mono tabular-nums');
});

test('COMMAND 38 — Density System provides distinct spacing, padding, control height, and typography tokens for COMFORTABLE, STANDARD, and COMPACT', () => {
  const comfortable = getDensityTokens('COMFORTABLE');
  const standard = getDensityTokens('STANDARD');
  const compact = getDensityTokens('COMPACT');

  assert.equal(comfortable.mode, 'COMFORTABLE');
  assert.equal(comfortable.labelAr, 'مريح');
  assert.equal(standard.mode, 'STANDARD');
  assert.equal(standard.labelAr, 'قياسي');
  assert.equal(compact.mode, 'COMPACT');
  assert.equal(compact.labelAr, 'مدمج');

  assert.notEqual(comfortable.tableCellPad, compact.tableCellPad);
  assert.notEqual(comfortable.cardPadding, compact.cardPadding);
  assert.notEqual(comfortable.controlHeight, compact.controlHeight);
  assert.notEqual(comfortable.kpiValueSize, compact.kpiValueSize);
});

test('COMMAND 38 — DensityBus state transitions and listener notifications work deterministically', () => {
  const seenModes: string[] = [];
  const unsubscribe = densityBus.subscribe((mode) => {
    seenModes.push(mode);
  });

  densityBus.setMode('COMPACT');
  assert.equal(densityBus.getMode(), 'COMPACT');

  densityBus.setMode('COMFORTABLE');
  assert.equal(densityBus.getMode(), 'COMFORTABLE');

  densityBus.setMode('STANDARD');
  assert.equal(densityBus.getMode(), 'STANDARD');

  unsubscribe();
  assert.ok(seenModes.includes('COMPACT'));
  assert.ok(seenModes.includes('COMFORTABLE'));
  assert.ok(seenModes.includes('STANDARD'));
});

test('COMMAND 38 — Semantic Status Specs return localized Arabic labels without raw English enum leakage', () => {
  assert.equal(getBookingStatusSpec('CONFIRMED').labelAr, 'مؤكد نهائياً');
  assert.equal(getBookingStatusSpec('TENTATIVE').labelAr, 'مؤقت (تحت المهلة)');
  assert.equal(getBookingStatusSpec('CANCELLED').labelAr, 'ملغى');

  assert.equal(getPaymentStatusSpec('PAID').labelAr, 'مسدد بالكامل');
  assert.equal(getPaymentStatusSpec('PARTIALLY_PAID').labelAr, 'مسدد جزئياً');
  assert.equal(getPaymentStatusSpec('UNPAID').labelAr, 'غير مسدد');

  assert.equal(getOperationalStatusSpec('IN_HOUSE').labelAr, 'مقيم حالياً');
  assert.equal(getSupplyTypeSpec('CONTRACT').labelAr, 'من عقد');
  assert.equal(getSupplyTypeSpec('ON_REQUEST').labelAr, 'عند الطلب');
  assert.equal(getSupplierRequestStatusSpec('REQUEST').labelAr, 'بانتظار رد المورد');
});

test('COMMAND 39 — Operational screens density tokens and status specs support Contracts, Inventory, Finance, and Daily Operations', () => {
  const compact = getDensityTokens('COMPACT');
  const standard = getDensityTokens('STANDARD');
  const comfortable = getDensityTokens('COMFORTABLE');

  // Filter bar padding and table cell vertical padding scale cleanly across all 3 density modes
  assert.ok(compact.filterBarPad.includes('p-'));
  assert.ok(standard.filterBarPad.includes('p-'));
  assert.ok(comfortable.filterBarPad.includes('p-'));
  assert.notEqual(compact.tableCellPy, comfortable.tableCellPy);

  // Operational status transitions used in Daily Operations & Rooming List
  assert.equal(getOperationalStatusSpec('EXPECTED_ARRIVAL').labelAr, 'منتظر الوصول');
  assert.equal(getOperationalStatusSpec('CHECKED_IN').labelAr, 'تم الدخول');
  assert.equal(getOperationalStatusSpec('CHECKED_OUT').labelAr, 'غادر الفندق');
  assert.equal(getOperationalStatusSpec('NO_SHOW').labelAr, 'لم يحضر (No-Show)');
});

test('COMMAND 40 — Reservations, Supplier Requests, and Master Data screens use unified design tokens, density tokens, and localized status specs', () => {
  const standard = getDensityTokens('STANDARD');
  const compact = getDensityTokens('COMPACT');

  assert.equal(IRM_DESIGN_TOKENS.colors.borderHairline, '#E2E0D8');
  assert.notEqual(standard.listCardPadding, compact.listCardPadding);
  assert.notEqual(standard.cardPad, compact.cardPad);

  // Booking & Supplier Request status specs used across Reservations and Multi-Supplier Comparison
  assert.equal(getBookingStatusSpec('REQUEST').labelAr, 'طلب جديد');
  assert.equal(getBookingStatusSpec('COMPLETED').labelAr, 'مكتمل الإقامة');
  assert.equal(getBookingStatusSpec('NO_SHOW').labelAr, 'لم يحضر (No-Show)');
  assert.equal(getSupplierRequestStatusSpec('CONFIRMED').labelAr, 'مؤكد من المورد');
  assert.equal(getSupplierRequestStatusSpec('TENTATIVE').labelAr, 'عرض مؤقت');
  assert.equal(getSupplierRequestStatusSpec('REJECTED').labelAr, 'معتذر / مرفوض');
});

test('COMMAND 41 — Dashboard, Reports, Taxes, Commissions, Documents, Notifications, Settings, and Audit Trail adopt Enterprise Design System without browser popups', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const filesToCheck = [
    'src/App.tsx',
    'src/components/OperationsReportsAndSettingsView.tsx',
    'src/components/UserAndRoleManagementPanel.tsx',
    'src/components/TaxCenterView.tsx',
    'src/components/CommissionsCenterView.tsx',
    'src/components/PrintableDocumentModal.tsx',
  ];

  for (const relPath of filesToCheck) {
    const absPath = path.resolve(process.cwd(), relPath);
    const content = fs.readFileSync(absPath, 'utf8');

    // Verify hairline border #E2E0D8 is applied
    assert.ok(
      content.includes('border-[#E2E0D8]') || content.includes('divide-[#E2E0D8]'),
      `${relPath} must use #E2E0D8 hairline borders`
    );

    // Verify zero browser native popups (SOUL.md mandatory rule)
    assert.ok(!content.includes('window.alert('), `${relPath} must not use window.alert`);
    assert.ok(!content.includes('window.confirm('), `${relPath} must not use window.confirm`);
    assert.ok(!content.includes('window.prompt('), `${relPath} must not use window.prompt`);
  }

  const appContent = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appContent.includes('dashboard-action-required-strip'));
  assert.ok(appContent.includes('dashboard-banner-customize-btn'));

  const opsReportsContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OperationsReportsAndSettingsView.tsx'),
    'utf8'
  );
  assert.ok(opsReportsContent.includes('reports-kpi-strip'));
  assert.ok(opsReportsContent.includes('reports-cancellation-collapsible'));
  assert.ok(opsReportsContent.includes('documents-kpi-strip'));
  assert.ok(opsReportsContent.includes('notifications-kpi-strip'));
  assert.ok(opsReportsContent.includes('settings-kpi-strip'));

  const userRolePanelContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/UserAndRoleManagementPanel.tsx'),
    'utf8'
  );
  assert.ok(userRolePanelContent.includes('audit-users-kpi-strip'));

  const taxCenterContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/TaxCenterView.tsx'),
    'utf8'
  );
  assert.ok(taxCenterContent.includes('tax-center-kpi-strip'));

  const commCenterContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CommissionsCenterView.tsx'),
    'utf8'
  );
  assert.ok(commCenterContent.includes('commissions-action-kpi-strip'));
});
