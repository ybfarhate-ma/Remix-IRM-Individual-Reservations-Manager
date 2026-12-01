import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  PersonalizedWorkspaceService,
  reconcileTableColumnsPure,
  resolveRelativeDateFilterPure,
  resolveExportDatasetPure,
  TableColumnSchema,
  TableColumnPreference,
  SmartSavedView,
} from './personalizedWorkspaceService';

const SAMPLE_RESERVATIONS_SCHEMA: TableColumnSchema[] = [
  {
    key: 'reservationCode',
    labelAr: 'رقم الحجز والعميل',
    required: true,
    defaultVisible: true,
    defaultOrder: 1,
    defaultWidthPx: 230,
    minWidthPx: 180,
    maxWidthPx: 420,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'hotelAndDates',
    labelAr: 'الفندق والتواريخ',
    required: true,
    defaultVisible: true,
    defaultOrder: 2,
    defaultWidthPx: 220,
    minWidthPx: 170,
    maxWidthPx: 400,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'supplierName',
    labelAr: 'المورد والتوافر',
    required: false,
    defaultVisible: true,
    defaultOrder: 3,
    defaultWidthPx: 170,
    minWidthPx: 130,
    maxWidthPx: 320,
  },
  {
    key: 'mealPlan',
    labelAr: 'الوجبات والغرف',
    required: false,
    defaultVisible: true,
    defaultOrder: 4,
    defaultWidthPx: 150,
    minWidthPx: 120,
    maxWidthPx: 300,
  },
  {
    key: 'sellingTotal',
    labelAr: 'إجمالي البيع والتحصيل',
    required: true,
    defaultVisible: true,
    defaultOrder: 5,
    defaultWidthPx: 180,
    minWidthPx: 140,
    maxWidthPx: 320,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'expectedNetProfit',
    labelAr: 'صافي الربح المتوقع',
    required: false,
    defaultVisible: false,
    defaultOrder: 6,
    defaultWidthPx: 150,
    minWidthPx: 120,
    maxWidthPx: 280,
    requiredPermissions: ['FINANCE_VIEW'],
    mandatoryForAccountingExport: true,
  },
  {
    key: 'actions',
    labelAr: 'إجراءات',
    required: true,
    defaultVisible: true,
    defaultOrder: 7,
    defaultWidthPx: 210,
    minWidthPx: 170,
    maxWidthPx: 360,
  },
];

