import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { irmRepository } from '../repositories/irmRepository';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import type { Role, User } from '../types/irm';
import {
  CENTRALIZED_PERMISSION_CATALOG,
  PERMISSION_ACTION_CATEGORY_LABELS_AR,
  PERMISSION_CATALOG_MODULES,
  roleHasSinglePermission,
} from '../services/permissionCatalog';
import { formatDate } from '../utils/formatDate';
import { useUiDensity } from '../utils/irmUiHelpers';

interface UserAndRoleManagementPanelProps {
  snapshot: IrmDatabaseSnapshot;
  onSessionInvalidated?: () => void;
}

type AdminTabId = 'USERS' | 'ROLES' | 'SECURITY_SESSIONS' | 'AUDIT_LOG';

function formatTimestampDdMmYyyy(iso?: string | null): string {
  if (!iso) return '—';
  const datePart = formatDate(iso.slice(0, 10));
  const timePart = iso.includes('T') ? iso.slice(11, 16) : '';
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

export const UserAndRoleManagementPanel: React.FC<UserAndRoleManagementPanelProps> = ({
  snapshot,
  onSessionInvalidated,
}) => {
  const { tokens: density } = useUiDensity();
  const activeUser = irmRepository.getActiveUser(snapshot);
  const activeRole = irmRepository.getActiveRole(snapshot);
  const activeSession = irmRepository.getActiveSession();

  const canManageUsers = irmRepository.hasPermission(['USERS_MANAGE', 'MANAGE_SETTINGS'], snapshot);
  const canManageRoles = irmRepository.hasPermission(['ROLES_MANAGE', 'MANAGE_SETTINGS'], snapshot);
  const canViewUsers = irmRepository.hasPermission(['USERS_VIEW', 'USERS_MANAGE', 'MANAGE_SETTINGS'], snapshot);
  const canViewAudit = irmRepository.hasPermission(['AUDIT_LOG_VIEW', 'MANAGE_SETTINGS'], snapshot);

  const [activeTab, setActiveTab] = useState<AdminTabId>(() => {
    if (canViewUsers || canManageUsers) return 'USERS';
    if (canManageRoles) return 'ROLES';
    if (canViewAudit) return 'AUDIT_LOG';
    return 'SECURITY_SESSIONS';
  });

  const [banner, setBanner] = useState<{ type: 'SUCCESS' | 'ERROR'; text: string } | null>(null);

  // ---------------- TAB 1: USERS STATE ----------------
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'>('ALL');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('ALL');

  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    fullName: '',
    username: '',
    jobTitle: '',
    emailOrPhone: '',
    notes: '',
    roleId: snapshot.roles.find((r) => !r.isRetired)?.id || 'ROLE-BOOKING',
    initialPin: '',
    mustChangePin: true,
    reason: '',
  });

  const [pinResetTarget, setPinResetTarget] = useState<User | null>(null);
  const [pinResetValue, setPinResetValue] = useState('');
  const [pinResetRequireChange, setPinResetRequireChange] = useState(true);
  const [pinResetReason, setPinResetReason] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  // ---------------- TAB 2: ROLES STATE ----------------
  const [selectedRoleId, setSelectedRoleId] = useState<string>(snapshot.roles[0]?.id || 'ROLE-ADMIN');
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [roleModalMode, setRoleModalMode] = useState<'CREATE' | 'EDIT' | 'DUPLICATE'>('CREATE');
  const [roleForm, setRoleForm] = useState({
    roleId: '',
    nameAr: '',
    nameEn: '',
    code: '',
    descriptionAr: '',
    permissions: [] as string[],
    reason: '',
  });
  const [permSearch, setPermSearch] = useState('');
  const [retireRoleTarget, setRetireRoleTarget] = useState<Role | null>(null);
  const [reassignRoleId, setReassignRoleId] = useState<string>('');

  // ---------------- TAB 3: SECURITY & SESSIONS STATE ----------------
  const [changePinForm, setChangePinForm] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [recoveryPinPrompt, setRecoveryPinPrompt] = useState('');
  const [newlyGeneratedKey, setNewlyGeneratedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [googleBindEmail, setGoogleBindEmail] = useState('');
  const [googleBindPin, setGoogleBindPin] = useState('');

  // ---------------- TAB 4: AUDIT LOG STATE ----------------
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('ALL');
  const [auditUserFilter, setAuditUserFilter] = useState<string>('ALL');

  const securityMeta = useMemo(
    () => irmRepository.getCredentialSecurityMetadata(activeUser?.id),
    [activeUser?.id, snapshot.users]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return snapshot.users.filter((u) => {
      const status = u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED');
      if (userStatusFilter !== 'ALL' && status !== userStatusFilter) return false;
      if (userRoleFilter !== 'ALL' && u.roleId !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.jobTitle || '').toLowerCase().includes(q) ||
        (u.emailOrPhone || '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.users, userSearch, userStatusFilter, userRoleFilter]);

  const userStats = useMemo(() => {
    const now = Date.now();
    let active = 0;
    let suspended = 0;
    let archived = 0;
    let locked = 0;
    for (const u of snapshot.users) {
      const st = u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED');
      if (st === 'ACTIVE') active++;
      else if (st === 'SUSPENDED') suspended++;
      else archived++;
      if (u.lockedUntil && new Date(u.lockedUntil).getTime() > now) locked++;
    }
    return { active, suspended, archived, locked, total: snapshot.users.length };
  }, [snapshot.users]);

  const selectedRole = useMemo(
    () => snapshot.roles.find((r) => r.id === selectedRoleId) || snapshot.roles[0],
    [snapshot.roles, selectedRoleId]
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return snapshot.auditLogs
      .filter((log) => {
        if (auditActionFilter !== 'ALL' && log.actionType !== auditActionFilter) return false;
        if (auditUserFilter !== 'ALL' && log.userId !== auditUserFilter) return false;
        if (!q) return true;
        return (
          log.userName.toLowerCase().includes(q) ||
          log.entityName.toLowerCase().includes(q) ||
          log.entityId.toLowerCase().includes(q) ||
          log.reason.toLowerCase().includes(q) ||
          log.newValue.toLowerCase().includes(q)
        );
      })
      .slice(0, 120);
  }, [snapshot.auditLogs, auditSearch, auditActionFilter, auditUserFilter]);

  const activeRolesList = useMemo(
    () => snapshot.roles.filter((r) => !r.isRetired),
    [snapshot.roles]
  );

  const notify = (type: 'SUCCESS' | 'ERROR', text: string) => {
    setBanner({ type, text });
  };

  // ---------------- USER HANDLERS ----------------
  const openCreateUserModal = () => {
    setEditingUser(null);
    setUserForm({
      fullName: '',
      username: '',
      jobTitle: '',
      emailOrPhone: '',
      notes: '',
      roleId: activeRolesList.find((r) => r.id === 'ROLE-BOOKING')?.id || activeRolesList[0]?.id || '',
      initialPin: '',
      mustChangePin: true,
      reason: '',
    });
    setShowUserModal(true);
  };

  const openEditUserModal = (user: User) => {
    setEditingUser(user);
    setUserForm({
      fullName: user.fullName,
      username: user.username,
      jobTitle: user.jobTitle || '',
      emailOrPhone: user.emailOrPhone || '',
      notes: user.notes || '',
      roleId: user.roleId,
      initialPin: '',
      mustChangePin: Boolean(user.mustChangePin),
      reason: '',
    });
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingUser) {
      const res = await irmRepository.updateUser({
        targetUserId: editingUser.id,
        fullName: userForm.fullName,
        username: userForm.username,
        jobTitle: userForm.jobTitle,
        emailOrPhone: userForm.emailOrPhone,
        notes: userForm.notes,
        roleId: userForm.roleId,
        reason: userForm.reason,
      });
      notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
      if (res.success) setShowUserModal(false);
    } else {
      const res = await irmRepository.createUser({
        fullName: userForm.fullName,
        username: userForm.username,
        jobTitle: userForm.jobTitle,
        emailOrPhone: userForm.emailOrPhone,
        notes: userForm.notes,
        roleId: userForm.roleId,
        initialPin: userForm.initialPin,
        mustChangePin: userForm.mustChangePin,
        reason: userForm.reason,
      });
      notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
      if (res.success) setShowUserModal(false);
    }
  };

  const handleToggleUserStatus = async (user: User) => {
    const currentStatus = user.accountStatus ?? (user.isActive ? 'ACTIVE' : 'SUSPENDED');
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await irmRepository.setUserAccountStatus({
      targetUserId: user.id,
      status: nextStatus,
      reason: nextStatus === 'SUSPENDED' ? 'إيقاف الحساب من إدارة المستخدمين' : 'إعادة تفعيل الحساب من إدارة المستخدمين',
    });
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
  };

  const handleUnlockUser = async (user: User) => {
    const res = await irmRepository.unlockLockedUserAccount(user.id, 'فك القفل الأمني بواسطة مدير النظام');
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
  };

  const handleConfirmAdminPinReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinResetTarget) return;
    const res = await irmRepository.adminResetUserPin({
      targetUserId: pinResetTarget.id,
      temporaryPin: pinResetValue,
      requireChangeOnNextLogin: pinResetRequireChange,
      reason: pinResetReason,
    });
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success) {
      setPinResetTarget(null);
      setPinResetValue('');
      setPinResetReason('');
    }
  };

  const handleConfirmDeleteOrArchiveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    const res = await irmRepository.deleteOrArchiveUser(deleteTarget.id, deleteReason);
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success) {
      setDeleteTarget(null);
      setDeleteReason('');
    }
  };

  // ---------------- ROLE HANDLERS ----------------
  const openCreateRoleModal = () => {
    setRoleModalMode('CREATE');
    setRoleForm({
      roleId: '',
      nameAr: '',
      nameEn: '',
      code: '',
      descriptionAr: '',
      permissions: ['VIEW_DASHBOARD', 'VIEW_REPORTS'],
      reason: '',
    });
    setPermSearch('');
    setShowRoleModal(true);
  };

  const openEditRoleModal = (role: Role) => {
    setRoleModalMode('EDIT');
    setRoleForm({
      roleId: role.id,
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      code: role.code || '',
      descriptionAr: role.descriptionAr || '',
      permissions: [...role.permissions],
      reason: '',
    });
    setPermSearch('');
    setShowRoleModal(true);
  };

  const openDuplicateRoleModal = (role: Role) => {
    setRoleModalMode('DUPLICATE');
    setRoleForm({
      roleId: role.id,
      nameAr: `${role.nameAr} (نسخة)`,
      nameEn: `${role.nameEn} (Copy)`,
      code: `${role.code || role.id}_COPY`,
      descriptionAr: role.descriptionAr || '',
      permissions: [...role.permissions],
      reason: `نسخ من ${role.nameAr}`,
    });
    setPermSearch('');
    setShowRoleModal(true);
  };

  const toggleRoleFormPermission = (permCode: string) => {
    setRoleForm((prev) => {
      const exists = prev.permissions.includes(permCode);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== permCode)
          : [...prev.permissions, permCode],
      };
    });
  };

  const toggleModuleAllPermissions = (moduleKey: string, selectAll: boolean) => {
    const modulePerms = CENTRALIZED_PERMISSION_CATALOG.filter((p) => p.module === moduleKey)
      .map((p) => p.code)
      .filter((code) => !activeRole || roleHasSinglePermission(activeRole.permissions, code));
    setRoleForm((prev) => {
      if (selectAll) {
        return { ...prev, permissions: Array.from(new Set([...prev.permissions, ...modulePerms])) };
      }
      return { ...prev, permissions: prev.permissions.filter((p) => !modulePerms.includes(p)) };
    });
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roleModalMode === 'EDIT') {
      const res = await irmRepository.updateRole({
        roleId: roleForm.roleId,
        nameAr: roleForm.nameAr,
        nameEn: roleForm.nameEn,
        descriptionAr: roleForm.descriptionAr,
        permissions: roleForm.permissions,
        reason: roleForm.reason,
      });
      notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
      if (res.success) setShowRoleModal(false);
    } else {
      const res = await irmRepository.createRole({
        nameAr: roleForm.nameAr,
        nameEn: roleForm.nameEn,
        code: roleForm.code,
        descriptionAr: roleForm.descriptionAr,
        permissions: roleForm.permissions,
        reason: roleForm.reason,
      });
      notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
      if (res.success) {
        if (res.role) setSelectedRoleId(res.role.id);
        setShowRoleModal(false);
      }
    }
  };

  const handleConfirmRetireRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retireRoleTarget) return;
    const res = await irmRepository.retireOrDeleteRole({
      roleId: retireRoleTarget.id,
      reassignUsersToRoleId: reassignRoleId || undefined,
      reason: 'تقاعد أو حذف مجموعة الصلاحيات من لوحة إدارة الأدوار',
    });
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success) {
      setRetireRoleTarget(null);
      setReassignRoleId('');
    }
  };

  // ---------------- SECURITY & SESSIONS HANDLERS ----------------
  const handleChangeOwnPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await irmRepository.updatePinFromSettings(
      changePinForm.currentPin,
      changePinForm.newPin,
      changePinForm.confirmPin
    );
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success) {
      setChangePinForm({ currentPin: '', newPin: '', confirmPin: '' });
    }
  };

  const handleGenerateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const needsPin = Boolean(securityMeta?.hasRecoveryKey);
    const res = await irmRepository.generateOneTimeRecoveryKey(
      needsPin || recoveryPinPrompt ? recoveryPinPrompt : undefined
    );
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success && res.recoveryKey) {
      setNewlyGeneratedKey(res.recoveryKey);
      setRecoveryPinPrompt('');
      setCopiedKey(false);
    }
  };

  const handleBindGoogleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await irmRepository.bindGoogleRecoveryEmail(googleBindEmail, googleBindPin);
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success) {
      setGoogleBindEmail('');
      setGoogleBindPin('');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const isSelf = activeSession?.id === sessionId;
    const res = await irmRepository.revokeSessionById(sessionId, 'إنهاء الجلسة من لوحة أمان الحساب');
    notify(res.success ? 'SUCCESS' : 'ERROR', res.messageAr);
    if (res.success && isSelf && onSessionInvalidated) {
      onSessionInvalidated();
    }
  };

  return (
    <div className={density.sectionGap} data-testid="user-role-management-panel">
      {/* Header & 4 Required Enterprise Tabs */}
      <div className={`bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A] flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#C6A45B]" />
              <span>إدارة المستخدمين ومجموعات الصلاحيات والأمان والتدقيق</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              التحكم الكامل في الحسابات الوظيفية، مصفوفة الصلاحيات المخصصة، أمان الجلسات، وسجل التدقيق المحلي.
            </p>
          </div>
          {activeUser && (
            <div className="flex items-center gap-2 text-xs bg-[#F8F7F4] px-3 py-1.5 rounded-lg border border-[#E2E0D8]">
              <UserCheck className="w-4 h-4 text-[#C6A45B]" />
              <span className="font-semibold text-[#0F1D3A]">{activeUser.fullName}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">{activeRole?.nameAr}</span>
            </div>
          )}
        </div>

        {/* Compact Enterprise Security KPI Strip */}
        <div
          data-testid="audit-users-kpi-strip"
          className="grid grid-cols-2 md:grid-cols-4 gap-2.5 py-3 border-b border-[#E2E0D8]"
        >
          <div className="bg-[#FAF9F6] border border-[#E2E0D8] rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500 font-medium">الحسابات النشطة</div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-base font-extrabold text-[#0F1D3A] tabular-nums">
                {userStats.active}
                <span className="text-xs font-normal text-slate-400 mr-1">/ {snapshot.users.length}</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">
                موقوف: {userStats.suspended} · مؤرشف: {userStats.archived}
              </span>
            </div>
          </div>
          <div className="bg-[#FAF9F6] border border-[#E2E0D8] rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500 font-medium">مجموعات الصلاحيات</div>
            <div className="text-base font-extrabold text-[#0F1D3A] tabular-nums">
              {snapshot.roles.filter((r) => !r.isRetired).length}
            </div>
          </div>
          <div className="bg-[#FAF9F6] border border-[#E2E0D8] rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500 font-medium">الجلسات النشطة / المقفلة</div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-base font-extrabold text-[#0F1D3A] tabular-nums">
                {(snapshot.sessions ?? []).filter((s) => s.isActive).length}
              </div>
              <span className={`text-[10px] font-mono font-semibold ${userStats.locked > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
                مقفل أمنياً: {userStats.locked}
              </span>
            </div>
          </div>
          <div className="bg-[#FAF9F6] border border-[#E2E0D8] rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500 font-medium">سجل التدقيق الموثق</div>
            <div className="text-base font-extrabold text-[#0F1D3A] tabular-nums">
              {snapshot.auditLogs.length}
            </div>
          </div>
        </div>

        {/* 4 Clean Tabs per COMMAND 42 Section 8 */}
        <div className="flex flex-wrap gap-2 pt-3" role="tablist">
          {(canViewUsers || canManageUsers) && (
            <button
              type="button"
              role="tab"
              data-testid="tab-users"
              aria-selected={activeTab === 'USERS'}
              onClick={() => setActiveTab('USERS')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'USERS'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-4 h-4 text-[#C6A45B]" />
              <span>1. المستخدمون ({snapshot.users.length})</span>
            </button>
          )}
          {(canViewUsers || canManageRoles) && (
            <button
              type="button"
              role="tab"
              data-testid="tab-roles"
              aria-selected={activeTab === 'ROLES'}
              onClick={() => setActiveTab('ROLES')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'ROLES'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#C6A45B]" />
              <span>2. مجموعات الصلاحيات ({snapshot.roles.length})</span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            data-testid="tab-security-sessions"
            aria-selected={activeTab === 'SECURITY_SESSIONS'}
            onClick={() => setActiveTab('SECURITY_SESSIONS')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
              activeTab === 'SECURITY_SESSIONS'
                ? 'bg-[#0F1D3A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <KeyRound className="w-4 h-4 text-[#C6A45B]" />
            <span>3. أمان الحساب والجلسات</span>
          </button>
          {canViewAudit && (
            <button
              type="button"
              role="tab"
              data-testid="tab-audit-log"
              aria-selected={activeTab === 'AUDIT_LOG'}
              onClick={() => setActiveTab('AUDIT_LOG')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                activeTab === 'AUDIT_LOG'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-[#C6A45B]" />
              <span>4. سجل التدقيق ({snapshot.auditLogs.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          data-testid="admin-action-banner"
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'SUCCESS'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'SUCCESS' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded hover:bg-black/5"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 1: USERS MANAGEMENT                                            */}
      {/* ================================================================== */}
      {activeTab === 'USERS' && (canViewUsers || canManageUsers) && (
        <div className="space-y-4">
          {/* Search, Filter & Add User Toolbar */}
          <div className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="بحث بالاسم، اسم المستخدم، المسمى الوظيفي..."
                    className="w-full pr-9 pl-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
                <select
                  value={userStatusFilter}
                  onChange={(e) => setUserStatusFilter(e.target.value as any)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="ALL">كل الحالات</option>
                  <option value="ACTIVE">نشط</option>
                  <option value="SUSPENDED">موقوف</option>
                  <option value="ARCHIVED">مؤرشف</option>
                </select>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="ALL">كل مجموعات الصلاحيات</option>
                  {snapshot.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              {canManageUsers && (
                <button
                  type="button"
                  data-testid="create-user-button"
                  onClick={openCreateUserModal}
                  className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#192D56] text-white text-xs font-bold flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[#C6A45B]" />
                  <span>إضافة مستخدم جديد</span>
                </button>
              )}
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8F7F4] text-slate-600 border-y border-[#E2E0D8]">
                    <th className="py-2.5 px-3 font-bold">المستخدم</th>
                    <th className="py-2.5 px-3 font-bold">اسم المستخدم</th>
                    <th className="py-2.5 px-3 font-bold">مجموعة الصلاحيات</th>
                    <th className="py-2.5 px-3 font-bold">الحالة والأمان</th>
                    <th className="py-2.5 px-3 font-bold">آخر دخول</th>
                    {canManageUsers && <th className="py-2.5 px-3 font-bold">الإجراءات</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const role = snapshot.roles.find((r) => r.id === u.roleId);
                    const status = u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED');
                    const isLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now());
                    const isSelf = activeUser?.id === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                            <span>{u.fullName}</span>
                            {isSelf && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0F1D3A] text-[#C6A45B]">
                                أنت
                              </span>
                            )}
                          </div>
                          {u.jobTitle && <div className="text-[11px] text-slate-500">{u.jobTitle}</div>}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700" dir="ltr">
                          {u.username}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-[#0F1D3A]">{role?.nameAr || u.roleId}</span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                status === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : status === 'SUSPENDED'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {status === 'ACTIVE' ? 'نشط' : status === 'SUSPENDED' ? 'موقوف' : 'مؤرشف'}
                            </span>
                            {isLocked && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                مقفل ({u.failedAttempts} محاولات)
                              </span>
                            )}
                            {u.mustChangePin && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                يتطلب تغيير PIN
                              </span>
                            )}
                            {u.isDefaultCredential && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                                رمز افتراضي
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">
                          {formatTimestampDdMmYyyy(u.lastLoginAt)}
                        </td>
                        {canManageUsers && (
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {status !== 'ARCHIVED' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditUserModal(u)}
                                    title="تعديل بيانات ودور المستخدم"
                                    className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>تعديل</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPinResetTarget(u);
                                      setPinResetValue('');
                                      setPinResetRequireChange(true);
                                      setPinResetReason('');
                                    }}
                                    title="إعادة ضبط رمز PIN"
                                    className="px-2 py-1 rounded border border-slate-200 hover:bg-amber-50 text-amber-900 flex items-center gap-1"
                                  >
                                    <KeyRound className="w-3.5 h-3.5" />
                                    <span>ضبط PIN</span>
                                  </button>
                                  {(isLocked || (u.failedAttempts ?? 0) > 0) && (
                                    <button
                                      type="button"
                                      onClick={() => handleUnlockUser(u)}
                                      title="فك القفل الأمني"
                                      className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 flex items-center gap-1"
                                    >
                                      <Unlock className="w-3.5 h-3.5" />
                                      <span>فك القفل</span>
                                    </button>
                                  )}
                                  {!isSelf && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleUserStatus(u)}
                                        className={`px-2 py-1 rounded border flex items-center gap-1 ${
                                          status === 'ACTIVE'
                                            ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                                            : 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                                        }`}
                                      >
                                        {status === 'ACTIVE' ? (
                                          <>
                                            <UserX className="w-3.5 h-3.5" />
                                            <span>إيقاف</span>
                                          </>
                                        ) : (
                                          <>
                                            <UserCheck className="w-3.5 h-3.5" />
                                            <span>تفعيل</span>
                                          </>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setDeleteTarget(u);
                                          setDeleteReason('');
                                        }}
                                        className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 flex items-center gap-1"
                                      >
                                        <Archive className="w-3.5 h-3.5" />
                                        <span>حذف/أرشفة</span>
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        لا توجد حسابات مطابقة لمعايير البحث الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: PERMISSION GROUPS (ROLES)                                   */}
      {/* ================================================================== */}
      {activeTab === 'ROLES' && (canViewUsers || canManageRoles) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Roles List */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F1D3A]">مجموعات الصلاحيات</h3>
              {canManageRoles && (
                <button
                  type="button"
                  data-testid="create-role-button"
                  onClick={openCreateRoleModal}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#192D56] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C6A45B]" />
                  <span>مجموعة جديدة</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {snapshot.roles.map((r) => {
                const assignedCount = snapshot.users.filter((u) => u.roleId === r.id && u.isActive).length;
                const isSelected = selectedRole?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoleId(r.id)}
                    className={`w-full text-right p-3 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                        : 'bg-[#F8F7F4] text-[#0F1D3A] border-[#E2E0D8] hover:border-[#C6A45B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs">{r.nameAr}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                          r.isRetired
                            ? 'bg-slate-200 text-slate-600'
                            : r.isBuiltIn
                            ? isSelected
                              ? 'bg-[#C6A45B]/20 text-[#E8D5A3]'
                              : 'bg-amber-100 text-amber-900'
                            : isSelected
                            ? 'bg-white/15 text-white'
                            : 'bg-indigo-50 text-indigo-800'
                        }`}
                      >
                        {r.isRetired ? 'متقاعد' : r.isBuiltIn ? 'أساسي' : 'مخصص'}
                      </span>
                    </div>
                    <div className={`text-[11px] mt-1 flex items-center justify-between ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                      <span>{r.permissions.length} صلاحية مفعّلة</span>
                      <span>{assignedCount} مستخدم نشط</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Role Permission Matrix Preview & Actions */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-4">
            {selectedRole && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-base font-bold text-[#0F1D3A]">{selectedRole.nameAr}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {selectedRole.descriptionAr || selectedRole.nameEn}
                    </p>
                  </div>
                  {canManageRoles && !selectedRole.isRetired && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditRoleModal(selectedRole)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#C6A45B]" />
                        <span>تعديل الصلاحيات</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDuplicateRoleModal(selectedRole)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ المجموعة</span>
                      </button>
                      {!selectedRole.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => {
                            setRetireRoleTarget(selectedRole);
                            setReassignRoleId(activeRolesList.find((r) => r.id !== selectedRole.id)?.id || '');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف / تقاعد</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Permission Matrix Readout Grouped by Module */}
                <div className="space-y-3 max-h-[540px] overflow-y-auto pl-1">
                  {PERMISSION_CATALOG_MODULES.map((mod) => {
                    const modPerms = CENTRALIZED_PERMISSION_CATALOG.filter((p) => p.module === mod.key);
                    const grantedCount = modPerms.filter((p) =>
                      roleHasSinglePermission(selectedRole.permissions, p.code)
                    ).length;
                    return (
                      <div key={mod.key} className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="bg-[#F8F7F4] px-3.5 py-2 flex items-center justify-between border-b border-slate-200">
                          <span className="font-bold text-xs text-[#0F1D3A]">{mod.labelAr}</span>
                          <span className="text-[11px] font-mono text-slate-600">
                            {grantedCount} / {modPerms.length}
                          </span>
                        </div>
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {modPerms.map((perm) => {
                            const hasIt = roleHasSinglePermission(selectedRole.permissions, perm.code);
                            return (
                              <div
                                key={perm.code}
                                className={`p-2 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                                  hasIt
                                    ? 'bg-emerald-50/60 border-emerald-200 text-[#0F1D3A]'
                                    : 'bg-slate-50/60 border-slate-100 text-slate-400'
                                }`}
                              >
                                <div>
                                  <div className="font-semibold">{perm.nameAr}</div>
                                  <div className="text-[10px] font-mono opacity-75">{perm.code}</div>
                                </div>
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                      hasIt ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                                    }`}
                                  >
                                    {hasIt ? 'ممنوحة' : 'غير ممنوحة'}
                                  </span>
                                  {perm.isExplicitApprovalOnly && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                      اعتماد صريح
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: ACCOUNT SECURITY & SESSIONS                                 */}
      {/* ================================================================== */}
      {activeTab === 'SECURITY_SESSIONS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Cryptographic Posture + Change PIN */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#C6A45B]" />
                <span>الحالة الأمنية والتشفير لحسابك</span>
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E2E0D8]">
                  <div className="text-[11px] text-slate-500">خوارزمية التشفير</div>
                  <div className="font-mono font-bold text-[#0F1D3A] mt-0.5">
                    {securityMeta?.algorithm || 'PBKDF2-HMAC-SHA256'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E2E0D8]">
                  <div className="text-[11px] text-slate-500">معامل التكرار (Work Factor)</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">
                    {(securityMeta?.iterations || 0).toLocaleString('en-US')} دورة
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E2E0D8]">
                  <div className="text-[11px] text-slate-500">مفتاح الاسترداد لمرة واحدة</div>
                  <div className="font-bold text-[#0F1D3A] mt-0.5">
                    {securityMeta?.hasRecoveryKey ? 'مُصدَر ومشفّر' : 'غير مُصدَر بعد'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E2E0D8]">
                  <div className="text-[11px] text-slate-500">بريد Google المرتبط للاسترداد</div>
                  <div className="font-mono text-[11px] font-bold text-[#0F1D3A] mt-0.5 truncate" dir="ltr">
                    {securityMeta?.boundGoogleEmail || 'غير مرتبط'}
                  </div>
                </div>
              </div>
              {securityMeta?.isDefaultCredential && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    حسابك لا يزال يستخدم رمز PIN الافتراضي. يرجى تغييره أدناه فوراً لرفع مستوى الحماية في الإنتاج.
                  </span>
                </div>
              )}
            </div>

            {/* Change Own PIN */}
            <form onSubmit={handleChangeOwnPin} className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#C6A45B]" />
                <span>تغيير الرقم السري (PIN) الشخصي</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">الرقم الحالي *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={changePinForm.currentPin}
                    onChange={(e) => setChangePinForm((p) => ({ ...p, currentPin: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">الرقم الجديد (4-8) *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    minLength={4}
                    maxLength={8}
                    value={changePinForm.newPin}
                    onChange={(e) => setChangePinForm((p) => ({ ...p, newPin: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">تأكيد الجديد *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    minLength={4}
                    maxLength={8}
                    value={changePinForm.confirmPin}
                    onChange={(e) => setChangePinForm((p) => ({ ...p, confirmPin: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#192D56] text-white text-xs font-bold"
              >
                حفظ الرقم السري الجديد (PBKDF2-600K)
              </button>
            </form>
          </div>

          {/* Right Column: One-Time Recovery Key + Bound Google Email */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleGenerateRecoveryKey}
              className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-[#C6A45B]" />
                <span>مفتاح الاسترداد الطارئ لمرة واحدة</span>
              </h3>
              <p className="text-xs text-slate-600">
                يُستخدم مفتاح الاسترداد لمرة واحدة فقط لإعادة تعيين الرقم السري عند نسيانه، ويُبطل تلقائياً فور استخدامه.
              </p>
              {securityMeta?.hasRecoveryKey && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    الرقم السري الحالي (مطلوب لاستبدال المفتاح القائم) *
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={recoveryPinPrompt}
                    onChange={(e) => setRecoveryPinPrompt(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#192D56] text-white text-xs font-bold"
              >
                {securityMeta?.hasRecoveryKey ? 'إصدار مفتاح استرداد جديد وإلغاء السابق' : 'توليد مفتاح استرداد فريد'}
              </button>

              {newlyGeneratedKey && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="text-xs font-bold text-amber-900">
                    احتفظ بهذا المفتاح في مكان آمن الآن — لن يُعرض مرة أخرى:
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-amber-200">
                    <code className="font-mono text-sm font-bold text-[#0F1D3A]" dir="ltr">
                      {newlyGeneratedKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(newlyGeneratedKey);
                        setCopiedKey(true);
                      }}
                      className="px-2.5 py-1 rounded bg-[#0F1D3A] text-white text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedKey ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Bound Google Recovery Email */}
            <form
              onSubmit={handleBindGoogleEmail}
              className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#C6A45B]" />
                <span>ربط بريد Google الموثّق للاسترداد الأمني</span>
              </h3>
              <p className="text-xs text-slate-600">
                لا يسمح النظام باسترداد PIN عبر Google إلا باستخدام البريد الإلكتروني المرتبط صراحةً بحسابك بعد إعادة التحقق بالرقم السري.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">بريد Google الموثّق *</label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={googleBindEmail}
                    onChange={(e) => setGoogleBindEmail(e.target.value)}
                    placeholder="user@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">الرقم السري الحالي للتأكيد *</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={googleBindPin}
                    onChange={(e) => setGoogleBindPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg border border-[#0F1D3A] text-[#0F1D3A] hover:bg-[#0F1D3A] hover:text-white text-xs font-bold transition-colors"
              >
                حفظ وربط بريد الاسترداد
              </button>
            </form>
          </div>

          {/* Active & Recent Sessions Table */}
          <div className="lg:col-span-12 bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#0F1D3A]">الجلسات النشطة والحديثة</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8F7F4] text-slate-600 border-y border-[#E2E0D8]">
                    <th className="py-2 px-3">معرّف الجلسة</th>
                    <th className="py-2 px-3">المستخدم</th>
                    <th className="py-2 px-3">الجهاز</th>
                    <th className="py-2 px-3">بداية الجلسة</th>
                    <th className="py-2 px-3">تنتهي في</th>
                    <th className="py-2 px-3">الحالة</th>
                    <th className="py-2 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(snapshot.sessions ?? [])
                    .filter((s) => canManageUsers || s.userId === activeUser?.id)
                    .slice(0, 20)
                    .map((s) => {
                      const sessionUser = snapshot.users.find((u) => u.id === s.userId);
                      const isCurrent = activeSession?.id === s.id;
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{s.id}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#0F1D3A]">
                            {sessionUser?.fullName || s.userId}
                            {isCurrent && (
                              <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                الجلسة الحالية
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{s.deviceInfo}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{formatTimestampDdMmYyyy(s.startedAt)}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{formatTimestampDdMmYyyy(s.expiresAt)}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                s.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {s.isActive ? 'نشطة' : `منتهية (${s.invalidatedReason || 'خروج'})`}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            {s.isActive && (
                              <button
                                type="button"
                                onClick={() => handleRevokeSession(s.id)}
                                className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold flex items-center gap-1"
                              >
                                <LogOut className="w-3 h-3" />
                                <span>إنهاء الجلسة</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 4: AUDIT LOG                                                   */}
      {/* ================================================================== */}
      {activeTab === 'AUDIT_LOG' && canViewAudit && (
        <div className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="بحث في سجل التدقيق (الكيان، المستخدم، السبب، القيمة)..."
                className="w-full pr-9 pl-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">كل أنواع الأحداث</option>
              <option value="AUTH">المصادقة والأمان (AUTH)</option>
              <option value="CREATE">إنشاء (CREATE)</option>
              <option value="UPDATE">تحديث (UPDATE)</option>
              <option value="STATUS_CHANGE">تغيير حالة (STATUS_CHANGE)</option>
              <option value="PAYMENT">مدفوعات (PAYMENT)</option>
              <option value="APPROVE">اعتمادات (APPROVE)</option>
              <option value="ARCHIVE">أرشفة (ARCHIVE)</option>
              <option value="BACKUP">نسخ احتياطي (BACKUP)</option>
            </select>
            <select
              value={auditUserFilter}
              onChange={(e) => setAuditUserFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">كل المستخدمين</option>
              {snapshot.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8F7F4] text-slate-600 border-y border-[#E2E0D8]">
                  <th className="py-2 px-3">التاريخ والوقت</th>
                  <th className="py-2 px-3">المستخدم</th>
                  <th className="py-2 px-3">النوع</th>
                  <th className="py-2 px-3">الكيان</th>
                  <th className="py-2 px-3">التغيير</th>
                  <th className="py-2 px-3">السبب / التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                      {formatTimestampDdMmYyyy(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#0F1D3A]">{log.userName}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          log.actionType === 'AUTH'
                            ? 'bg-indigo-50 text-indigo-800'
                            : log.actionType === 'PAYMENT' || log.actionType === 'APPROVE'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.actionType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                      {log.entityName} ({log.entityId})
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-[220px] truncate" title={`${log.previousValue} → ${log.newValue}`}>
                      {log.newValue}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* IN-APP MODAL: CREATE / EDIT USER                                   */}
      {/* ================================================================== */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            data-testid="user-form-modal"
            className="bg-white rounded-2xl border border-[#E2E0D8] w-full max-w-lg p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0F1D3A]">
                {editingUser ? `تعديل حساب المستخدم: ${editingUser.fullName}` : 'إضافة حساب مستخدم جديد'}
              </h3>
              <button type="button" onClick={() => setShowUserModal(false)} className="p-1 text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  required
                  value={userForm.fullName}
                  onChange={(e) => setUserForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم المستخدم (Username) *</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={userForm.username}
                  onChange={(e) => setUserForm((p) => ({ ...p, username: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المسمى الوظيفي</label>
                <input
                  type="text"
                  value={userForm.jobTitle}
                  onChange={(e) => setUserForm((p) => ({ ...p, jobTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">البريد أو الهاتف</label>
                <input
                  type="text"
                  value={userForm.emailOrPhone}
                  onChange={(e) => setUserForm((p) => ({ ...p, emailOrPhone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">مجموعة الصلاحيات (الدور) *</label>
                <select
                  required
                  value={userForm.roleId}
                  onChange={(e) => setUserForm((p) => ({ ...p, roleId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {activeRolesList.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameAr} ({r.permissions.length} صلاحية)
                    </option>
                  ))}
                </select>
              </div>
              {!editingUser && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">رمز PIN المبدئي (4–8 أرقام) *</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={8}
                      value={userForm.initialPin}
                      onChange={(e) => setUserForm((p) => ({ ...p, initialPin: e.target.value.replace(/\D/g, '') }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-5">
                    <input
                      id="mustChangePinCheckbox"
                      type="checkbox"
                      checked={userForm.mustChangePin}
                      onChange={(e) => setUserForm((p) => ({ ...p, mustChangePin: e.target.checked }))}
                    />
                    <label htmlFor="mustChangePinCheckbox" className="text-xs text-slate-700 font-medium">
                      فرض تغيير PIN عند أول دخول
                    </label>
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات / سبب التعديل</label>
                <input
                  type="text"
                  value={userForm.reason}
                  onChange={(e) => setUserForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="توثيق إداري يظهر في سجل التدقيق"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold"
              >
                {editingUser ? 'حفظ التعديلات' : 'إنشاء الحساب'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* IN-APP MODAL: ADMIN RESET USER PIN                                 */}
      {/* ================================================================== */}
      {pinResetTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAdminPinReset}
            className="bg-white rounded-2xl border border-[#E2E0D8] w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0F1D3A]">إعادة ضبط رمز PIN: {pinResetTarget.fullName}</h3>
              <button type="button" onClick={() => setPinResetTarget(null)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">رمز PIN المؤقت الجديد (4–8 أرقام) *</label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={8}
                  value={pinResetValue}
                  onChange={(e) => setPinResetValue(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={pinResetRequireChange}
                  onChange={(e) => setPinResetRequireChange(e.target.checked)}
                />
                <span>فرض تعيين رقم سري شخصي جديد فور تسجيل الدخول القادم (موصى به)</span>
              </label>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">السبب (لسجل التدقيق)</label>
                <input
                  type="text"
                  value={pinResetReason}
                  onChange={(e) => setPinResetReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPinResetTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold">
                اعتماد إعادة الضبط
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* IN-APP MODAL: ARCHIVE OR DELETE USER                               */}
      {/* ================================================================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDeleteOrArchiveUser}
            className="bg-white rounded-2xl border border-[#E2E0D8] w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-rose-800">حذف أو أرشفة المستخدم: {deleteTarget.fullName}</h3>
              <button type="button" onClick={() => setDeleteTarget(null)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              إذا كان المستخدم مرتبطاً بأي سجلات تدقيق أو عمليات مالية أو حجوزات تاريخية، سيقوم النظام بأرشفته وتعطيل دخوله للحفاظ على سلامة السجل التاريخي؛ وإذا كان غير مرتبط بأي سجل، سيتم حذفه نهائياً.
            </p>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">سبب الإجراء *</label>
              <input
                type="text"
                required
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="مثال: انتهاء مهام الموظف"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold">
                تنفيذ الأرشفة / الحذف
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* IN-APP MODAL: CREATE / EDIT / DUPLICATE ROLE & PERMISSION MATRIX   */}
      {/* ================================================================== */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRole}
            data-testid="role-form-modal"
            className="bg-white rounded-2xl border border-[#E2E0D8] w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="text-base font-bold text-[#0F1D3A]">
                {roleModalMode === 'EDIT'
                  ? 'تعديل مجموعة الصلاحيات ومصفوفة الأذونات'
                  : roleModalMode === 'DUPLICATE'
                  ? 'نسخ مجموعة الصلاحيات'
                  : 'إنشاء مجموعة صلاحيات جديدة'}
              </h3>
              <button type="button" onClick={() => setShowRoleModal(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">اسم المجموعة (عربي) *</label>
                  <input
                    type="text"
                    required
                    value={roleForm.nameAr}
                    onChange={(e) => setRoleForm((p) => ({ ...p, nameAr: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الاسم (إنجليزي)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={roleForm.nameEn}
                    onChange={(e) => setRoleForm((p) => ({ ...p, nameEn: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">الوصف الوظيفي</label>
                  <input
                    type="text"
                    value={roleForm.descriptionAr}
                    onChange={(e) => setRoleForm((p) => ({ ...p, descriptionAr: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="font-bold text-[#0F1D3A]">
                  مصفوفة الصلاحيات ({roleForm.permissions.length} محددة)
                </div>
                <input
                  type="text"
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="تصفية الصلاحيات..."
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs w-56"
                />
              </div>

              <div className="space-y-3">
                {PERMISSION_CATALOG_MODULES.map((mod) => {
                  const q = permSearch.trim().toLowerCase();
                  const modPerms = CENTRALIZED_PERMISSION_CATALOG.filter(
                    (p) =>
                      p.module === mod.key &&
                      (!q || p.nameAr.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
                  );
                  if (modPerms.length === 0) return null;
                  return (
                    <div key={mod.key} className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-[#F8F7F4] px-3 py-2 flex items-center justify-between border-b border-slate-200">
                        <span className="font-bold text-[#0F1D3A]">{mod.labelAr}</span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => toggleModuleAllPermissions(mod.key, true)}
                            className="text-emerald-700 font-semibold hover:underline"
                          >
                            تحديد الكل
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => toggleModuleAllPermissions(mod.key, false)}
                            className="text-rose-700 font-semibold hover:underline"
                          >
                            إلغاء الكل
                          </button>
                        </div>
                      </div>
                      <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {modPerms.map((perm) => {
                          const checked = roleForm.permissions.includes(perm.code);
                          const actorCanGrant = !activeRole || roleHasSinglePermission(activeRole.permissions, perm.code);
                          return (
                            <label
                              key={perm.code}
                              className={`p-2 rounded-lg border flex items-start gap-2 cursor-pointer ${
                                checked ? 'bg-amber-50/50 border-[#C6A45B]' : 'bg-white border-slate-200'
                              } ${!actorCanGrant ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!actorCanGrant}
                                onChange={() => toggleRoleFormPermission(perm.code)}
                                className="mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-[#0F1D3A] leading-snug">{perm.nameAr}</div>
                                <div className="flex flex-wrap items-center gap-1 mt-1">
                                  <span className="font-mono text-[10px] text-slate-500">{perm.code}</span>
                                  {perm.actionCategory && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                      {PERMISSION_ACTION_CATEGORY_LABELS_AR[perm.actionCategory]}
                                    </span>
                                  )}
                                  {perm.isExplicitApprovalOnly && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                      اعتماد مالي صريح
                                    </span>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 p-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold">
                حفظ مجموعة الصلاحيات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* IN-APP MODAL: RETIRE OR DELETE CUSTOM ROLE                         */}
      {/* ================================================================== */}
      {retireRoleTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRetireRole}
            className="bg-white rounded-2xl border border-[#E2E0D8] w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-rose-800">حذف / تقاعد مجموعة: {retireRoleTarget.nameAr}</h3>
              <button type="button" onClick={() => setRetireRoleTarget(null)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                في حال وجود مستخدمين نشطين مرتبطين بهذه المجموعة، يجب اختيار دور بديل لإعادة تعيينهم تلقائياً قبل تقاعد المجموعة.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الدور البديل (عند وجود مستخدمين مرتبطين)</label>
                <select
                  value={reassignRoleId}
                  onChange={(e) => setReassignRoleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">— بدون إعادة تعيين (إذا كان الدور فارغاً) —</option>
                  {activeRolesList
                    .filter((r) => r.id !== retireRoleTarget.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nameAr}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRetireRoleTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold">
                تأكيد الحذف / التقاعد
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
