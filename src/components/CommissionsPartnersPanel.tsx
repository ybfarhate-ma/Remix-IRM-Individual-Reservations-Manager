import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Edit3,
  Eye,
  History,
  Plus,
  Power,
  Search,
  UserCheck,
  Users,
  AlertTriangle,
} from 'lucide-react';
import type {
  CommissionBeneficiaryType,
  CommissionPartner,
  CommissionRecord,
  CurrencyCode,
  NavigationModuleId,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  COMMISSION_PARTNER_KIND_LABELS_AR,
  computePartnerSummaryRowsPure,
  getCommissionRecordStatusDisplayPure,
  getCommissionUserCapabilitiesPure,
} from '../services/commissionReportingEngine';
import { formatDate, formatMoney } from '../utils/formatDate';
import {
  EmptyState,
  FeedbackBanner,
  UnifiedModal,
  toastBus,
} from '../utils/irmUiHelpers';

interface CommissionsPartnersPanelProps {
  snapshot: IrmDatabaseSnapshot;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onOpenRecordDetail: (recordId: string) => void;
}

export const CommissionsPartnersPanel: React.FC<CommissionsPartnersPanelProps> = ({
  snapshot,
  onNavigate,
  onOpenRecordDetail,
}) => {
  const caps = useMemo(() => getCommissionUserCapabilitiesPure(snapshot), [snapshot]);
  const partners = snapshot.commissionPartners ?? [];
  const records = snapshot.commissionRecords ?? [];

  const [beneficiaryViewType, setBeneficiaryViewType] = useState<'PARTNERS' | CommissionBeneficiaryType>('PARTNERS');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'ALL'>('ALL');

  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(partners[0]?.id ?? null);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<CommissionPartner | null>(null);

  // Form State
  const [formCode, setFormCode] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formTradeName, setFormTradeName] = useState('');
  const [formKind, setFormKind] = useState<CommissionPartner['partnerKind']>('EXTERNAL_BROKER');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formCountry, setFormCountry] = useState('');
  const [formCurrency, setFormCurrency] = useState<CurrencyCode>('SAR');
  const [formBankDetails, setFormBankDetails] = useState('');
  const [formLinkedUserId, setFormLinkedUserId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);

  const [archiveTargetPartner, setArchiveTargetPartner] = useState<CommissionPartner | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const partnerSummaries = useMemo(
    () => computePartnerSummaryRowsPure({ partners, records }),
    [partners, records]
  );

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partnerSummaries.filter((row) => {
      const p = row.partner;
      if (statusFilter === 'ACTIVE' && (!p.isActive || Boolean(p.archivedAt))) return false;
      if (statusFilter === 'INACTIVE' && (p.isActive || Boolean(p.archivedAt))) return false;
      if (statusFilter === 'ARCHIVED' && !p.archivedAt) return false;
      if (currencyFilter !== 'ALL' && p.preferredCurrency !== currencyFilter) return false;
      if (q) {
        const hay = `${p.code} ${p.fullName} ${p.tradeName ?? ''} ${p.phone} ${p.city ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [partnerSummaries, searchQuery, statusFilter, currencyFilter]);

  const selectedSummary = useMemo(
    () => partnerSummaries.find((s) => s.partner.id === selectedPartnerId) ?? filteredSummaries[0] ?? null,
    [partnerSummaries, selectedPartnerId, filteredSummaries]
  );

  const selectedPartnerRecords = useMemo(() => {
    if (!selectedSummary) return [];
    return records
      .filter(
        (r) =>
          (r.beneficiaryType === 'EXTERNAL_PARTNER' || r.beneficiaryType === 'SUPPLIER_PARTY') &&
          r.beneficiaryId === selectedSummary.partner.id
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [records, selectedSummary]);

  const selectedPartnerAuditLogs = useMemo(() => {
    if (!selectedSummary) return [];
    return snapshot.auditLogs
      .filter(
        (log) =>
          log.actionType === 'COMMISSION' &&
          (log.entityId === selectedSummary.partner.id ||
            selectedPartnerRecords.some((r) => r.id === log.entityId))
      )
      .slice(0, 20);
  }, [snapshot.auditLogs, selectedSummary, selectedPartnerRecords]);

  // Unified Beneficiary Directory for non-partner types supported by the engine (EMPLOYEE / TRAVEL_AGENCY / SUPPLIER_PARTY)
  const directoryRowsByType = useMemo(() => {
    if (beneficiaryViewType === 'PARTNERS') return [];
    const benType = beneficiaryViewType;
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        subtitle: string;
        records: CommissionRecord[];
        sar: { entitled: number; paid: number; remaining: number; clawback: number };
        mad: { entitled: number; paid: number; remaining: number; clawback: number };
      }
    >();

    if (benType === 'EMPLOYEE') {
      for (const u of snapshot.users) {
        map.set(u.id, {
          id: u.id,
          name: u.fullName,
          subtitle: `${u.username} · ${u.isActive ? 'نشط' : 'معطّل'}`,
          records: [],
          sar: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
          mad: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
        });
      }
    } else if (benType === 'TRAVEL_AGENCY') {
      for (const c of snapshot.customers.filter((cu) => cu.type === 'TRAVEL_AGENCY')) {
        map.set(c.id, {
          id: c.id,
          name: c.tradeName || c.fullName,
          subtitle: `${c.code} · ${c.phone} · تسوية مستقلة`,
          records: [],
          sar: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
          mad: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
        });
      }
    }

    for (const rec of records.filter((r) => r.beneficiaryType === benType)) {
      const existing = map.get(rec.beneficiaryId) ?? {
        id: rec.beneficiaryId,
        name: rec.beneficiaryName,
        subtitle: COMMISSION_BENEFICIARY_TYPE_LABELS_AR[benType],
        records: [],
        sar: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
        mad: { entitled: 0, paid: 0, remaining: 0, clawback: 0 },
      };
      existing.records.push(rec);
      const bucket = rec.currency === 'SAR' ? existing.sar : existing.mad;
      if (['APPROVED', 'PARTIALLY_PAID', 'PAID', 'CLAWBACK_DUE'].includes(rec.status)) {
        bucket.entitled += rec.currentApprovedAmount;
      }
      bucket.paid += rec.paidAmount;
      bucket.remaining += rec.remainingPayableAmount;
      bucket.clawback += rec.clawbackDueAmount;
      map.set(rec.beneficiaryId, existing);
    }

    const q = searchQuery.trim().toLowerCase();
    return [...map.values()].filter(
      (item) => !q || item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    );
  }, [beneficiaryViewType, snapshot.users, snapshot.customers, records, searchQuery]);

  const openCreatePartnerModal = () => {
    setEditingPartner(null);
    setFormCode('');
    setFormFullName('');
    setFormTradeName('');
    setFormKind('EXTERNAL_BROKER');
    setFormPhone('');
    setFormEmail('');
    setFormCity('');
    setFormCountry('');
    setFormCurrency('SAR');
    setFormBankDetails('');
    setFormLinkedUserId('');
    setFormNotes('');
    setFormError(null);
    setPartnerModalOpen(true);
  };

  const openEditPartnerModal = (p: CommissionPartner) => {
    setEditingPartner(p);
    setFormCode(p.code);
    setFormFullName(p.fullName);
    setFormTradeName(p.tradeName ?? '');
    setFormKind(p.partnerKind);
    setFormPhone(p.phone);
    setFormEmail(p.email ?? '');
    setFormCity(p.city ?? '');
    setFormCountry(p.country ?? '');
    setFormCurrency(p.preferredCurrency);
    setFormBankDetails(p.bankOrPayoutDetails ?? '');
    setFormLinkedUserId(p.linkedUserId ?? '');
    setFormNotes(p.notes ?? '');
    setFormError(null);
    setPartnerModalOpen(true);
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await irmRepository.upsertCommissionPartner({
        id: editingPartner?.id,
        code: formCode.trim() || undefined,
        fullName: formFullName.trim(),
        tradeName: formTradeName.trim() || undefined,
        partnerKind: formKind,
        phone: formPhone.trim(),
        email: formEmail.trim() || undefined,
        city: formCity.trim() || undefined,
        country: formCountry.trim() || undefined,
        preferredCurrency: formCurrency,
        bankOrPayoutDetails: formBankDetails.trim() || undefined,
        linkedUserId: formLinkedUserId || null,
        isActive: editingPartner ? editingPartner.isActive : true,
        notes: formNotes.trim() || undefined,
        expectedVersion: editingPartner?.version,
      });

      if (!res.success || !res.data) {
        setFormError(res.messageAr);
        return;
      }

      setPartnerModalOpen(false);
      setSelectedPartnerId(res.data.id);
      setActionBanner({
        tone: 'success',
        title: editingPartner ? 'تم تحديث بيانات الشريك' : 'تمت إضافة الشريك التجاري',
        message: res.messageAr,
      });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePartnerActive = async (partner: CommissionPartner) => {
    if (isSubmitting) return;
    setActionBanner(null);
    setIsSubmitting(true);
    try {
      const res = await irmRepository.upsertCommissionPartner({
        id: partner.id,
        code: partner.code,
        fullName: partner.fullName,
        tradeName: partner.tradeName,
        partnerKind: partner.partnerKind,
        phone: partner.phone,
        email: partner.email,
        city: partner.city,
        country: partner.country,
        preferredCurrency: partner.preferredCurrency,
        bankOrPayoutDetails: partner.bankOrPayoutDetails,
        linkedUserId: partner.linkedUserId ?? null,
        isActive: !partner.isActive,
        notes: partner.notes,
        expectedVersion: partner.version,
      });
      if (!res.success) {
        setActionBanner({
          tone: 'error',
          title: 'تعذّر تغيير حالة الشريك',
          message: res.messageAr,
        });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setActionBanner({
        tone: 'success',
        title: partner.isActive ? 'تم تعطيل الشريك' : 'تم تفعيل الشريك',
        message: res.messageAr,
      });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmArchivePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveTargetPartner || isSubmitting) return;
    setArchiveError(null);
    if (archiveReason.trim().length < 4) {
      setArchiveError('يرجى إدخال سبب واضح للأرشفة (4 أحرف على الأقل).');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await irmRepository.archiveSingleRecord({
        entityType: 'COMMISSION_PARTNER',
        entityId: archiveTargetPartner.id,
        reason: archiveReason.trim(),
      });
      if (!res.success) {
        setArchiveError(res.messageAr);
        return;
      }
      setArchiveTargetPartner(null);
      setArchiveReason('');
      setActionBanner({
        tone: 'success',
        title: 'تمت أرشفة الشريك تنظيمياً',
        message: res.messageAr,
      });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="commission-partners-panel">
      {/* Top Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0F1D3A]">
            إدارة الشركاء والمستفيدين التجاريين (Commission Partners & Beneficiaries)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            الأنواع المعتمدة في المحرك: موظف مبيعات ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR.EMPLOYEE}) · وكالة سفر ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR.TRAVEL_AGENCY}) · شريك/وسيط خارجي ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR.EXTERNAL_PARTNER}) · طرف مورد ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR.SUPPLIER_PARTY}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {caps.canManagePartners && (
            <button
              type="button"
              data-testid="add-commission-partner-btn"
              onClick={openCreatePartnerModal}
              className="px-3.5 py-2 rounded-lg bg-[#6E1423] hover:bg-[#58101C] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة شريك / مسوّق خارجي</span>
            </button>
          )}
        </div>
      </div>

      {actionBanner && (
        <FeedbackBanner
          tone={actionBanner.tone}
          title={actionBanner.title}
          message={actionBanner.message}
          onClose={() => setActionBanner(null)}
        />
      )}

      {/* Beneficiary Category Selector + Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap gap-1 p-1 bg-[#FAF8F5] rounded-lg border border-slate-200">
            {(
              [
                { id: 'PARTNERS', label: `سجل الشركاء الخارجيين (${partners.length})` },
                { id: 'EMPLOYEE', label: COMMISSION_BENEFICIARY_TYPE_LABELS_AR.EMPLOYEE },
                { id: 'TRAVEL_AGENCY', label: COMMISSION_BENEFICIARY_TYPE_LABELS_AR.TRAVEL_AGENCY },
                { id: 'EXTERNAL_PARTNER', label: COMMISSION_BENEFICIARY_TYPE_LABELS_AR.EXTERNAL_PARTNER },
                { id: 'SUPPLIER_PARTY', label: COMMISSION_BENEFICIARY_TYPE_LABELS_AR.SUPPLIER_PARTY },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBeneficiaryViewType(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  beneficiaryViewType === tab.id
                    ? 'bg-[#0F1D3A] text-white'
                    : 'text-slate-600 hover:text-[#0F1D3A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="partners-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم، الرمز، الهاتف..."
                className="rounded-lg border border-slate-300 ps-8 pe-3 py-1.5 text-xs bg-[#FAF8F5] focus:bg-white focus:border-[#0F1D3A] focus:outline-none w-52"
              />
            </div>

            {beneficiaryViewType === 'PARTNERS' && (
              <>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  aria-label="تصفية حالة الشريك"
                >
                  <option value="ACTIVE">النشطون فقط</option>
                  <option value="INACTIVE">المعطّلون فقط</option>
                  <option value="ARCHIVED">المؤرشفون</option>
                  <option value="ALL">جميع الحالات</option>
                </select>
                <select
                  value={currencyFilter}
                  onChange={(e) => setCurrencyFilter(e.target.value as any)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  aria-label="تصفية العملة المفضلة"
                >
                  <option value="ALL">SAR وMAD</option>
                  <option value="SAR">SAR فقط</option>
                  <option value="MAD">MAD فقط</option>
                </select>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mode A: Dedicated Partners CRUD & Ledger View */}
      {beneficiaryViewType === 'PARTNERS' ? (
        filteredSummaries.length === 0 ? (
          <EmptyState
            icon={Users}
            title="لا يوجد شركاء عمولات مطابقون"
            description="أضف شريكاً أو مسوقاً خارجياً جديداً لربطه بالحجوزات وقواعد العمولات وتتبع مستحقاته."
            actionLabel={caps.canManagePartners ? 'إضافة شريك عمولات' : undefined}
            onAction={caps.canManagePartners ? openCreatePartnerModal : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Partners Directory Table */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      <th className="px-3 py-2.5">الرمز / الشريك</th>
                      <th className="px-3 py-2.5">التصنيف</th>
                      <th className="px-3 py-2.5">المستحق / المتبقي (SAR)</th>
                      <th className="px-3 py-2.5">المستحق / المتبقي (MAD)</th>
                      <th className="px-3 py-2.5">الحالة</th>
                      <th className="px-3 py-2.5">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSummaries.map((row) => {
                      const p = row.partner;
                      const isSel = selectedSummary?.partner.id === p.id;
                      const hasClawback = row.sar.openClawback > 0 || row.mad.openClawback > 0;
                      return (
                        <tr
                          key={p.id}
                          data-testid={`partner-row-${p.code}`}
                          onClick={() => setSelectedPartnerId(p.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-[#0F1D3A]">{p.tradeName || p.fullName}</div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {p.code} · {p.phone} · {p.preferredCurrency}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {COMMISSION_PARTNER_KIND_LABELS_AR[p.partnerKind]}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            <div className="text-[#0F1D3A] font-semibold">
                              {formatMoney(row.sar.entitled, 'SAR')}
                            </div>
                            <div className="text-[11px] text-[#0D684E]">
                              متبقي: {formatMoney(row.sar.remaining, 'SAR')}
                            </div>
                            {row.sar.openClawback > 0 && (
                              <div className="text-[11px] text-rose-700 font-bold">
                                استرداد: {formatMoney(row.sar.openClawback, 'SAR')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            <div className="text-[#0F1D3A] font-semibold">
                              {formatMoney(row.mad.entitled, 'MAD')}
                            </div>
                            <div className="text-[11px] text-[#6E1423]">
                              متبقي: {formatMoney(row.mad.remaining, 'MAD')}
                            </div>
                            {row.mad.openClawback > 0 && (
                              <div className="text-[11px] text-rose-700 font-bold">
                                استرداد: {formatMoney(row.mad.openClawback, 'MAD')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                p.archivedAt
                                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                                  : p.isActive
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                            >
                              {p.archivedAt ? 'مؤرشف' : p.isActive ? 'نشط' : 'معطّل'}
                            </span>
                            {hasClawback && (
                              <div className="text-[10px] text-rose-700 font-semibold mt-0.5">
                                يوجد Clawback مفتوح
                              </div>
                            )}
                          </td>
                          <td
                            className="px-3 py-2.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setSelectedPartnerId(p.id)}
                                title="عرض تفاصيل الشريك"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {caps.canManagePartners && !p.archivedAt && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`edit-partner-btn-${p.code}`}
                                    onClick={() => openEditPartnerModal(p)}
                                    title="تعديل بيانات الشريك"
                                    className="p-1.5 rounded-lg border border-slate-200 text-[#0F1D3A] hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`toggle-partner-btn-${p.code}`}
                                    onClick={() => handleTogglePartnerActive(p)}
                                    title={p.isActive ? 'تعطيل الشريك' : 'تفعيل الشريك'}
                                    className={`p-1.5 rounded-lg border cursor-pointer ${
                                      p.isActive
                                        ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                                        : 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                                    }`}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {caps.canArchive && !p.archivedAt && (
                                <button
                                  type="button"
                                  data-testid={`archive-partner-btn-${p.code}`}
                                  onClick={() => {
                                    setArchiveTargetPartner(p);
                                    setArchiveReason('');
                                    setArchiveError(null);
                                  }}
                                  title="أرشفة الشريك (بعد تسوية التزاماته وتعطيله)"
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Partner Detail + Records + Audit Trail */}
            {selectedSummary && (
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-xs text-slate-500 font-mono">
                      {selectedSummary.partner.code} ·{' '}
                      {COMMISSION_PARTNER_KIND_LABELS_AR[selectedSummary.partner.partnerKind]} · v
                      {selectedSummary.partner.version}
                    </div>
                    <h4 className="text-base font-bold text-[#0F1D3A] mt-0.5">
                      {selectedSummary.partner.fullName}
                    </h4>
                    {selectedSummary.partner.tradeName && (
                      <div className="text-xs text-slate-600">{selectedSummary.partner.tradeName}</div>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded border text-xs font-bold ${
                      selectedSummary.partner.archivedAt
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : selectedSummary.partner.isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {selectedSummary.partner.archivedAt
                      ? 'مؤرشف تنظيمياً'
                      : selectedSummary.partner.isActive
                        ? 'نشط'
                        : 'معطّل'}
                  </span>
                </div>

                {/* Partner Contact & Bank Details */}
                <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF8F5] p-3 rounded-lg border border-slate-200">
                  <div>
                    <span className="text-slate-500 block">الهاتف</span>
                    <span className="font-mono font-semibold text-[#0F1D3A]">
                      {selectedSummary.partner.phone}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">العملة المفضلة</span>
                    <span className="font-mono font-bold text-[#0F1D3A]">
                      {selectedSummary.partner.preferredCurrency}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">المدينة / الدولة</span>
                    <span className="text-[#0F1D3A]">
                      {[selectedSummary.partner.city, selectedSummary.partner.country]
                        .filter(Boolean)
                        .join(' — ') || 'غير محدد'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">تفاصيل الصرف البنكي</span>
                    <span className="text-[#0F1D3A] break-all">
                      {selectedSummary.partner.bankOrPayoutDetails || 'غير مسجل'}
                    </span>
                  </div>
                </div>

                {/* Strict Currency-Separated Financial Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-1">
                    <div className="font-sans font-bold text-[#0D684E]">محفظة الريال (SAR)</div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">معتمد/مستحق:</span>
                      <span className="font-bold">{formatMoney(selectedSummary.sar.entitled, 'SAR')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">مدفوع فعلياً:</span>
                      <span>{formatMoney(selectedSummary.sar.paid, 'SAR')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">متبقي للصرف:</span>
                      <span className="font-bold text-[#0D684E]">
                        {formatMoney(selectedSummary.sar.remaining, 'SAR')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Clawback مفتوح:</span>
                      <span className={selectedSummary.sar.openClawback > 0 ? 'font-bold text-rose-700' : ''}>
                        {formatMoney(selectedSummary.sar.openClawback, 'SAR')}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-rose-200 bg-rose-50/40 space-y-1">
                    <div className="font-sans font-bold text-[#6E1423]">محفظة الدرهم (MAD)</div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">معتمد/مستحق:</span>
                      <span className="font-bold">{formatMoney(selectedSummary.mad.entitled, 'MAD')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">مدفوع فعلياً:</span>
                      <span>{formatMoney(selectedSummary.mad.paid, 'MAD')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">متبقي للصرف:</span>
                      <span className="font-bold text-[#6E1423]">
                        {formatMoney(selectedSummary.mad.remaining, 'MAD')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">Clawback مفتوح:</span>
                      <span className={selectedSummary.mad.openClawback > 0 ? 'font-bold text-rose-700' : ''}>
                        {formatMoney(selectedSummary.mad.openClawback, 'MAD')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Partner Linked Commission Records */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F1D3A]">
                    <span>سجل عمولات الشريك ({selectedPartnerRecords.length})</span>
                    {selectedSummary.openRecordsCount > 0 && (
                      <span className="text-[11px] font-normal text-amber-800">
                        لديه {selectedSummary.openRecordsCount} التزام مفتوح (يمنع الحذف/التعطيل)
                      </span>
                    )}
                  </div>
                  {selectedPartnerRecords.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3 text-center bg-[#FAF8F5] rounded-lg border border-slate-200">
                      لا توجد عمولات مسجلة لهذا الشريك بعد.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-56 overflow-y-auto">
                      {selectedPartnerRecords.map((rec) => {
                        const spec = getCommissionRecordStatusDisplayPure(rec);
                        return (
                          <div
                            key={rec.id}
                            className="p-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#0F1D3A]">
                                {rec.commissionNumber} · {rec.reservationNumber}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {spec.labelAr} · {formatDate(rec.createdAt)}
                              </div>
                            </div>
                            <div className="text-left shrink-0 font-mono tabular-nums">
                              <div className="font-bold text-[#0F1D3A]">
                                {formatMoney(rec.currentApprovedAmount, rec.currency)}
                              </div>
                              <div className="flex items-center gap-2 justify-end mt-0.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenRecordDetail(rec.id)}
                                  className="text-[11px] font-sans font-semibold text-[#6E1423] hover:underline cursor-pointer"
                                >
                                  تفاصيل العمولة
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onNavigate('RESERVATIONS', rec.reservationId)}
                                  className="text-[11px] font-sans text-slate-600 hover:underline cursor-pointer"
                                >
                                  الحجز
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Partner Audit History */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F1D3A]">
                    <History className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>سجل العمليات والتغييرات ({selectedPartnerAuditLogs.length})</span>
                  </div>
                  {selectedPartnerAuditLogs.length === 0 ? (
                    <div className="text-[11px] text-slate-500 bg-[#FAF8F5] p-2.5 rounded-lg border border-slate-200">
                      لا توجد أحداث تدقيق مسجلة بعد.
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg text-[11px]">
                      {selectedPartnerAuditLogs.map((log) => (
                        <div key={log.id} className="p-2 space-y-0.5">
                          <div className="flex items-center justify-between gap-2 font-semibold text-[#0F1D3A]">
                            <span>{log.reason}</span>
                            <span className="font-mono text-slate-500 shrink-0">
                              {formatDate(log.timestamp)}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            بواسطة: {log.userName} · {log.newValue}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        /* Mode B: Unified Read-Through Directory for EMPLOYEE / TRAVEL_AGENCY / EXTERNAL_PARTNER / SUPPLIER_PARTY */
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-3 bg-[#FAF8F5] border-b border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              عرض المستفيدين الفعليين من نوع: <strong>{COMMISSION_BENEFICIARY_TYPE_LABELS_AR[beneficiaryViewType]}</strong>
            </span>
            {beneficiaryViewType === 'TRAVEL_AGENCY' && (
              <span className="text-[#0F1D3A] font-semibold">
                وكالات السفر تُسوّى عبر سند صرف عمولات مستقل دون مقاصة تلقائية في كشف حساب الوكالة.
              </span>
            )}
          </div>
          {directoryRowsByType.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لا توجد سجلات عمولات أو مستفيدين من هذا النوع حالياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3 py-2.5">المستفيد</th>
                    <th className="px-3 py-2.5">عدد العمولات</th>
                    <th className="px-3 py-2.5">SAR (معتمد / مدفوع / متبقي)</th>
                    <th className="px-3 py-2.5">MAD (معتمد / مدفوع / متبقي)</th>
                    <th className="px-3 py-2.5">Clawback مفتوح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {directoryRowsByType.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-sans">
                        <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-[#C9A84C] shrink-0" />
                          <span>{item.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">{item.subtitle}</div>
                      </td>
                      <td className="px-3 py-2.5">{item.records.length}</td>
                      <td className="px-3 py-2.5">
                        {formatMoney(item.sar.entitled, 'SAR')} / {formatMoney(item.sar.paid, 'SAR')} /{' '}
                        <strong className="text-[#0D684E]">{formatMoney(item.sar.remaining, 'SAR')}</strong>
                      </td>
                      <td className="px-3 py-2.5">
                        {formatMoney(item.mad.entitled, 'MAD')} / {formatMoney(item.mad.paid, 'MAD')} /{' '}
                        <strong className="text-[#6E1423]">{formatMoney(item.mad.remaining, 'MAD')}</strong>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={item.sar.clawback > 0 ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                          {formatMoney(item.sar.clawback, 'SAR')}
                        </span>
                        {' · '}
                        <span className={item.mad.clawback > 0 ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                          {formatMoney(item.mad.clawback, 'MAD')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Partner Modal */}
      <UnifiedModal
        open={partnerModalOpen}
        onClose={() => setPartnerModalOpen(false)}
        title={editingPartner ? `تعديل شريك العمولة (${editingPartner.code})` : 'إضافة شريك أو مسوّق عمولات جديد'}
        subtitle="التخزين محلي بالكامل وفق بنية SQLite المعتمدة مع تتبع النسخ OCC وسجل التدقيق."
        maxWidth="lg"
      >
        <form onSubmit={handleSavePartner} className="space-y-3 text-xs">
          {formError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رمز الشريك (اختياري للتوليد التلقائي)</label>
              <input
                type="text"
                data-testid="partner-form-code"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="مثال: CPT-001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">تصنيف الشريك</label>
              <select
                data-testid="partner-form-kind"
                value={formKind}
                onChange={(e) => setFormKind(e.target.value as CommissionPartner['partnerKind'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="EXTERNAL_BROKER">وسيط خارجي (EXTERNAL_BROKER)</option>
                <option value="MARKETER">مسوّق تجاري (MARKETER)</option>
                <option value="STRATEGIC_PARTNER">شريك استراتيجي (STRATEGIC_PARTNER)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الاسم الكامل *</label>
              <input
                type="text"
                required
                data-testid="partner-form-fullname"
                value={formFullName}
                onChange={(e) => setFormFullName(e.target.value)}
                placeholder="الاسم الرسمي للشريك أو الوسيط"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الاسم التجاري (اختياري)</label>
              <input
                type="text"
                data-testid="partner-form-tradename"
                value={formTradeName}
                onChange={(e) => setFormTradeName(e.target.value)}
                placeholder="اسم المكتب أو النشاط التجاري"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف *</label>
              <input
                type="text"
                required
                data-testid="partner-form-phone"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="+966501234567"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة المفضلة *</label>
              <select
                data-testid="partner-form-currency"
                value={formCurrency}
                onChange={(e) => setFormCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
              >
                <option value="SAR">SAR — الريال السعودي</option>
                <option value="MAD">MAD — الدرهم المغربي</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ربط بحساب مستخدم داخلي (لمنع الاعتماد الذاتي)</label>
              <select
                value={formLinkedUserId}
                onChange={(e) => setFormLinkedUserId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">غير مرتبط بمستخدم داخلي</option>
                {snapshot.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.username})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={formCity}
                onChange={(e) => setFormCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الدولة</label>
              <input
                type="text"
                value={formCountry}
                onChange={(e) => setFormCountry(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">بيانات الحساب البنكي / الصرف</label>
            <input
              type="text"
              value={formBankDetails}
              onChange={(e) => setFormBankDetails(e.target.value)}
              placeholder="IBAN أو تفاصيل التحويل المالي"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">ملاحظات</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setPartnerModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="partner-form-submit"
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#192f5c] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 text-[#C9A84C]" />
              <span>{isSubmitting ? 'جاري الحفظ...' : editingPartner ? 'حفظ التعديلات' : 'حفظ الشريك'}</span>
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Archive Partner Confirmation Modal */}
      <UnifiedModal
        open={Boolean(archiveTargetPartner)}
        onClose={() => setArchiveTargetPartner(null)}
        title={`أرشفة الشريك (${archiveTargetPartner?.code ?? ''})`}
        subtitle="تُقبل الأرشفة فقط بعد تعطيل الشريك وعدم وجود التزامات أو قواعد نشطة مرتبطة به."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmArchivePartner} className="space-y-3 text-xs">
          {archiveError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold">
              {archiveError}
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">سبب الأرشفة التنظيمية *</label>
            <input
              type="text"
              required
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="مثال: انتهاء الاتفاقية وإغلاق جميع المستحقات"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setArchiveTargetPartner(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-3.5 py-2 rounded-lg bg-[#6E1423] text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              تأكيد الأرشفة
            </button>
          </div>
        </form>
      </UnifiedModal>
    </div>
  );
};
