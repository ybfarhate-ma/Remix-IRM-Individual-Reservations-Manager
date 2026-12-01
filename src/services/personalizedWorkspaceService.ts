export interface DashboardWidgetConfig {
  id: string;
  labelAr: string;
  visible: boolean;
  order: number;
}

export type RelativeDatePresetId =
  | 'ALL'
  | 'TODAY'
  | 'TOMORROW'
  | 'NEXT_7_DAYS'
  | 'CURRENT_MONTH'
  | 'UPCOMING_ARRIVALS'
  | 'TODAY_DEPARTURES'
  | 'OVERDUE_OR_URGENT';

export type WorkspaceViewMode = 'SMART_TABLE' | 'CARDS';
export type WorkspaceDensityPreference = 'COMFORTABLE' | 'STANDARD' | 'COMPACT';
export type ExportDatasetScope = 'COMPLETE_DATASET' | 'FILTERED_DATASET' | 'VISIBLE_COLUMNS_ONLY';

export interface TableColumnSchema {
  key?: string;
  id?: string;
  labelAr: string;
  required?: boolean; // Required operational identifiers, critical warnings, financial obligations, or actions cannot be hidden
  defaultVisible?: boolean;
  defaultOrder?: number;
  defaultWidthPx?: number;
  minWidthPx?: number;
  maxWidthPx?: number;
  sortable?: boolean;
  requiredPermissions?: string[]; // RBAC permissions required to view/restore this column
  mandatoryForAccountingExport?: boolean; // Guaranteed present in authoritative accounting exports
}

export function getSchemaColumnKey(col: TableColumnSchema): string {
  return col.key || col.id || '';
}

export interface TableColumnPreference {
  columnKey: string;
  columnId?: string;
  visible: boolean;
  order: number;
  widthPx?: number;
  locked?: boolean;
}

export interface SmartSavedView {
  id: string;
  name: string;
  module: string;
  tableId?: string;
  filterParams: Record<string, any>;
  filters?: Record<string, any>;
  searchQuery?: string;
  sortBy?: string;
  sortField?: string;
  sortDirection?: 'ASC' | 'DESC';
  relativeDatePreset?: RelativeDatePresetId;
  viewMode?: WorkspaceViewMode;
  densityMode?: WorkspaceDensityPreference;
  columns?: TableColumnPreference[];
  isDefault?: boolean;
  isSystemPreset?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface UserWorkspacePreferences {
  dashboardWidgets: DashboardWidgetConfig[];
  savedViews: SmartSavedView[];
  defaultSavedViewByModule: Record<string, string>;
  tablePreferences: Record<string, TableColumnPreference[]>;
  collapsibleStates: Record<string, boolean>;
  moduleViewModes: Record<string, WorkspaceViewMode>;
  densityMode?: WorkspaceDensityPreference;
}

const WORKSPACE_STORAGE_PREFIX = 'irm_personalized_workspace_v2_';

const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'banner', labelAr: 'الترويسة التنفيذية العرضية', visible: true, order: 1 },
  { id: 'level1_kpis', labelAr: 'المستوى الأول: المؤشرات التشغيلية والمالية السريعة', visible: true, order: 2 },
  { id: 'level2_followup', labelAr: 'المستوى الثاني: المتابعة اليومية (الحجوزات، الموردين، التنبيهات)', visible: true, order: 3 },
  { id: 'profit_trends', labelAr: 'تحليلات الأرباح الشهرية (6 أشهر)', visible: true, order: 4 },
];

function clampWidth(val: number | undefined, min = 80, max = 560, fallback = 150): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

/**
 * Pure deterministic helper that reconciles stored user column preferences against the active table schema
 * and the current user's RBAC permissions:
 * 1. Strips any column keys that no longer exist in schema (safe handling of obsolete columns).
 * 2. Strips any columns whose requiredPermissions are not satisfied by allowedPermissions (RBAC safety).
 * 3. Forces visible=true and locked=true on any schema column with required=true.
 * 4. Appends newly added schema columns not present in stored preferences with their defaults.
 * 5. Normalizes order (1..N) and clamps widthPx within [minWidthPx, maxWidthPx].
 */
