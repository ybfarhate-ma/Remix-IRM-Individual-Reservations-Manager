import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  LayoutGrid,
  Lock,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExportDatasetScope,
  PersonalizedWorkspaceService,
  RelativeDatePresetId,
  SmartSavedView,
  TableColumnPreference,
  TableColumnSchema,
  WorkspaceDensityPreference,
  WorkspaceViewMode,
  getSchemaColumnKey,
  reconcileTableColumnsPure,
  resolveRelativeDateFilterPure,
} from '../services/personalizedWorkspaceService';
import { densityBus, toastBus, useUiDensity } from '../utils/irmUiHelpers';

// ============================================================================
// 1. HOOK: usePersonalizedTableWorkspace
// Connects PersonalizedWorkspaceService to any operational screen and table
// ============================================================================
export interface SystemPresetViewSpec {
  id: string;
  name?: string;
  nameAr?: string;
  labelAr?: string;
  descriptionAr?: string;
  filterParams?: Record<string, any>;
  filters?: Record<string, any>;
  relativeDatePreset?: RelativeDatePresetId;
  sortBy?: string;
  sortDirection?: 'ASC' | 'DESC';
}

export type SystemViewPreset = SystemPresetViewSpec;

export interface UsePersonalizedTableWorkspaceParams {
  userId?: string | null;
  module?: string;
  moduleId?: string;
  tableId: string;
  schema: TableColumnSchema[];
  systemPresets?: SystemPresetViewSpec[];
  allowedPermissions?: string[] | Set<string>;
  defaultViewMode?: WorkspaceViewMode;
  defaultSortBy?: string;
  defaultSortDirection?: 'ASC' | 'DESC';
  onApplySavedViewState?: (view: SmartSavedView) => void;
  onApplySavedView?: (view: SmartSavedView) => void;
}