describe('Package D — PersonalizedWorkspaceService & Enterprise Table Engine Tests', () => {
  const USER_A = 'user_ops_alpha';
  const USER_B = 'user_sales_beta';
  const TABLE_ID = 'reservations_main_table';
  const MODULE_ID = 'RESERVATIONS';

  beforeEach(() => {
    PersonalizedWorkspaceService.resetAllPreferences(USER_A);
    PersonalizedWorkspaceService.resetAllPreferences(USER_B);
    PersonalizedWorkspaceService.setActiveUserContext(USER_A);
  });

  it('D14-01 & D14-02: persists optional column visibility and protects required columns from being hidden', () => {
    const initial = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    )!;
    assert.ok(initial.length === 7);

    // Attempt to hide both an optional column (supplierName) and a required column (reservationCode)
    const modified: TableColumnPreference[] = initial.map((c) => {
      if (c.columnKey === 'supplierName') return { ...c, visible: false };
      if (c.columnKey === 'reservationCode') return { ...c, visible: false }; // required!
      if (c.columnKey === 'sellingTotal') return { ...c, visible: false }; // required!
      return c;
    });

    PersonalizedWorkspaceService.saveTablePreferences(
      TABLE_ID,
      modified,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    );

    const reloaded = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    )!;

    const supplierCol = reloaded.find((c) => c.columnKey === 'supplierName')!;
    const codeCol = reloaded.find((c) => c.columnKey === 'reservationCode')!;
    const sellingCol = reloaded.find((c) => c.columnKey === 'sellingTotal')!;

    assert.equal(supplierCol.visible, false, 'Optional column must remain hidden after save');
    assert.equal(codeCol.visible, true, 'Required operational identifier column must remain locked visible');
    assert.equal(codeCol.locked, true);
    assert.equal(sellingCol.visible, true, 'Required financial obligation column must remain locked visible');
    assert.equal(sellingCol.locked, true);
  });

  it('D14-03 & D14-04: persists custom column ordering and column widths with boundary clamping', () => {
    const initial = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    )!;

    // Move mealPlan to order 1 and resize supplierName to 260px, and attempt out-of-range width 9999px on mealPlan
    const reordered: TableColumnPreference[] = initial.map((c) => {
      if (c.columnKey === 'mealPlan') return { ...c, order: 1, widthPx: 9999 };
      if (c.columnKey === 'reservationCode') return { ...c, order: 2, widthPx: 295 };
      if (c.columnKey === 'supplierName') return { ...c, order: 3, widthPx: 260 };
      return { ...c, order: c.order + 3 };
    });

    PersonalizedWorkspaceService.saveTablePreferences(
      TABLE_ID,
      reordered,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    );

    const reloaded = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    )!;

    assert.equal(reloaded[0].columnKey, 'mealPlan', 'mealPlan should be first after reordering');
    assert.equal(reloaded[0].order, 1);
    assert.equal(reloaded[0].widthPx, 300, 'mealPlan widthPx must clamp to schema maxWidthPx (300)');
    assert.equal(reloaded[1].columnKey, 'reservationCode');
    assert.equal(reloaded[1].widthPx, 295);
    assert.equal(reloaded[2].columnKey, 'supplierName');
    assert.equal(reloaded[2].widthPx, 260);
  });

  it('D14-05: resets customized table columns back to schema defaults', () => {
    const initial = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    )!;

    PersonalizedWorkspaceService.saveTablePreferences(
      TABLE_ID,
      initial.map((c) =>
        c.columnKey === 'supplierName' ? { ...c, visible: false, widthPx: 280, order: 99 } : c
      ),
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    );

    const afterReset = PersonalizedWorkspaceService.resetTablePreferences(
      TABLE_ID,
      USER_A,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['FINANCE_VIEW']
    );

    const supplierCol = afterReset.find((c) => c.columnKey === 'supplierName')!;
    assert.equal(supplierCol.visible, true);
    assert.equal(supplierCol.order, 3);
    assert.equal(supplierCol.widthPx, 170);
  });

  it('D14-06 to D14-13: creates, loads, updates, renames, duplicates, sets default, and deletes Smart Saved Views with search/filter/sort/column persistence', () => {
    const customColumns: TableColumnPreference[] = [
      { columnKey: 'reservationCode', visible: true, order: 1, widthPx: 250, locked: true },
      { columnKey: 'hotelAndDates', visible: true, order: 2, widthPx: 230, locked: true },
      { columnKey: 'supplierName', visible: false, order: 3, widthPx: 170, locked: false },
    ];

    const view1: SmartSavedView = {
      id: 'sv-arrivals-makkah',
      name: 'وصول مكة هذا الأسبوع',
      module: MODULE_ID,
      tableId: TABLE_ID,
      filterParams: { statusFilter: 'CONFIRMED', city: 'MAKKAH' },
      searchQuery: 'فندق ساعة مكة',
      sortBy: 'checkInDate',
      sortDirection: 'ASC',
      relativeDatePreset: 'NEXT_7_DAYS',
      viewMode: 'SMART_TABLE',
      densityMode: 'COMPACT',
      columns: customColumns,
      isDefault: true,
      createdAt: '2026-03-01T10:00:00.000Z',
    };

    // Create
    PersonalizedWorkspaceService.saveSmartView(view1, USER_A);

    // Load
    const loadedViews = PersonalizedWorkspaceService.getSavedViews(MODULE_ID, USER_A);
    assert.equal(loadedViews.length, 1);
    assert.equal(loadedViews[0].name, 'وصول مكة هذا الأسبوع');
    assert.equal(loadedViews[0].searchQuery, 'فندق ساعة مكة');
    assert.equal(loadedViews[0].filterParams.statusFilter, 'CONFIRMED');
    assert.equal(loadedViews[0].sortBy, 'checkInDate');
    assert.equal(loadedViews[0].sortDirection, 'ASC');
    assert.equal(loadedViews[0].relativeDatePreset, 'NEXT_7_DAYS');
    assert.equal(loadedViews[0].densityMode, 'COMPACT');
    assert.equal(loadedViews[0].columns?.find((c) => c.columnKey === 'supplierName')?.visible, false);
    assert.equal(loadedViews[0].isDefault, true);

    // Default lookup
    const defaultView = PersonalizedWorkspaceService.getDefaultSavedView(MODULE_ID, USER_A);
    assert.ok(defaultView);
    assert.equal(defaultView.id, 'sv-arrivals-makkah');

    // Update existing view
    PersonalizedWorkspaceService.saveSmartView(
      {
        ...view1,
        searchQuery: 'دار التوحيد',
        sortDirection: 'DESC',
      },
      USER_A
    );
    const afterUpdate = PersonalizedWorkspaceService.getSavedViews(MODULE_ID, USER_A)[0];
    assert.equal(afterUpdate.searchQuery, 'دار التوحيد');
    assert.equal(afterUpdate.sortDirection, 'DESC');

    // Rename
    const renamed = PersonalizedWorkspaceService.renameSmartView(
      'sv-arrivals-makkah',
      'وصول دار التوحيد المؤكد',
      USER_A
    );
    assert.ok(renamed);
    assert.equal(renamed.name, 'وصول دار التوحيد المؤكد');

    // Duplicate
    const duplicated = PersonalizedWorkspaceService.duplicateSmartView(
      'sv-arrivals-makkah',
      'نسخة المتابعة المسائية',
      USER_A
    );
    assert.ok(duplicated);
    assert.notEqual(duplicated.id, 'sv-arrivals-makkah');
    assert.equal(duplicated.name, 'نسخة المتابعة المسائية');
    assert.equal(duplicated.isDefault, false);
    assert.equal(duplicated.searchQuery, 'دار التوحيد');

    // Switch default view to duplicated view
    PersonalizedWorkspaceService.setDefaultSavedView(MODULE_ID, duplicated.id, USER_A);
    const newDefault = PersonalizedWorkspaceService.getDefaultSavedView(MODULE_ID, USER_A);
    assert.equal(newDefault?.id, duplicated.id);

    // Delete original view
    PersonalizedWorkspaceService.deleteSmartView('sv-arrivals-makkah', USER_A);
    const remaining = PersonalizedWorkspaceService.getSavedViews(MODULE_ID, USER_A);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, duplicated.id);
  });

  it('D14-14: calculates relative-date filter presets dynamically without decaying into fixed historical dates', () => {
    const day1 = resolveRelativeDateFilterPure('TODAY', '2026-04-10');
    assert.equal(day1.startDateIso, '2026-04-10');
    assert.equal(day1.endDateIso, '2026-04-10');

    // When evaluated on a later date, TODAY dynamically shifts
    const day2 = resolveRelativeDateFilterPure('TODAY', '2026-05-22');
    assert.equal(day2.startDateIso, '2026-05-22');
    assert.equal(day2.endDateIso, '2026-05-22');

    const tomorrow = resolveRelativeDateFilterPure('TOMORROW', '2026-04-30');
    assert.equal(tomorrow.startDateIso, '2026-05-01');
    assert.equal(tomorrow.endDateIso, '2026-05-01');

    const next7 = resolveRelativeDateFilterPure('NEXT_7_DAYS', '2026-04-28');
    assert.equal(next7.startDateIso, '2026-04-28');
    assert.equal(next7.endDateIso, '2026-05-05');

    const currentMonthFebLeap = resolveRelativeDateFilterPure('CURRENT_MONTH', '2028-02-14');
    assert.equal(currentMonthFebLeap.startDateIso, '2028-02-01');
    assert.equal(currentMonthFebLeap.endDateIso, '2028-02-29');
  });

  it('D14-15 & D14-16: guarantees strict per-user preference isolation and persistence across reload reads', () => {
    // User A configures compact mode, saves a view, and hides supplierName
    PersonalizedWorkspaceService.setUserDensityPreference('COMPACT', USER_A);
    PersonalizedWorkspaceService.setModuleViewMode(MODULE_ID, 'CARDS', USER_A);
    PersonalizedWorkspaceService.saveSmartView(
      {
        id: 'sv-user-a-only',
        name: 'عرض خاص بالمستخدم أ',
        module: MODULE_ID,
        filterParams: { statusFilter: 'HOLD' },
        createdAt: '2026-04-01T00:00:00.000Z',
      },
      USER_A
    );

    // User B configures comfortable mode and has no saved views
    PersonalizedWorkspaceService.setUserDensityPreference('COMFORTABLE', USER_B);

    assert.equal(PersonalizedWorkspaceService.getUserDensityPreference(USER_A), 'COMPACT');
    assert.equal(PersonalizedWorkspaceService.getUserDensityPreference(USER_B), 'COMFORTABLE');
    assert.equal(PersonalizedWorkspaceService.getModuleViewMode(MODULE_ID, 'SMART_TABLE', USER_A), 'CARDS');
    assert.equal(PersonalizedWorkspaceService.getModuleViewMode(MODULE_ID, 'SMART_TABLE', USER_B), 'SMART_TABLE');
    assert.equal(PersonalizedWorkspaceService.getSavedViews(MODULE_ID, USER_A).length, 1);
    assert.equal(PersonalizedWorkspaceService.getSavedViews(MODULE_ID, USER_B).length, 0);
  });

  it('D14-17: safely reconciles obsolete/removed columns and newly added schema columns without crashing', () => {
    const legacyStoredPreferences: TableColumnPreference[] = [
      { columnKey: 'obsoleteLegacyColumn1', visible: true, order: 1, widthPx: 200 },
      { columnKey: 'supplierName', visible: false, order: 2, widthPx: 195 },
      { columnKey: 'reservationCode', visible: true, order: 3, widthPx: 240 },
      { columnKey: 'removedBetaField', visible: false, order: 4, widthPx: 140 },
    ];

    const reconciled = reconcileTableColumnsPure({
      schema: SAMPLE_RESERVATIONS_SCHEMA,
      stored: legacyStoredPreferences,
      allowedPermissions: ['FINANCE_VIEW'],
    });

    // Obsolete columns must be stripped
    assert.equal(
      reconciled.some((c) => c.columnKey === 'obsoleteLegacyColumn1' || c.columnKey === 'removedBetaField'),
      false,
      'Obsolete columns must be stripped during reconciliation'
    );

    // All 7 current schema columns must exist
    assert.equal(reconciled.length, 7);

    // Preserved preferences for supplierName and reservationCode must remain intact
    const supplier = reconciled.find((c) => c.columnKey === 'supplierName')!;
    assert.equal(supplier.visible, false);
    assert.equal(supplier.widthPx, 195);
    assert.equal(reconciled[0].columnKey, 'supplierName');
    assert.equal(reconciled[1].columnKey, 'reservationCode');
  });

  it('D14-18: enforces RBAC-safe preference restoration so unauthorized columns are stripped even if stored as visible', () => {
    // Suppose expectedNetProfit was saved as visible=true in stored preferences
    const storedWithProfitVisible: TableColumnPreference[] = SAMPLE_RESERVATIONS_SCHEMA.map((col, idx) => ({
      columnKey: col.key!,
      visible: true,
      order: idx + 1,
      widthPx: col.defaultWidthPx,
    }));

    PersonalizedWorkspaceService.saveTablePreferences(
      TABLE_ID,
      storedWithProfitVisible,
      USER_B
    );

    // Now restore preferences for USER_B with restricted permissions (missing FINANCE_VIEW)
    const restrictedCols = PersonalizedWorkspaceService.getTablePreferences(
      TABLE_ID,
      USER_B,
      SAMPLE_RESERVATIONS_SCHEMA,
      ['RESERVATIONS_VIEW', 'RESERVATIONS_CREATE'] // No FINANCE_VIEW
    )!;

    assert.equal(
      restrictedCols.some((c) => c.columnKey === 'expectedNetProfit'),
      false,
      'Unauthorized financial column must never be restored when user lacks requiredPermissions'
    );
  });

  it('D14-19: distinguishes COMPLETE_DATASET, FILTERED_DATASET, and VISIBLE_COLUMNS_ONLY export scopes while protecting mandatory accounting columns', () => {
    const allRows = [
      { id: '1', reservationCode: 'R-101', supplierName: 'مورد أ', sellingTotal: 5000, expectedNetProfit: 800 },
      { id: '2', reservationCode: 'R-102', supplierName: 'مورد ب', sellingTotal: 7200, expectedNetProfit: 1100 },
      { id: '3', reservationCode: 'R-103', supplierName: 'مورد ج', sellingTotal: 3400, expectedNetProfit: 500 },
    ];
    const filteredRows = [allRows[0], allRows[1]];

    // User hides supplierName AND mealPlan
    const prefs: TableColumnPreference[] = SAMPLE_RESERVATIONS_SCHEMA.map((c, idx) => ({
      columnKey: c.key!,
      visible: c.key !== 'supplierName' && c.key !== 'mealPlan' && c.key !== 'expectedNetProfit',
      order: c.defaultOrder ?? idx + 1,
      widthPx: c.defaultWidthPx,
    }));

    const completeExport = resolveExportDatasetPure({
      allRows,
      filteredRows,
      schema: SAMPLE_RESERVATIONS_SCHEMA,
      columnPreferences: prefs,
      scope: 'COMPLETE_DATASET',
      allowedPermissions: ['FINANCE_VIEW'],
    });
    assert.equal(completeExport.rows.length, 3);
    assert.equal(completeExport.columns.length, 7);

    const filteredExport = resolveExportDatasetPure({
      allRows,
      filteredRows,
      schema: SAMPLE_RESERVATIONS_SCHEMA,
      columnPreferences: prefs,
      scope: 'FILTERED_DATASET',
      allowedPermissions: ['FINANCE_VIEW'],
    });
    assert.equal(filteredExport.rows.length, 2);
    assert.equal(filteredExport.columns.length, 7);

    // Visible columns only WITHOUT mandatory accounting override
    const visibleOnlyExport = resolveExportDatasetPure({
      allRows,
      filteredRows,
      schema: SAMPLE_RESERVATIONS_SCHEMA,
      columnPreferences: prefs,
      scope: 'VISIBLE_COLUMNS_ONLY',
      enforceMandatoryAccountingColumns: false,
      allowedPermissions: ['FINANCE_VIEW'],
    });
    assert.equal(visibleOnlyExport.rows.length, 2);
    assert.equal(visibleOnlyExport.columns.some((c) => c.key === 'supplierName'), false);
    assert.equal(visibleOnlyExport.columns.some((c) => c.key === 'expectedNetProfit'), false);

    // Visible columns only WITH mandatory accounting protection (e.g. authoritative Finance Statement export)
    const accountingProtectedExport = resolveExportDatasetPure({
      allRows,
      filteredRows,
      schema: SAMPLE_RESERVATIONS_SCHEMA,
      columnPreferences: prefs,
      scope: 'VISIBLE_COLUMNS_ONLY',
      enforceMandatoryAccountingColumns: true,
      allowedPermissions: ['FINANCE_VIEW'],
    });
    assert.equal(
      accountingProtectedExport.columns.some((c) => c.key === 'expectedNetProfit'),
      true,
      'Mandatory accounting columns must be preserved when enforceMandatoryAccountingColumns=true'
    );
    assert.equal(
      accountingProtectedExport.columns.some((c) => c.key === 'supplierName'),
      false,
      'Non-mandatory hidden columns remain excluded in VISIBLE_COLUMNS_ONLY mode'
    );
  });
});