export function reconcileTableColumnsPure(params: {
  schema: TableColumnSchema[];
  stored: TableColumnPreference[] | null | undefined;
  allowedPermissions?: string[] | Set<string>;
}): TableColumnPreference[] {
  const { schema, stored, allowedPermissions } = params;
  const permSet =
    allowedPermissions instanceof Set
      ? allowedPermissions
      : Array.isArray(allowedPermissions)
        ? new Set(allowedPermissions)
        : null;

  // Normalize schema keys & default orders and filter by RBAC permissions first
  const normalizedSchema = schema.map((col, idx) => {
    const colKey = getSchemaColumnKey(col);
    return {
      ...col,
      key: colKey,
      id: colKey,
      defaultOrder: typeof col.defaultOrder === 'number' ? col.defaultOrder : idx + 1,
    };
  });

  const authorizedSchema = normalizedSchema.filter((col) => {
    if (!col.requiredPermissions || col.requiredPermissions.length === 0) return true;
    if (!permSet) return true; // When no explicit restriction set is provided, allow all
    return col.requiredPermissions.every((reqPerm) => permSet.has(reqPerm));
  });

  const schemaByKey = new Map<string, TableColumnSchema & { key: string; defaultOrder: number }>();
  for (const col of authorizedSchema) {
    schemaByKey.set(col.key, col);
  }

  const storedMap = new Map<string, TableColumnPreference>();
  if (Array.isArray(stored)) {
    for (const item of stored) {
      const k = item?.columnKey || item?.columnId;
      if (item && typeof k === 'string' && schemaByKey.has(k)) {
        storedMap.set(k, { ...item, columnKey: k, columnId: k });
      }
    }
  }

  // Merge authorized schema with valid stored preferences
  const merged: Array<{ pref: TableColumnPreference; rawOrder: number; defaultOrder: number }> = [];

  for (const colSchema of authorizedSchema) {
    const existing = storedMap.get(colSchema.key);
    const minW = colSchema.minWidthPx ?? 80;
    const maxW = colSchema.maxWidthPx ?? 560;
    const defW = colSchema.defaultWidthPx ?? 150;
    const isRequired = Boolean(colSchema.required);

    if (existing) {
      merged.push({
        pref: {
          columnKey: colSchema.key,
          columnId: colSchema.key,
          visible: isRequired ? true : Boolean(existing.visible),
          order: existing.order,
          widthPx: clampWidth(existing.widthPx, minW, maxW, defW),
          locked: isRequired,
        },
        rawOrder: typeof existing.order === 'number' && Number.isFinite(existing.order) ? existing.order : 9999 + colSchema.defaultOrder,
        defaultOrder: colSchema.defaultOrder,
      });
    } else {
      merged.push({
        pref: {
          columnKey: colSchema.key,
          columnId: colSchema.key,
          visible: isRequired ? true : (colSchema.defaultVisible ?? true),
          order: colSchema.defaultOrder,
          widthPx: clampWidth(defW, minW, maxW, defW),
          locked: isRequired,
        },
        rawOrder: storedMap.size > 0 ? 10000 + colSchema.defaultOrder : colSchema.defaultOrder,
        defaultOrder: colSchema.defaultOrder,
      });
    }
  }

  merged.sort((a, b) => {
    if (a.rawOrder !== b.rawOrder) return a.rawOrder - b.rawOrder;
    return a.defaultOrder - b.defaultOrder;
  });

  return merged.map((entry, idx) => ({
    ...entry.pref,
    order: idx + 1,
  }));
}

export interface ResolvedRelativeDateRange {
  preset: RelativeDatePresetId;
  referenceTodayIso: string;
  startDateIso: string | null;
  endDateIso: string | null;
  descriptionAr: string;
}

function addDaysUtcIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getLocalReferenceTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure dynamic relative date resolver.
 * Computes date ranges relative to referenceTodayIso dynamically so saved views never decay into fixed calendar dates.
 */
export function resolveRelativeDateFilterPure(
  preset: RelativeDatePresetId,
  referenceTodayIso: string = getLocalReferenceTodayIso()
): ResolvedRelativeDateRange {
  const [yStr, mStr] = referenceTodayIso.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;

  switch (preset) {
    case 'TODAY':
      return {
        preset,
        referenceTodayIso,
        startDateIso: referenceTodayIso,
        endDateIso: referenceTodayIso,
        descriptionAr: `اليوم (${referenceTodayIso})`,
      };
    case 'TOMORROW': {
      const tomorrow = addDaysUtcIso(referenceTodayIso, 1);
      return {
        preset,
        referenceTodayIso,
        startDateIso: tomorrow,
        endDateIso: tomorrow,
        descriptionAr: `غداً (${tomorrow})`,
      };
    }
    case 'NEXT_7_DAYS':
    case 'UPCOMING_ARRIVALS': {
      const plus7 = addDaysUtcIso(referenceTodayIso, 7);
      return {
        preset,
        referenceTodayIso,
        startDateIso: referenceTodayIso,
        endDateIso: plus7,
        descriptionAr: `خلال 7 أيام القادمة (${referenceTodayIso} إلى ${plus7})`,
      };
    }
    case 'TODAY_DEPARTURES':
      return {
        preset,
        referenceTodayIso,
        startDateIso: referenceTodayIso,
        endDateIso: referenceTodayIso,
        descriptionAr: `مغادرات اليوم (${referenceTodayIso})`,
      };
    case 'CURRENT_MONTH': {
      const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const endOfMonth = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return {
        preset,
        referenceTodayIso,
        startDateIso: startOfMonth,
        endDateIso: endOfMonth,
        descriptionAr: `الشهر الحالي (${startOfMonth} إلى ${endOfMonth})`,
      };
    }
    case 'OVERDUE_OR_URGENT': {
      return {
        preset,
        referenceTodayIso,
        startDateIso: null,
        endDateIso: referenceTodayIso,
        descriptionAr: `متأخر أو مستحق حتى اليوم (${referenceTodayIso})`,
      };
    }
    case 'ALL':
    default:
      return {
        preset: 'ALL',
        referenceTodayIso,
        startDateIso: null,
        endDateIso: null,
        descriptionAr: 'جميع التواريخ',
      };
  }
}

/**
 * Pure export scope resolver (D10 — Export and Business-Data Preservation).
 * Clearly distinguishes between:
 * - COMPLETE_DATASET: all records and all authorized columns
 * - FILTERED_DATASET: filtered records and all authorized columns
 * - VISIBLE_COLUMNS_ONLY: filtered records and user-selected visible columns (plus any column marked mandatoryForAccountingExport when enforceMandatoryAccountingColumns=true)
 */