export function usePersonalizedTableWorkspace(params: UsePersonalizedTableWorkspaceParams) {
  const {
    userId: explicitUserId,
    module: moduleParam,
    moduleId: moduleIdParam,
    tableId,
    schema,
    systemPresets = [],
    allowedPermissions,
    defaultViewMode = 'SMART_TABLE',
    defaultSortBy = '',
    defaultSortDirection = 'DESC',
    onApplySavedViewState,
    onApplySavedView,
  } = params;

  const module = moduleParam || moduleIdParam || tableId;
  const activeUserId = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
  const { mode: currentDensityMode, setMode: setGlobalDensityMode } = useUiDensity();

  const [columns, setColumns] = useState<TableColumnPreference[]>(() =>
    PersonalizedWorkspaceService.getTablePreferences(tableId, activeUserId, schema, allowedPermissions) ||
    reconcileTableColumnsPure({ schema, stored: null, allowedPermissions })
  );

  const [savedViews, setSavedViews] = useState<SmartSavedView[]>(() =>
    PersonalizedWorkspaceService.getSavedViews(module, activeUserId)
  );

  const [activeViewId, setActiveViewId] = useState<string>(() => {
    const def = PersonalizedWorkspaceService.getDefaultSavedView(module, activeUserId);
    return def ? def.id : systemPresets[0]?.id || 'ALL';
  });

  const [activeSavedViewId, setActiveSavedViewIdState] = useState<string | null>(() => {
    const def = PersonalizedWorkspaceService.getDefaultSavedView(module, activeUserId);
    return def ? def.id : null;
  });

  const setActiveSavedViewId = (id: string | null) => {
    setActiveSavedViewIdState(id);
    if (id) {
      setActiveViewId(id);
    }
  };

  const [viewMode, setViewModeState] = useState<WorkspaceViewMode>(() =>
    PersonalizedWorkspaceService.getModuleViewMode(module, defaultViewMode, activeUserId)
  );

  const [sortBy, setSortBy] = useState<string>(defaultSortBy);
  const [sortDirection, setSortDirection] = useState<'ASC' | 'DESC'>(defaultSortDirection);
  const [relativeDatePreset, setRelativeDatePreset] = useState<RelativeDatePresetId>('ALL');

  const applySavedView = (view: SmartSavedView) => {
    setActiveViewId(view.id);
    setActiveSavedViewIdState(view.id);
    if (view.columns && view.columns.length > 0) {
      const reconciled = reconcileTableColumnsPure({
        schema,
        stored: view.columns,
        allowedPermissions,
      });
      setColumns(reconciled);
    }
    if (view.viewMode) {
      setViewModeState(view.viewMode);
    }
    if (view.densityMode) {
      setGlobalDensityMode(view.densityMode);
    }
    if (view.sortBy || view.sortField) {
      setSortBy(view.sortBy || view.sortField || '');
    }
    if (view.sortDirection) {
      setSortDirection(view.sortDirection);
    }
    if (view.relativeDatePreset) {
      setRelativeDatePreset(view.relativeDatePreset);
    }
    const callback = onApplySavedViewState || onApplySavedView;
    if (callback) {
      callback(view);
    }
  };

  // Re-sync whenever activeUserId, tableId, or schema permissions change
  const permSignature = useMemo(() => {
    if (!allowedPermissions) return 'ALL';
    const arr = allowedPermissions instanceof Set ? Array.from(allowedPermissions) : allowedPermissions;
    return [...arr].sort().join(',');
  }, [allowedPermissions]);

  useEffect(() => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const loadedCols =
      PersonalizedWorkspaceService.getTablePreferences(tableId, uid, schema, allowedPermissions) ||
      reconcileTableColumnsPure({ schema, stored: null, allowedPermissions });
    setColumns(loadedCols);

    const loadedViews = PersonalizedWorkspaceService.getSavedViews(module, uid);
    setSavedViews(loadedViews);

    const loadedMode = PersonalizedWorkspaceService.getModuleViewMode(module, defaultViewMode, uid);
    setViewModeState(loadedMode);

    const defaultSaved = PersonalizedWorkspaceService.getDefaultSavedView(module, uid);
    if (defaultSaved) {
      applySavedView(defaultSaved);
    } else {
      setActiveSavedViewIdState(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module, tableId, activeUserId, permSignature]);

  const schemaByKey = useMemo(
    () =>
      new Map(
        schema.map((s) => {
          const k = getSchemaColumnKey(s);
          return [k, { ...s, key: k, id: k }];
        })
      ),
    [schema]
  );

  const schemaById = useMemo(() => {
    const rec: Record<string, TableColumnSchema> = {};
    for (const [k, s] of schemaByKey.entries()) {
      rec[k] = s;
    }
    return rec;
  }, [schemaByKey]);

  const orderedVisibleColumns = useMemo(() => {
    return [...columns]
      .filter((c) => c.visible && schemaByKey.has(c.columnKey))
      .sort((a, b) => a.order - b.order)
      .map((pref) => {
        const colSchema = schemaByKey.get(pref.columnKey)!;
        const w = pref.widthPx ?? colSchema.defaultWidthPx ?? 150;
        return {
          pref,
          schema: colSchema,
          columnKey: pref.columnKey,
          columnId: pref.columnKey,
          widthPx: w,
          visible: pref.visible,
          order: pref.order,
          locked: Boolean(pref.locked || colSchema.required),
        };
      });
  }, [columns, schemaByKey]);

  const updateColumns = (nextCols: TableColumnPreference[]) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const saved = PersonalizedWorkspaceService.saveTablePreferences(
      tableId,
      nextCols,
      uid,
      schema,
      allowedPermissions
    );
    setColumns(saved);
  };

  const toggleColumnVisibility = (columnKey: string) => {
    const targetSchema = schemaByKey.get(columnKey);
    if (targetSchema?.required) {
      toastBus.show('هذا العمود التشغيلي أساسي ولا يمكن إخفاؤه حفاظاً على سلامة المتابعة.', 'warning');
      return;
    }
    const next = columns.map((c) =>
      c.columnKey === columnKey ? { ...c, visible: !c.visible } : c
    );
    updateColumns(next);
  };

  const moveColumnOrder = (columnKey: string, direction: 'UP' | 'DOWN') => {
    const sorted = [...columns].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((c) => c.columnKey === columnKey);
    if (idx < 0) return;
    const targetIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const temp = sorted[idx];
    sorted[idx] = sorted[targetIdx];
    sorted[targetIdx] = temp;
    const reassigned = sorted.map((c, i) => ({ ...c, order: i + 1 }));
    updateColumns(reassigned);
  };

  const setColumnWidth = (columnKey: string, widthPx: number) => {
    const colSchema = schemaByKey.get(columnKey);
    const minW = colSchema?.minWidthPx ?? 80;
    const maxW = colSchema?.maxWidthPx ?? 560;
    const clamped = Math.max(minW, Math.min(maxW, Math.round(widthPx)));
    const next = columns.map((c) =>
      c.columnKey === columnKey ? { ...c, widthPx: clamped } : c
    );
    updateColumns(next);
  };

  const resetColumnsToDefault = () => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const defaults = PersonalizedWorkspaceService.resetTablePreferences(
      tableId,
      uid,
      schema,
      allowedPermissions
    );
    setColumns(defaults);
    toastBus.show('تمت استعادة الأعمدة والأحجام الافتراضية للجدول.', 'info');
  };

  const setViewMode = (mode: WorkspaceViewMode) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    setViewModeState(mode);
    PersonalizedWorkspaceService.setModuleViewMode(module, mode, uid);
  };

  const handleSort = (colKey: string) => {
    if (sortBy === colKey) {
      setSortDirection((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortBy(colKey);
      setSortDirection('ASC');
    }
  };

  const refreshSavedViews = () => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    setSavedViews(PersonalizedWorkspaceService.getSavedViews(module, uid));
  };

  const createOrUpdateSavedView = (paramsInput: {
    id?: string;
    name?: string;
    nameAr?: string;
    filterParams?: Record<string, any>;
    filters?: Record<string, any>;
    searchQuery?: string;
    sortField?: string;
    sortBy?: string;
    sortDirection?: 'ASC' | 'DESC';
    relativeDatePreset?: RelativeDatePresetId;
    isDefault?: boolean;
    setAsDefault?: boolean;
  }): SmartSavedView => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const fp = paramsInput.filterParams || paramsInput.filters || {};
    const resolvedName = (paramsInput.name || paramsInput.nameAr || '').trim() || 'عرض تشغيلي مخصص';
    const isDef = Boolean(paramsInput.isDefault ?? paramsInput.setAsDefault);
    const view: SmartSavedView = {
      id: paramsInput.id || `sv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: resolvedName,
      module,
      tableId,
      filterParams: { ...fp },
      filters: { ...fp },
      searchQuery: paramsInput.searchQuery || '',
      sortBy: paramsInput.sortBy || paramsInput.sortField || sortBy,
      sortField: paramsInput.sortField || paramsInput.sortBy || sortBy,
      sortDirection: paramsInput.sortDirection || sortDirection,
      relativeDatePreset: paramsInput.relativeDatePreset || relativeDatePreset,
      viewMode,
      densityMode: currentDensityMode,
      columns: columns.map((c) => ({ ...c })),
      isDefault: isDef,
      createdAt: new Date().toISOString(),
    };
    const saved = PersonalizedWorkspaceService.saveSmartView(view, uid);
    refreshSavedViews();
    setActiveViewId(saved.id);
    setActiveSavedViewIdState(saved.id);
    toastBus.show(`تم حفظ طريقة العرض "${saved.name}" بنجاح.`, 'success');
    return saved;
  };

  const renameSavedView = (viewId: string, newName: string) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const updated = PersonalizedWorkspaceService.renameSmartView(viewId, newName, uid);
    if (updated) {
      refreshSavedViews();
      toastBus.show(`تمت إعادة تسمية العرض إلى "${updated.name}".`, 'success');
    }
  };

  const duplicateSavedView = (viewId: string) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    const dup = PersonalizedWorkspaceService.duplicateSmartView(viewId, undefined, uid);
    if (dup) {
      refreshSavedViews();
      setActiveViewId(dup.id);
      setActiveSavedViewIdState(dup.id);
      toastBus.show(`تم نسخ طريقة العرض باسم "${dup.name}".`, 'success');
    }
  };

  const deleteSavedView = (viewId: string) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    PersonalizedWorkspaceService.deleteSmartView(viewId, uid);
    refreshSavedViews();
    if (activeViewId === viewId || activeSavedViewId === viewId) {
      setActiveViewId(systemPresets[0]?.id || 'ALL');
      setActiveSavedViewIdState(null);
    }
    toastBus.show('تم حذف طريقة العرض المحفوظة.', 'info');
  };

  const toggleDefaultSavedView = (viewId: string | null) => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    if (!viewId) {
      PersonalizedWorkspaceService.setDefaultSavedView(module, null, uid);
      refreshSavedViews();
      return;
    }
    const currentDef = PersonalizedWorkspaceService.getDefaultSavedView(module, uid);
    const nextId = currentDef?.id === viewId ? null : viewId;
    PersonalizedWorkspaceService.setDefaultSavedView(module, nextId, uid);
    refreshSavedViews();
    toastBus.show(
      nextId ? 'تم تعيين طريقة العرض كافتراضية عند فتح القسم.' : 'تم إلغاء تعيين العرض الافتراضي.',
      'success'
    );
  };

  const resetEntireModuleWorkspace = () => {
    const uid = explicitUserId || PersonalizedWorkspaceService.getActiveUserContext();
    PersonalizedWorkspaceService.resetModuleWorkspace(module, [tableId], uid);
    const defaultCols = reconcileTableColumnsPure({ schema, stored: null, allowedPermissions });
    setColumns(defaultCols);
    setSavedViews([]);
    setActiveViewId(systemPresets[0]?.id || 'ALL');
    setActiveSavedViewIdState(null);
    setViewModeState(defaultViewMode);
    setSortBy(defaultSortBy);
    setSortDirection(defaultSortDirection);
    setRelativeDatePreset('ALL');
    toastBus.show('تمت استعادة مساحة العمل الافتراضية لهذا القسم.', 'info');
  };

  return {
    columns,
    orderedVisibleColumns,
    schemaByKey,
    schemaById,
    savedViews,
    systemPresets,
    activeViewId,
    setActiveViewId,
    activeSavedViewId,
    setActiveSavedViewId,
    applySavedView,
    viewMode,
    setViewMode,
    handleSetViewMode: setViewMode,
    sortBy,
    setSortBy,
    sortDirection,
    setSortDirection,
    handleSort,
    relativeDatePreset,
    setRelativeDatePreset,
    toggleColumnVisibility,
    moveColumnOrder,
    moveColumn: moveColumnOrder,
    setColumnWidth,
    resizeColumn: setColumnWidth,
    resetColumnsToDefault,
    createOrUpdateSavedView,
    handleSaveCurrentView: createOrUpdateSavedView,
    renameSavedView,
    handleRenameSavedView: renameSavedView,
    duplicateSavedView,
    handleDuplicateSavedView: duplicateSavedView,
    deleteSavedView,
    handleDeleteSavedView: deleteSavedView,
    toggleDefaultSavedView,
    handleSetDefaultSavedView: toggleDefaultSavedView,
    resetEntireModuleWorkspace,
  };
}

// ============================================================================
// 2. COMPONENT: EnterpriseWorkspaceToolbar
// Unified Saved Views selector, CRUD, ViewMode switcher, Column Customizer,
// Relative Date Quick Filter, and Export Scope Selector
// ============================================================================
export interface ActiveFilterChipItem {
  id: string;
  labelAr: string;
  valueAr?: string;
  onRemove?: () => void;
}

export interface EnterpriseWorkspaceToolbarProps {
  testIdPrefix?: string;
  module?: string;
  tableId?: string;
  schema?: TableColumnSchema[];
  schemaById?: Record<string, TableColumnSchema>;
  columns: TableColumnPreference[];
  savedViews: SmartSavedView[];
  systemPresets?: SystemPresetViewSpec[];
  activeViewId?: string;
  activePresetId?: string;
  activeSavedViewId?: string | null;
  onSelectSystemPreset?: (preset: SystemPresetViewSpec & { filters: Record<string, any>; filterParams: Record<string, any> }) => void;
  onSelectPreset?: (preset: SystemPresetViewSpec & { filters: Record<string, any>; filterParams: Record<string, any> }) => void;
  onSelectSavedView?: (view: SmartSavedView) => void;
  onApplySavedView?: (view: SmartSavedView) => void;
  onSaveNewView?: (name: string, isDefault: boolean) => void;
  onSaveCurrentView?: (name: string, isDefault: boolean) => void;
  onUpdateActiveView?: (viewId: string) => void;
  onRenameView?: (viewId: string, newName: string) => void;
  onRenameSavedView?: (viewId: string, newName: string) => void;
  onDuplicateView?: (viewId: string) => void;
  onDuplicateSavedView?: (viewId: string) => void;
  onDeleteView?: (viewId: string) => void;
  onDeleteSavedView?: (viewId: string) => void;
  onToggleDefaultView?: (viewId: string) => void;
  onSetDefaultSavedView?: (viewId: string | null) => void;
  onToggleColumnVisibility?: (columnKey: string) => void;
  onToggleColumn?: (columnKey: string) => void;
  onMoveColumnOrder?: (columnKey: string, direction: 'UP' | 'DOWN') => void;
  onMoveColumn?: (columnKey: string, direction: 'UP' | 'DOWN') => void;
  onSetColumnWidth?: (columnKey: string, widthPx: number) => void;
  onResizeColumn?: (columnKey: string, widthPx: number) => void;
  onResetColumns: () => void;
  onResetWorkspace?: () => void;
  viewMode?: WorkspaceViewMode;
  onViewModeChange?: (mode: WorkspaceViewMode) => void;
  showViewModeToggle?: boolean;
  densityMode?: WorkspaceDensityPreference;
  onDensityModeChange?: (mode: WorkspaceDensityPreference) => void;
  relativeDatePreset?: RelativeDatePresetId;
  onRelativeDatePresetChange?: (preset: RelativeDatePresetId) => void;
  showRelativeDateFilter?: boolean;
  activeFilterChips?: ActiveFilterChipItem[];
  onClearAllFilters?: () => void;
  totalCount?: number;
  filteredCount?: number;
  exportScope?: ExportDatasetScope;
  onExportScopeChange?: (scope: ExportDatasetScope) => void;
  onExecuteExport?: (scope: ExportDatasetScope) => void;
  extraControls?: React.ReactNode;
}

const RELATIVE_DATE_PRESET_LABELS: Array<{ id: RelativeDatePresetId; labelAr: string }> = [
  { id: 'ALL', labelAr: 'كل التواريخ' },
  { id: 'TODAY', labelAr: 'اليوم' },
  { id: 'TOMORROW', labelAr: 'غداً' },
  { id: 'NEXT_7_DAYS', labelAr: '7 أيام قادمة' },
  { id: 'CURRENT_MONTH', labelAr: 'الشهر الحالي' },
];

export const EnterpriseWorkspaceToolbar: React.FC<EnterpriseWorkspaceToolbarProps> = ({
  testIdPrefix,
  tableId: tableIdProp,
  schema: schemaProp,
  schemaById,
  columns,
  savedViews,
  systemPresets = [],
  activeViewId: activeViewIdProp,
  activePresetId,
  activeSavedViewId,
  onSelectSystemPreset,
  onSelectPreset,
  onSelectSavedView,
  onApplySavedView,
  onSaveNewView,
  onSaveCurrentView,
  onUpdateActiveView,
  onRenameView,
  onRenameSavedView,
  onDuplicateView,
  onDuplicateSavedView,
  onDeleteView,
  onDeleteSavedView,
  onToggleDefaultView,
  onSetDefaultSavedView,
  onToggleColumnVisibility,
  onToggleColumn,
  onMoveColumnOrder,
  onMoveColumn,
  onSetColumnWidth,
  onResizeColumn,
  onResetColumns,
  onResetWorkspace,
  viewMode = 'SMART_TABLE',
  onViewModeChange,
  showViewModeToggle = true,
  relativeDatePreset = 'ALL',
  onRelativeDatePresetChange,
  showRelativeDateFilter = false,
  activeFilterChips = [],
  onClearAllFilters,
  totalCount,
  filteredCount,
  exportScope = 'FILTERED_DATASET',
  onExportScopeChange,
  onExecuteExport,
  extraControls,
}) => {
  const tableId = tableIdProp || testIdPrefix || 'workspace_table';
  const activeViewId = activeSavedViewId || activeViewIdProp || activePresetId || 'ALL';
  const handleSelectPreset = onSelectSystemPreset || onSelectPreset;
  const handleSelectSaved = onSelectSavedView || onApplySavedView;
  const handleSaveView = onSaveNewView || onSaveCurrentView || (() => {});
  const handleRename = onRenameView || onRenameSavedView || (() => {});
  const handleDuplicate = onDuplicateView || onDuplicateSavedView || (() => {});
  const handleDelete = onDeleteView || onDeleteSavedView || (() => {});
  const handleToggleDefault =
    onToggleDefaultView ||
    ((vId: string) => {
      if (onSetDefaultSavedView) onSetDefaultSavedView(vId);
    });
  const handleToggleCol = onToggleColumnVisibility || onToggleColumn || (() => {});
  const handleMoveCol = onMoveColumnOrder || onMoveColumn || (() => {});
  const handleResizeCol = onSetColumnWidth || onResizeColumn || (() => {});

  const [showColumnPopover, setShowColumnPopover] = useState(false);
  const [showSaveViewModal, setShowSaveViewModal] = useState(false);
  const [showManageViewsPopover, setShowManageViewsPopover] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [newViewIsDefault, setNewViewIsDefault] = useState(false);
  const [renamingViewId, setRenamingViewId] = useState<string | null>(null);
  const [renamingText, setRenamingText] = useState('');

  const { mode: densityMode, setMode: setDensityMode } = useUiDensity();

  const schemaMap = useMemo(() => {
    if (schemaProp && schemaProp.length > 0) {
      return new Map(schemaProp.map((s) => [getSchemaColumnKey(s), s]));
    }
    if (schemaById) {
      return new Map(Object.entries(schemaById));
    }
    return new Map<string, TableColumnSchema>();
  }, [schemaProp, schemaById]);

  const sortedColumns = useMemo(
    () => [...columns].filter((c) => schemaMap.has(c.columnKey)).sort((a, b) => a.order - b.order),
    [columns, schemaMap]
  );

  const visibleColCount = sortedColumns.filter((c) => c.visible).length;
  const activeCustomView = savedViews.find((v) => v.id === activeViewId);

  const resolvedDateInfo = useMemo(
    () => resolveRelativeDateFilterPure(relativeDatePreset),
    [relativeDatePreset]
  );

  return (
    <div
      data-testid={`workspace-toolbar-${tableId}`}
      className="bg-white rounded-xl border border-[#E2E0D8] p-2.5 sm:p-3 space-y-2.5 shadow-[0_1px_2px_rgba(15,29,58,0.03)] text-xs"
    >
      {/* Row 1: Smart Saved Views Bar + Custom Views + Save/Manage Controls + Table/Card & Column Customizer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Saved Views Pills (System Presets + User Custom Views) */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F1D3A] px-1.5 py-1">
            <Bookmark className="w-3.5 h-3.5 text-[#C9A84C] shrink-0" />
            <span>طرق العرض:</span>
          </span>

          {/* Built-in System Presets */}
          {systemPresets.map((preset) => {
            const isActive = !activeSavedViewId && activeViewId === preset.id;
            const presetLabel = preset.name || preset.nameAr || preset.labelAr || preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={testIdPrefix ? `${testIdPrefix}-preset-${preset.id}` : `preset-view-${preset.id}`}
                onClick={() =>
                  handleSelectPreset &&
                  handleSelectPreset({
                    ...preset,
                    filters: preset.filters || preset.filterParams || {},
                    filterParams: preset.filterParams || preset.filters || {},
                  })
                }
                title={preset.descriptionAr || presetLabel}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                  isActive
                    ? 'bg-[#0F1D3A] text-white shadow-2xs'
                    : 'bg-[#FAF8F5] text-slate-700 border border-[#E2E0D8] hover:border-[#0F1D3A]'
                }`}
              >
                <span>{presetLabel}</span>
              </button>
            );
          })}

          {/* User Saved Custom Views */}
          {savedViews.map((sv) => {
            const isActive = activeViewId === sv.id;
            return (
              <div
                key={sv.id}
                className={`inline-flex items-center rounded-lg border text-[11px] font-bold transition-all ${
                  isActive
                    ? 'bg-[#6E1423] text-white border-[#6E1423] shadow-2xs'
                    : 'bg-[#FBF7EC] text-[#0F1D3A] border-[#C9A84C]/60 hover:border-[#0F1D3A]'
                }`}
              >
                <button
                  type="button"
                  data-testid={`saved-view-chip-${sv.id}`}
                  onClick={() => {
                    if (sv.densityMode) {
                      setDensityMode(sv.densityMode);
                    }
                    if (handleSelectSaved) handleSelectSaved(sv);
                  }}
                  className="px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer"
                >
                  {sv.isDefault && (
                    <Star className="w-3 h-3 text-[#C9A84C] fill-[#C9A84C] shrink-0" />
                  )}
                  <span>{sv.name}</span>
                </button>
              </div>
            );
          })}

          {/* Button: Save Current State as Smart View */}
          <button
            type="button"
            data-testid={`save-smart-view-btn-${tableId}`}
            onClick={() => {
              setNewViewName('');
              setNewViewIsDefault(false);
              setShowSaveViewModal((prev) => !prev);
            }}
            className="px-2.5 py-1 rounded-lg border border-dashed border-[#0F1D3A]/40 bg-[#FAF8F5] hover:bg-[#0F1D3A] hover:text-white text-[#0F1D3A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>حفظ العرض الحالي</span>
          </button>

          {/* If an active custom view is selected, quick overwrite/save button */}
          {activeCustomView && onUpdateActiveView && (
            <button
              type="button"
              data-testid={`update-active-view-btn-${tableId}`}
              onClick={() => onUpdateActiveView(activeCustomView.id)}
              title="تحديث طريقة العرض النشطة بالفلاتر والأعمدة الحالية"
              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0D684E] border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3 h-3" />
              <span>تحديث "{activeCustomView.name}"</span>
            </button>
          )}

          {/* Manage Saved Views Button */}
          {savedViews.length > 0 && (
            <button
              type="button"
              data-testid={`manage-saved-views-btn-${tableId}`}
              onClick={() => setShowManageViewsPopover((prev) => !prev)}
              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>إدارة العروض ({savedViews.length})</span>
            </button>
          )}
        </div>

        {/* Right Side: Relative Dates + View Mode Toggle + Density + Column Customizer + Export Scope */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {typeof filteredCount === 'number' && (
            <span
              data-testid={`workspace-record-counter-${tableId}`}
              className="px-2 py-1 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8] text-[11px] font-mono font-bold text-[#0F1D3A] tabular-nums"
            >
              {typeof totalCount === 'number' && totalCount !== filteredCount
                ? `${filteredCount} من ${totalCount} سجل`
                : `${filteredCount} سجل`}
            </span>
          )}

          {showRelativeDateFilter && onRelativeDatePresetChange && (
            <select
              aria-label="فلتر التاريخ النسبي الديناميكي"
              data-testid={`relative-date-select-${tableId}`}
              value={relativeDatePreset}
              onChange={(e) => onRelativeDatePresetChange(e.target.value as RelativeDatePresetId)}
              className="px-2 py-1 rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] text-[11px] font-bold text-[#0F1D3A] cursor-pointer"
            >
              {RELATIVE_DATE_PRESET_LABELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.labelAr}
                </option>
              ))}
            </select>
          )}

          {/* View Mode Switcher: Concise Operational Table vs Cards */}
          {showViewModeToggle && onViewModeChange && (
            <div
              data-testid={`view-mode-switcher-${tableId}`}
              className="inline-flex items-center p-0.5 rounded-lg bg-[#F1EFEA] border border-[#E2E0D8]"
            >
              <button
                type="button"
                data-testid={`view-mode-table-${tableId}`}
                aria-pressed={viewMode === 'SMART_TABLE'}
                onClick={() => onViewModeChange('SMART_TABLE')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'SMART_TABLE'
                    ? 'bg-[#0F1D3A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#0F1D3A]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>جدول تشغيلي</span>
              </button>
              <button
                type="button"
                data-testid={`view-mode-cards-${tableId}`}
                aria-pressed={viewMode === 'CARDS'}
                onClick={() => onViewModeChange('CARDS')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'CARDS'
                    ? 'bg-[#0F1D3A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#0F1D3A]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>بطاقات</span>
              </button>
            </div>
          )}

          {/* Column Customization Trigger */}
          <button
            type="button"
            data-testid={`customize-columns-btn-${tableId}`}
            onClick={() => setShowColumnPopover((prev) => !prev)}
            aria-expanded={showColumnPopover}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showColumnPopover
                ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                : 'bg-[#FAF8F5] text-[#0F1D3A] border-[#E2E0D8] hover:border-[#0F1D3A]'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>تخصيص الأعمدة</span>
            <span className="px-1.5 py-0.2 rounded bg-[#C9A84C]/25 text-[10px] font-mono font-bold tabular-nums">
              {visibleColCount}/{sortedColumns.length}
            </span>
          </button>

          {/* Optional Export Scope Selector */}
          {onExecuteExport && (
            <div className="inline-flex items-center rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] overflow-hidden">
              {onExportScopeChange && (
                <select
                  aria-label="نطاق التصدير"
                  data-testid={`export-scope-select-${tableId}`}
                  value={exportScope}
                  onChange={(e) => onExportScopeChange(e.target.value as ExportDatasetScope)}
                  className="px-2 py-1 bg-transparent text-[11px] font-semibold text-[#0F1D3A] border-e border-[#E2E0D8] focus:outline-none cursor-pointer"
                >
                  <option value="FILTERED_DATASET">تصدير النتائج المصفاة (كامل الحقول)</option>
                  <option value="VISIBLE_COLUMNS_ONLY">تصدير الأعمدة الظاهرة فقط</option>
                  <option value="COMPLETE_DATASET">تصدير كامل البيانات (بدون فلترة)</option>
                </select>
              )}
              <button
                type="button"
                data-testid={`execute-export-btn-${tableId}`}
                onClick={() => onExecuteExport(exportScope)}
                className="px-2.5 py-1 bg-[#0F1D3A] hover:bg-[#1a2f5e] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#C9A84C]" />
                <span>تصدير</span>
              </button>
            </div>
          )}

          {extraControls}
        </div>
      </div>

      {/* Inline Save Smart View Form (No browser native prompt) */}
      {showSaveViewModal && (
        <div
          data-testid={`save-smart-view-panel-${tableId}`}
          className="p-3 rounded-xl bg-[#FAF8F5] border border-[#C9A84C] flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <Bookmark className="w-4 h-4 text-[#6E1423] shrink-0" />
            <input
              type="text"
              data-testid={`save-smart-view-name-input-${tableId}`}
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="اسم طريقة العرض (مثال: متابعة وصول الأسبوع - ذمم معلقة)..."
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#E2E0D8] bg-white text-xs font-semibold text-[#0F1D3A] focus:border-[#0F1D3A] focus:outline-none"
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F1D3A] cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid={`save-smart-view-default-checkbox-${tableId}`}
                checked={newViewIsDefault}
                onChange={(e) => setNewViewIsDefault(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>تعيين كعرض افتراضي لي في هذا القسم</span>
            </label>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid={`confirm-save-smart-view-btn-${tableId}`}
              onClick={() => {
                if (!newViewName.trim()) {
                  toastBus.show('يرجى إدخال اسم واضح لطريقة العرض قبل الحفظ.', 'warning');
                  return;
                }
                handleSaveView(newViewName.trim(), newViewIsDefault);
                setNewViewName('');
                setShowSaveViewModal(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2f5e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>حفظ العرض</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSaveViewModal(false)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Manage Saved Views Panel (Rename, Duplicate, Set Default, Delete) */}
      {showManageViewsPopover && savedViews.length > 0 && (
        <div
          data-testid={`manage-saved-views-panel-${tableId}`}
          className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8] space-y-2"
        >
          <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-1.5">
            <span className="font-bold text-[#0F1D3A] text-xs">
              إدارة طرق العرض المحفوظة للمستخدم الحالي
            </span>
            <button
              type="button"
              onClick={() => setShowManageViewsPopover(false)}
              className="text-slate-500 hover:text-[#0F1D3A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-[#ECEAE3]">
            {savedViews.map((sv) => (
              <div
                key={sv.id}
                className="py-2 flex flex-wrap items-center justify-between gap-2"
              >
                {renamingViewId === sv.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="text"
                      data-testid={`rename-view-input-${sv.id}`}
                      value={renamingText}
                      onChange={(e) => setRenamingText(e.target.value)}
                      className="px-2.5 py-1 rounded border border-[#0F1D3A] bg-white text-xs font-bold text-[#0F1D3A]"
                    />
                    <button
                      type="button"
                      data-testid={`confirm-rename-view-${sv.id}`}
                      onClick={() => {
                        if (renamingText.trim()) {
                          handleRename(sv.id, renamingText.trim());
                        }
                        setRenamingViewId(null);
                      }}
                      className="px-2 py-1 rounded bg-[#0D684E] text-white text-[11px] font-bold cursor-pointer"
                    >
                      حفظ الاسم
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingViewId(null)}
                      className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px] cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#0F1D3A]">{sv.name}</span>
                    {sv.isDefault && (
                      <span className="px-1.5 py-0.5 rounded bg-[#C9A84C]/25 text-[#0F1D3A] text-[10px] font-bold">
                        افتراضي
                      </span>
                    )}
                    {sv.relativeDatePreset && sv.relativeDatePreset !== 'ALL' && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200 text-[10px]">
                        تاريخ ديناميكي: {sv.relativeDatePreset}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`set-default-view-${sv.id}`}
                    onClick={() => handleToggleDefault(sv.id)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      sv.isDefault
                        ? 'bg-[#C9A84C] text-[#0F1D3A]'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Star className="w-3 h-3" />
                    <span>{sv.isDefault ? 'الافتراضي' : 'تعيين كافتراضي'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`start-rename-view-${sv.id}`}
                    onClick={() => {
                      setRenamingViewId(sv.id);
                      setRenamingText(sv.name);
                    }}
                    className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>تسمية</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`duplicate-view-${sv.id}`}
                    onClick={() => handleDuplicate(sv.id)}
                    className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>نسخ</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`delete-view-${sv.id}`}
                    onClick={() => handleDelete(sv.id)}
                    className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-[#6E1423] hover:bg-rose-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Column Customizer Panel (Show/Hide, Reorder Up/Down, Adjust Width Px, Reset Defaults) */}
      {showColumnPopover && (
        <div
          data-testid={`column-customizer-panel-${tableId}`}
          className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#0F1D3A]/25 space-y-3 shadow-inner"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D8] pb-2">
            <div>
              <h4 className="font-bold text-[#0F1D3A] text-xs flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#6E1423]" />
                <span>تخصيص أعمدة الجدول وترتيبها وعرضها (يحفظ تلقائياً لكل مستخدم)</span>
              </h4>
              <p className="text-[11px] text-slate-500">
                الأعمدة الأساسية والتنبيهات التحذيرية مقفلة لضمان عدم إخفاء أي التزام مالي أو تشغيلي حرج.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {/* Density Quick Selector inside Customizer */}
              <div className="inline-flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-[#E2E0D8]">
                <span className="text-[10px] font-bold text-slate-500">الكثافة:</span>
                {(['COMFORTABLE', 'STANDARD', 'COMPACT'] as WorkspaceDensityPreference[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    data-testid={`toolbar-density-${d.toLowerCase()}`}
                    onClick={() => {
                      densityBus.setMode(d);
                      PersonalizedWorkspaceService.setUserDensityPreference(d);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      densityMode === d
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {d === 'COMFORTABLE' ? 'مريح' : d === 'COMPACT' ? 'مدمج' : 'قياسي'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid={`reset-columns-default-btn-${tableId}`}
                onClick={onResetColumns}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[#0F1D3A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-[#6E1423]" />
                <span>استعادة الأعمدة الافتراضية</span>
              </button>

              {onResetWorkspace && (
                <button
                  type="button"
                  data-testid={`reset-entire-workspace-btn-${tableId}`}
                  onClick={onResetWorkspace}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-[#6E1423] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إعادة ضبط القسم بالكامل</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowColumnPopover(false)}
                aria-label="إغلاق تخصيص الأعمدة"
                className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0F1D3A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {sortedColumns.map((col, idx) => {
              const colSchema = schemaMap.get(col.columnKey);
              if (!colSchema) return null;
              const isLocked = Boolean(colSchema.required);
              const minW = colSchema.minWidthPx ?? 80;
              const maxW = colSchema.maxWidthPx ?? 520;
              const currentW = col.widthPx ?? colSchema.defaultWidthPx ?? 150;

              return (
                <div
                  key={col.columnKey}
                  data-testid={`column-pref-item-${col.columnKey}`}
                  className={`p-2.5 rounded-lg border flex flex-col justify-between gap-2 transition-colors ${
                    col.visible
                      ? 'bg-white border-[#E2E0D8]'
                      : 'bg-slate-100/70 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#0F1D3A] text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-[#0F1D3A] truncate">
                        {colSchema.labelAr}
                      </span>
                      {isLocked && (
                        <span
                          title="عمود تشغيلي أساسي لا يمكن إخفاؤه"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-semibold shrink-0"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>أساسي</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Show / Hide button */}
                      <button
                        type="button"
                        disabled={isLocked}
                        data-testid={`toggle-col-vis-${col.columnKey}`}
                        onClick={() => handleToggleCol(col.columnKey)}
                        className={`px-2 py-1 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          col.visible
                            ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {col.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{col.visible ? 'ظاهر' : 'مخفي'}</span>
                      </button>

                      {/* Reorder buttons (Accessible on Keyboard & Mobile) */}
                      <button
                        type="button"
                        disabled={idx === 0}
                        data-testid={`move-col-up-${col.columnKey}`}
                        onClick={() => handleMoveCol(col.columnKey, 'UP')}
                        aria-label={`تحريك عمود ${colSchema.labelAr} للأمام`}
                        title="تقديم العمود في الترتيب"
                        className="px-1.5 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#0F1D3A] disabled:opacity-35 cursor-pointer font-bold"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedColumns.length - 1}
                        data-testid={`move-col-down-${col.columnKey}`}
                        onClick={() => handleMoveCol(col.columnKey, 'DOWN')}
                        aria-label={`تحريك عمود ${colSchema.labelAr} للخلف`}
                        title="تأخير العمود في الترتيب"
                        className="px-1.5 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#0F1D3A] disabled:opacity-35 cursor-pointer font-bold"
                      >
                        ▼
                      </button>
                    </div>
                  </div>

                  {/* Column Width Control (Range + Quick Steppers for Keyboard & Mobile accessibility) */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[10px]">
                    <span className="text-slate-500 font-semibold">
                      العرض: <strong className="font-mono text-[#0F1D3A]">{currentW}px</strong>
                    </span>
                    <div className="flex items-center gap-1 flex-1 max-w-[190px]">
                      <button
                        type="button"
                        data-testid={`col-width-dec-${col.columnKey}`}
                        onClick={() => handleResizeCol(col.columnKey, currentW - 20)}
                        className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[#0F1D3A] font-mono font-bold cursor-pointer"
                        title="تضييق العمود (-20px)"
                      >
                        -
                      </button>
                      <input
                        type="range"
                        aria-label={`عرض عمود ${colSchema.labelAr}`}
                        data-testid={`col-width-slider-${col.columnKey}`}
                        min={minW}
                        max={maxW}
                        step={10}
                        value={currentW}
                        onChange={(e) => handleResizeCol(col.columnKey, Number(e.target.value))}
                        className="w-full accent-[#0F1D3A] cursor-pointer"
                      />
                      <button
                        type="button"
                        data-testid={`col-width-inc-${col.columnKey}`}
                        onClick={() => handleResizeCol(col.columnKey, currentW + 20)}
                        className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[#0F1D3A] font-mono font-bold cursor-pointer"
                        title="توسيع العمود (+20px)"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Row 2: Active Filters & Relative Date Chips Bar */}
      {(activeFilterChips.length > 0 || relativeDatePreset !== 'ALL' || activeCustomView) && (
        <div
          data-testid={`active-filters-bar-${tableId}`}
          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECEAE3]"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
              <Filter className="w-3 h-3 text-[#6E1423]" />
              <span>المحددات النشطة:</span>
            </span>

            {activeCustomView && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#6E1423]/10 text-[#6E1423] border border-[#6E1423]/25 text-[11px] font-bold">
                <span>العرض المحفوظ: {activeCustomView.name}</span>
              </span>
            )}

            {relativeDatePreset !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-900 border border-sky-200 text-[11px] font-semibold">
                <span>{resolvedDateInfo.descriptionAr}</span>
                {onRelativeDatePresetChange && (
                  <button
                    type="button"
                    onClick={() => onRelativeDatePresetChange('ALL')}
                    aria-label="إزالة فلتر التاريخ النسبي"
                    className="hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            )}

            {activeFilterChips.map((chip) => (
              <span
                key={chip.id}
                data-testid={`active-filter-chip-${chip.id}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF8F5] text-[#0F1D3A] border border-[#E2E0D8] text-[11px] font-semibold"
              >
                <span className="text-slate-500">{chip.labelAr}:</span>
                <span className="font-bold">{chip.valueAr}</span>
                {chip.onRemove && (
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`إزالة فلتر ${chip.labelAr}`}
                    className="text-slate-400 hover:text-[#6E1423] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          {onClearAllFilters && (
            <button
              type="button"
              data-testid={`clear-all-filters-btn-${tableId}`}
              onClick={onClearAllFilters}
              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#6E1423] border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>مسح جميع الفلاتر</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. COMPONENT: EnterprisePaginationBar
// Keeps high-density tables fast and readable while preserving context
// ============================================================================
export interface EnterprisePaginationBarProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  tableId?: string;
}

export const EnterprisePaginationBar: React.FC<EnterprisePaginationBarProps> = ({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  tableId = 'table',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      data-testid={`pagination-bar-${tableId}`}
      className="px-3.5 py-2.5 bg-[#FAF8F5] border-t border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <div className="flex items-center gap-2 text-[11px] text-slate-600">
        <span>
          عرض <strong className="font-mono text-[#0F1D3A]">{startIdx}</strong> -{' '}
          <strong className="font-mono text-[#0F1D3A]">{endIdx}</strong> من أصل{' '}
          <strong className="font-mono text-[#0F1D3A]">{totalItems}</strong> سجل
        </span>
        <select
          aria-label="عدد السجلات في الصفحة"
          data-testid={`page-size-select-${tableId}`}
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="px-2 py-0.5 rounded border border-[#E2E0D8] bg-white text-[11px] font-mono font-bold text-[#0F1D3A] cursor-pointer"
        >
          <option value={10}>10 / صفحة</option>
          <option value={25}>25 / صفحة</option>
          <option value={50}>50 / صفحة</option>
          <option value={100}>100 / صفحة</option>
          <option value={9999}>عرض الكل</option>
        </select>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="px-2 py-1 rounded border border-[#E2E0D8] bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-bold text-[#0F1D3A] inline-flex items-center gap-1 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
            <span>السابق</span>
          </button>
          <span className="px-2.5 py-1 rounded bg-white border border-[#E2E0D8] font-mono text-[11px] font-bold text-[#0F1D3A]">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="px-2 py-1 rounded border border-[#E2E0D8] bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-bold text-[#0F1D3A] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>التالي</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