export function resolveExportDatasetPure<T extends Record<string, any>>(params: {
  allRows?: T[];
  completeRows?: T[];
  filteredRows: T[];
  schema: TableColumnSchema[];
  columnPreferences?: TableColumnPreference[];
  preferences?: TableColumnPreference[];
  scope: ExportDatasetScope;
  enforceMandatoryAccountingColumns?: boolean;
  allowedPermissions?: string[] | Set<string>;
}): {
  rows: T[];
  columns: Array<TableColumnSchema & { key: string; id: string }>;
  scope: ExportDatasetScope;
} {
  const {
    allRows: allRowsParam,
    completeRows,
    filteredRows,
    schema,
    columnPreferences: colPrefsParam,
    preferences,
    scope,
    enforceMandatoryAccountingColumns = false,
    allowedPermissions,
  } = params;
  const allRows = allRowsParam || completeRows || filteredRows;
  const columnPreferences = colPrefsParam || preferences || [];

  const reconciled = reconcileTableColumnsPure({
    schema,
    stored: columnPreferences,
    allowedPermissions,
  });

  const schemaMap = new Map(schema.map((s) => [getSchemaColumnKey(s), { ...s, key: getSchemaColumnKey(s), id: getSchemaColumnKey(s) }]));
  const orderedAllAuthorizedColumns = reconciled
    .map((p) => schemaMap.get(p.columnKey))
    .filter((s): s is TableColumnSchema & { key: string; id: string } => Boolean(s));

  if (scope === 'COMPLETE_DATASET') {
    return {
      rows: [...allRows],
      columns: orderedAllAuthorizedColumns,
      scope,
    };
  }

  if (scope === 'FILTERED_DATASET') {
    return {
      rows: [...filteredRows],
      columns: orderedAllAuthorizedColumns,
      scope,
    };
  }

  // VISIBLE_COLUMNS_ONLY
  const visibleColumns = reconciled
    .filter((p) => {
      if (p.visible) return true;
      const colSchema = schemaMap.get(p.columnKey);
      if (enforceMandatoryAccountingColumns && colSchema?.mandatoryForAccountingExport) {
        return true;
      }
      return false;
    })
    .map((p) => schemaMap.get(p.columnKey))
    .filter((s): s is TableColumnSchema & { key: string; id: string } => Boolean(s));

  return {
    rows: [...filteredRows],
    columns: visibleColumns,
    scope,
  };
}

export class PersonalizedWorkspaceService {
  private static currentUserId: string | null = null;
  // In-memory fallback map when running in Node unit tests where window.localStorage may not exist
  private static memoryFallbackStore = new Map<string, string>();

  public static setActiveUserContext(userId: string | null): void {
    this.currentUserId = userId;
  }

  public static getActiveUserContext(): string | null {
    return this.currentUserId;
  }

  private static resolveStorageKey(userId?: string | null): string | null {
    const resolved = userId !== undefined ? userId : this.currentUserId;
    if (!resolved || typeof resolved !== 'string' || !resolved.trim()) return null;
    return `${WORKSPACE_STORAGE_PREFIX}${resolved.trim()}`;
  }

  private static readRawStorage(key: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        // fallback to memory store
      }
    }
    return this.memoryFallbackStore.get(key) ?? null;
  }

  private static writeRawStorage(key: string, value: string): void {
    this.memoryFallbackStore.set(key, value);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // ignore quota errors
      }
    }
  }

  private static getPreferences(userId?: string | null): UserWorkspacePreferences {
    const key = this.resolveStorageKey(userId);
    if (!key) return this.getDefaultPreferences();
    try {
      const raw = this.readRawStorage(key);
      if (!raw) return this.getDefaultPreferences();
      const parsed = JSON.parse(raw);
      return {
        dashboardWidgets: Array.isArray(parsed.dashboardWidgets)
          ? parsed.dashboardWidgets.map((w: DashboardWidgetConfig) => ({ ...w }))
          : DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w })),
        savedViews: Array.isArray(parsed.savedViews)
          ? parsed.savedViews.map((v: SmartSavedView) => {
              const fp = v.filterParams || v.filters || {};
              return {
                ...v,
                filterParams: { ...fp },
                filters: { ...fp },
                sortBy: v.sortBy || v.sortField,
                sortField: v.sortField || v.sortBy,
                columns: Array.isArray(v.columns) ? v.columns.map((c) => ({ ...c, columnKey: c.columnKey || c.columnId || '', columnId: c.columnId || c.columnKey || '' })) : undefined,
              };
            })
          : [],
        defaultSavedViewByModule:
          parsed.defaultSavedViewByModule && typeof parsed.defaultSavedViewByModule === 'object'
            ? { ...parsed.defaultSavedViewByModule }
            : {},
        tablePreferences:
          parsed.tablePreferences && typeof parsed.tablePreferences === 'object'
            ? Object.fromEntries(
                Object.entries(parsed.tablePreferences).map(([tId, cols]) => [
                  tId,
                  Array.isArray(cols)
                    ? (cols as TableColumnPreference[]).map((c) => ({
                        ...c,
                        columnKey: c.columnKey || c.columnId || '',
                        columnId: c.columnId || c.columnKey || '',
                      }))
                    : [],
                ])
              )
            : {},
        collapsibleStates:
          parsed.collapsibleStates && typeof parsed.collapsibleStates === 'object'
            ? { ...parsed.collapsibleStates }
            : {},
        moduleViewModes:
          parsed.moduleViewModes && typeof parsed.moduleViewModes === 'object'
            ? { ...parsed.moduleViewModes }
            : {},
        densityMode: parsed.densityMode,
      };
    } catch {
      return this.getDefaultPreferences();
    }
  }

  private static savePreferences(prefs: UserWorkspacePreferences, userId?: string | null): void {
    const key = this.resolveStorageKey(userId);
    if (!key) return;
    try {
      this.writeRawStorage(key, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  public static getDefaultPreferences(): UserWorkspacePreferences {
    return {
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w })),
      savedViews: [],
      defaultSavedViewByModule: {},
      tablePreferences: {},
      collapsibleStates: {},
      moduleViewModes: {},
    };
  }

  public static getDashboardWidgets(userId?: string | null): DashboardWidgetConfig[] {
    const prefs = this.getPreferences(userId);
    return [...prefs.dashboardWidgets]
      .map((w) => ({ ...w }))
      .sort((a, b) => a.order - b.order);
  }

  public static updateDashboardWidgets(widgets: DashboardWidgetConfig[], userId?: string | null): void {
    const prefs = this.getPreferences(userId);
    prefs.dashboardWidgets = widgets.map((w) => ({ ...w }));
    this.savePreferences(prefs, userId);
  }

  public static getSavedViews(module: string, userId?: string | null): SmartSavedView[] {
    const prefs = this.getPreferences(userId);
    const defaultId = prefs.defaultSavedViewByModule[module];
    return prefs.savedViews
      .filter((v) => v.module === module)
      .map((v) => {
        const fp = v.filterParams || v.filters || {};
        return {
          ...v,
          filterParams: { ...fp },
          filters: { ...fp },
          sortBy: v.sortBy || v.sortField,
          sortField: v.sortField || v.sortBy,
          columns: v.columns ? v.columns.map((c) => ({ ...c, columnKey: c.columnKey || c.columnId || '', columnId: c.columnId || c.columnKey || '' })) : undefined,
          isDefault: defaultId ? v.id === defaultId : Boolean(v.isDefault),
        };
      });
  }

  public static getAllSavedViews(userId?: string | null): SmartSavedView[] {
    const prefs = this.getPreferences(userId);
    return prefs.savedViews.map((v) => {
      const fp = v.filterParams || v.filters || {};
      return {
        ...v,
        filterParams: { ...fp },
        filters: { ...fp },
        sortBy: v.sortBy || v.sortField,
        sortField: v.sortField || v.sortBy,
        columns: v.columns ? v.columns.map((c) => ({ ...c, columnKey: c.columnKey || c.columnId || '', columnId: c.columnId || c.columnKey || '' })) : undefined,
        isDefault: prefs.defaultSavedViewByModule[v.module]
          ? v.id === prefs.defaultSavedViewByModule[v.module]
          : Boolean(v.isDefault),
      };
    });
  }

  public static saveSmartView(view: SmartSavedView, userId?: string | null): SmartSavedView {
    const prefs = this.getPreferences(userId);
    const sanitizedName = (view.name || '').trim() || 'عرض مخصص';
    const fp = view.filterParams || view.filters || {};
    const normalizedView: SmartSavedView = {
      ...view,
      name: sanitizedName,
      filterParams: { ...fp },
      filters: { ...fp },
      sortBy: view.sortBy || view.sortField,
      sortField: view.sortField || view.sortBy,
      columns: view.columns ? view.columns.map((c) => ({ ...c, columnKey: c.columnKey || c.columnId || '', columnId: c.columnId || c.columnKey || '' })) : undefined,
      createdAt: view.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = prefs.savedViews.findIndex((v) => v.id === normalizedView.id);
    if (existingIdx >= 0) {
      prefs.savedViews[existingIdx] = normalizedView;
    } else {
      prefs.savedViews.push(normalizedView);
    }

    if (normalizedView.isDefault) {
      prefs.defaultSavedViewByModule[normalizedView.module] = normalizedView.id;
      prefs.savedViews = prefs.savedViews.map((v) =>
        v.module === normalizedView.module ? { ...v, isDefault: v.id === normalizedView.id } : v
      );
    }

    this.savePreferences(prefs, userId);
    return normalizedView;
  }

  public static renameSmartView(
    viewId: string,
    newName: string,
    userId?: string | null
  ): SmartSavedView | null {
    const trimmed = newName.trim();
    if (!trimmed) return null;
    const prefs = this.getPreferences(userId);
    const idx = prefs.savedViews.findIndex((v) => v.id === viewId);
    if (idx < 0) return null;
    const updated: SmartSavedView = {
      ...prefs.savedViews[idx],
      name: trimmed,
      updatedAt: new Date().toISOString(),
    };
    prefs.savedViews[idx] = updated;
    this.savePreferences(prefs, userId);
    return { ...updated };
  }

  public static duplicateSmartView(
    viewId: string,
    customNewName?: string,
    userId?: string | null
  ): SmartSavedView | null {
    const prefs = this.getPreferences(userId);
    const source = prefs.savedViews.find((v) => v.id === viewId);
    if (!source) return null;
    const fp = source.filterParams || source.filters || {};
    const duplicate: SmartSavedView = {
      ...source,
      id: `sv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: customNewName?.trim() || `${source.name} (نسخة)`,
      filterParams: { ...fp },
      filters: { ...fp },
      columns: source.columns ? source.columns.map((c) => ({ ...c })) : undefined,
      isDefault: false,
      isSystemPreset: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    prefs.savedViews.push(duplicate);
    this.savePreferences(prefs, userId);
    return { ...duplicate };
  }

  public static setDefaultSavedView(
    module: string,
    viewId: string | null,
    userId?: string | null
  ): void {
    const prefs = this.getPreferences(userId);
    if (!viewId) {
      delete prefs.defaultSavedViewByModule[module];
      prefs.savedViews = prefs.savedViews.map((v) =>
        v.module === module ? { ...v, isDefault: false } : v
      );
    } else {
      prefs.defaultSavedViewByModule[module] = viewId;
      prefs.savedViews = prefs.savedViews.map((v) =>
        v.module === module ? { ...v, isDefault: v.id === viewId } : v
      );
    }
    this.savePreferences(prefs, userId);
  }

  public static getDefaultSavedView(
    module: string,
    userId?: string | null
  ): SmartSavedView | null {
    const views = this.getSavedViews(module, userId);
    return views.find((v) => v.isDefault) ?? null;
  }

  public static deleteSmartView(viewId: string, userId?: string | null): void {
    const prefs = this.getPreferences(userId);
    const target = prefs.savedViews.find((v) => v.id === viewId);
    prefs.savedViews = prefs.savedViews.filter((v) => v.id !== viewId);
    if (target && prefs.defaultSavedViewByModule[target.module] === viewId) {
      delete prefs.defaultSavedViewByModule[target.module];
    }
    this.savePreferences(prefs, userId);
  }

  public static getTablePreferences(
    tableId: string,
    userId?: string | null,
    schema?: TableColumnSchema[],
    allowedPermissions?: string[] | Set<string>
  ): TableColumnPreference[] | null {
    const prefs = this.getPreferences(userId);
    const stored = prefs.tablePreferences[tableId] || null;
    if (schema && schema.length > 0) {
      return reconcileTableColumnsPure({
        schema,
        stored,
        allowedPermissions,
      });
    }
    return stored ? stored.map((c) => ({ ...c })) : null;
  }

  public static saveTablePreferences(
    tableId: string,
    cols: TableColumnPreference[],
    userId?: string | null,
    schema?: TableColumnSchema[],
    allowedPermissions?: string[] | Set<string>
  ): TableColumnPreference[] {
    const prefs = this.getPreferences(userId);
    const toStore =
      schema && schema.length > 0
        ? reconcileTableColumnsPure({
            schema,
            stored: cols,
            allowedPermissions,
          })
        : cols.map((c, i) => ({
            ...c,
            order: typeof c.order === 'number' ? c.order : i + 1,
          }));
    prefs.tablePreferences[tableId] = toStore;
    this.savePreferences(prefs, userId);
    return toStore.map((c) => ({ ...c }));
  }

  public static resetTablePreferences(
    tableId: string,
    userId?: string | null,
    schema?: TableColumnSchema[],
    allowedPermissions?: string[] | Set<string>
  ): TableColumnPreference[] {
    const prefs = this.getPreferences(userId);
    delete prefs.tablePreferences[tableId];
    this.savePreferences(prefs, userId);
    if (schema && schema.length > 0) {
      return reconcileTableColumnsPure({
        schema,
        stored: null,
        allowedPermissions,
      });
    }
    return [];
  }

  public static getModuleViewMode(
    module: string,
    defaultMode: WorkspaceViewMode = 'SMART_TABLE',
    userId?: string | null
  ): WorkspaceViewMode {
    const prefs = this.getPreferences(userId);
    return prefs.moduleViewModes[module] ?? defaultMode;
  }

  public static setModuleViewMode(
    module: string,
    mode: WorkspaceViewMode,
    userId?: string | null
  ): void {
    const prefs = this.getPreferences(userId);
    prefs.moduleViewModes[module] = mode;
    this.savePreferences(prefs, userId);
  }

  public static getUserDensityPreference(userId?: string | null): WorkspaceDensityPreference | undefined {
    const prefs = this.getPreferences(userId);
    return prefs.densityMode;
  }

  public static setUserDensityPreference(
    mode: WorkspaceDensityPreference,
    userId?: string | null
  ): void {
    const prefs = this.getPreferences(userId);
    prefs.densityMode = mode;
    this.savePreferences(prefs, userId);
  }

  public static getCollapsibleState(
    sectionId: string,
    defaultOpen = true,
    userId?: string | null
  ): boolean {
    const prefs = this.getPreferences(userId);
    if (prefs.collapsibleStates[sectionId] !== undefined) {
      return prefs.collapsibleStates[sectionId];
    }
    return defaultOpen;
  }

  public static setCollapsibleState(sectionId: string, isOpen: boolean, userId?: string | null): void {
    const prefs = this.getPreferences(userId);
    prefs.collapsibleStates[sectionId] = isOpen;
    this.savePreferences(prefs, userId);
  }

  public static resetModuleWorkspace(
    module: string,
    tableIds: string[] = [],
    userId?: string | null
  ): void {
    const prefs = this.getPreferences(userId);
    prefs.savedViews = prefs.savedViews.filter((v) => v.module !== module);
    delete prefs.defaultSavedViewByModule[module];
    delete prefs.moduleViewModes[module];
    for (const tId of tableIds) {
      delete prefs.tablePreferences[tId];
    }
    this.savePreferences(prefs, userId);
  }

  public static resetAllPreferences(userId?: string | null): void {
    this.savePreferences(this.getDefaultPreferences(), userId);
  }
}
