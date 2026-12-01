import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Building2, Link2, Users, X } from 'lucide-react';
import type {
  CurrencyCode,
  Customer,
  CustomerType,
  PartnerDuplicateCandidate,
  Supplier,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { toastBus } from '../utils/irmUiHelpers';

export type QuickEntityType = 'CUSTOMER' | 'SUPPLIER';

export interface QuickEntityModalProps {
  open: boolean;
  entityType: QuickEntityType;
  /** Allows switching between Customer and Supplier inside the overlay modal. Defaults to true. */
  allowSwitch?: boolean;
  snapshot: IrmDatabaseSnapshot;
  onClose: () => void;
  onCustomerCreated?: (customer: Customer) => void;
  onSupplierCreated?: (supplier: Supplier) => void;
}

/**
 * Unified Floating Overlay Modal (z-[70]) for creating Customers/Agencies or Suppliers
 * directly over Booking or Payment screens without closing or resetting the active form context.
 */
export const QuickEntityModal: React.FC<QuickEntityModalProps> = ({
  open,
  entityType,
  allowSwitch = true,
  snapshot,
  onClose,
  onCustomerCreated,
  onSupplierCreated,
}) => {
  const canCreateSupplier = irmRepository.hasPermission([
    'SUPPLIERS_CREATE',
    'MANAGE_SUPPLIER_REQUESTS',
    'MANAGE_CONTRACTS',
    'MANAGE_MASTER_DATA',
  ]);
  const canManagePartnerLinks = irmRepository.hasPermission([
    'PARTNER_RELATIONSHIPS_MANAGE',
    'PARTY_RELATIONSHIP_MANAGE',
    'MANAGE_MASTER_DATA',
  ]);
  const canCreateDualRoleSupplier = canCreateSupplier && canManagePartnerLinks;
  const canSetCreditLimit = irmRepository.hasPermission([
    'APPROVE_CREDIT_OVERRIDE',
    'APPROVE_FINANCE',
    'MANAGE_SETTINGS',
  ]);

  const [activeType, setActiveType] = useState<QuickEntityType>(entityType);

  // Customer form state
  const [custType, setCustType] = useState<CustomerType>('TRAVEL_AGENCY');
  const [custFullName, setCustFullName] = useState('');
  const [custCurrency, setCustCurrency] = useState<CurrencyCode>('SAR');
  const [custCountry, setCustCountry] = useState('');
  const [custCity, setCustCity] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custCreditLimit, setCustCreditLimit] = useState<string>('0');
  const [alsoActAsSupplier, setAlsoActAsSupplier] = useState(false);

  // Duplicate resolution state
  const [duplicateCandidates, setDuplicateCandidates] = useState<PartnerDuplicateCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');

  // Supplier form state
  const [supTradeName, setSupTradeName] = useState('');
  const [supCurrency, setSupCurrency] = useState<CurrencyCode>('SAR');
  const [supCountry, setSupCountry] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supContactPerson, setSupContactPerson] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPaymentTerms, setSupPaymentTerms] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submissionKeyRef = useRef<string>('');

  useEffect(() => {
    if (open) {
      setActiveType(entityType);
      setError(null);
      setCustType('TRAVEL_AGENCY');
      setCustFullName('');
      setCustCurrency('SAR');
      setCustCountry('');
      setCustCity('');
      setCustPhone('');
      setCustEmail('');
      setCustCreditLimit('0');
      setAlsoActAsSupplier(false);
      setDuplicateCandidates([]);
      setSelectedCandidateId('');
      setSupTradeName('');
      setSupCurrency('SAR');
      setSupCountry('');
      setSupCity('');
      setSupContactPerson('');
      setSupPhone('');
      setSupEmail('');
      setSupPaymentTerms('');
      submissionKeyRef.current = `QUICK-ENTITY-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    }
  }, [open, entityType]);

  // Capture-phase Escape closes ONLY this top overlay without dismissing the underlying booking/payment modal
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open, onClose]);

  if (!open) return null;

  const submitCustomerCreation = async (opts?: {
    linkExistingSupplierId?: string;
    confirmLinkExistingSupplier?: boolean;
    allowSeparateSupplierDespiteMatches?: boolean;
  }) => {
    const trimmed = custFullName.trim();
    if (!trimmed) {
      setError('يرجى إدخال اسم العميل أو الوكالة.');
      return;
    }
    if (snapshot.customers.some((c) => c.fullName.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('يوجد عميل أو وكالة بنفس الاسم مسبقاً في قاعدة البيانات.');
      return;
    }
    const numericLimit = Number(custCreditLimit);
    const safeLimit =
      canSetCreditLimit && Number.isFinite(numericLimit) && numericLimit >= 0 ? numericLimit : 0;

    setSaving(true);
    try {
      const result = await irmRepository.createTravelAgencyAtomic({
        customer: {
          code: '',
          type: custType,
          fullName: trimmed,
          tradeName: trimmed,
          legalName: trimmed,
          contactPerson: '',
          phone: custPhone.trim(),
          email: custEmail.trim(),
          country: custCountry.trim(),
          city: custCity.trim(),
          address: '',
          idDocumentNumber: '',
          preferredCurrency: custCurrency,
          paymentTerms: '',
          creditLimit: safeLimit,
          notes: '',
          isActive: true,
        },
        alsoActAsSupplier: custType === 'TRAVEL_AGENCY' && alsoActAsSupplier,
        linkExistingSupplierId: opts?.linkExistingSupplierId,
        confirmLinkExistingSupplier: opts?.confirmLinkExistingSupplier,
        allowSeparateSupplierDespiteMatches: opts?.allowSeparateSupplierDespiteMatches,
        idempotencyKey: submissionKeyRef.current,
      });

      if (result.requiresDuplicateResolution && result.duplicateCandidates?.length) {
        setDuplicateCandidates(result.duplicateCandidates);
        const firstUnlinked = result.duplicateCandidates.find((c) => !c.alreadyLinkedToCustomerId);
        setSelectedCandidateId(firstUnlinked?.supplierId ?? '');
        setError(null);
        return;
      }

      if (!result.success || !result.customer) {
        setError(result.messageAr || 'تعذر حفظ بيانات العميل.');
        return;
      }

      onCustomerCreated?.(result.customer);
      toastBus.show(
        result.supplier
          ? `تمت إضافة الوكالة «${result.customer.fullName}» كعميل ومورد مرتبطين واختيارها تلقائياً`
          : `تمت إضافة العميل «${result.customer.fullName}» واختياره تلقائياً دون مغادرة الشاشة`,
        'success'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setError(null);

    if (activeType === 'CUSTOMER') {
      await submitCustomerCreation();
      return;
    }

    // SUPPLIER
    const trimmed = supTradeName.trim();
    if (!trimmed) {
      setError('يرجى إدخال الاسم التجاري للمورد الفندقي.');
      return;
    }
    if (snapshot.suppliers.some((s) => s.tradeName.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('يوجد مورد بنفس الاسم التجاري مسبقاً في قاعدة البيانات.');
      return;
    }
    setSaving(true);
    try {
      const created = await irmRepository.saveSupplier({
        code: '',
        tradeName: trimmed,
        legalName: trimmed,
        contactPerson: supContactPerson.trim(),
        phone: supPhone.trim(),
        email: supEmail.trim(),
        address: '',
        country: supCountry.trim(),
        city: supCity.trim(),
        defaultCurrency: supCurrency,
        paymentTerms: supPaymentTerms.trim(),
        cancellationPolicy: '',
        requestMethod: 'WHATSAPP_EMAIL',
        notes: '',
        hotelIds: [],
        isActive: true,
      });
      onSupplierCreated?.(created);
      toastBus.show(`تمت إضافة المورد «${created.tradeName}» واختياره تلقائياً دون مغادرة الشاشة`, 'success');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المورد.');
    } finally {
      setSaving(false);
    }
  };

  const isCustomer = activeType === 'CUSTOMER';

  return (
    <div
      data-testid="quick-entity-modal-overlay"
      className="fixed inset-0 z-[70] bg-[#0F1D3A]/65 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isCustomer ? 'إضافة عميل أو وكالة سريعاً' : 'إضافة مورد فندقي سريعاً'}
        className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 border-2 border-[#C9A84C]/70 shadow-2xl space-y-4 my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isCustomer ? 'bg-[#0F1D3A]' : 'bg-[#6E1423]'
              }`}
            >
              {isCustomer ? (
                <Users className="w-4 h-4 text-[#C9A84C]" />
              ) : (
                <Building2 className="w-4 h-4 text-[#C9A84C]" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">
                {isCustomer ? 'إضافة عميل / وكالة أسفار سريعاً' : 'إضافة مورد فندقي جديد سريعاً'}
              </h3>
              <p className="text-[11px] text-slate-500">
                نافذة طائرة (Overlay) — تبقى بيانات شاشة العمل الحالية محفوظة بالكامل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة السريعة"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Optional Entity Switcher */}
        {allowSwitch && canCreateSupplier && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1EFEA] rounded-xl text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveType('CUSTOMER');
                setDuplicateCandidates([]);
                setError(null);
              }}
              className={`py-1.5 px-2.5 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isCustomer ? 'bg-[#0F1D3A] text-white shadow-sm' : 'text-slate-600 hover:text-[#0F1D3A]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>عميل / وكالة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveType('SUPPLIER');
                setDuplicateCandidates([]);
                setError(null);
              }}
              className={`py-1.5 px-2.5 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                !isCustomer ? 'bg-[#6E1423] text-white shadow-sm' : 'text-slate-600 hover:text-[#6E1423]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>مورد فندقي</span>
            </button>
          </div>
        )}

        {/* Duplicate Supplier Candidate Resolution */}
        {isCustomer && duplicateCandidates.length > 0 ? (
          <div className="space-y-3 text-xs" data-testid="quick-entity-duplicate-resolution">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-bold">تم العثور على مورد قائم مطابق أو مشابه</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  لمنع التكرار، اختر ربط المورد القائم أدناه بتأكيد صريح، أو اختر إنشاء ملف مورد مستقل.
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {duplicateCandidates.map((cand) => {
                const isConflict = Boolean(cand.alreadyLinkedToCustomerId);
                return (
                  <label
                    key={cand.supplierId}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      selectedCandidateId === cand.supplierId
                        ? 'border-[#0F1D3A] bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300'
                    } ${isConflict ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="radio"
                      name="quickDuplicateSupplierCandidate"
                      disabled={isConflict}
                      checked={selectedCandidateId === cand.supplierId}
                      onChange={() => setSelectedCandidateId(cand.supplierId)}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F1D3A] truncate">{cand.tradeName}</span>
                        <span className="font-mono text-[10px] text-slate-500">{cand.supplierCode}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {[cand.country, cand.city, cand.phone, cand.email].filter(Boolean).join(' · ') || '—'}
                      </p>
                      <p className="text-[10px] text-amber-800 mt-1">
                        {cand.matchReasonsAr.join(' • ')}
                      </p>
                      {isConflict && (
                        <p className="text-[10px] font-bold text-rose-700 mt-0.5">
                          مرتبط بالفعل بوكالة عميل أخرى — لا يمكن ربطه مجدداً
                        </p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                {error}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDuplicateCandidates([])}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                رجوع للنموذج
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => submitCustomerCreation({ allowSeparateSupplierDespiteMatches: true })}
                className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                إنشاء مورد مستقل جديد
              </button>
              <button
                type="button"
                disabled={saving || !selectedCandidateId}
                onClick={() =>
                  submitCustomerCreation({
                    linkExistingSupplierId: selectedCandidateId,
                    confirmLinkExistingSupplier: true,
                  })
                }
                className="px-3.5 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>تأكيد الربط بالمورد المختار</span>
              </button>
            </div>
          </div>
        ) : (
          /* Form Body */
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {isCustomer ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">تصنيف العميل</label>
                    <select
                      value={custType}
                      onChange={(e) => {
                        const next = e.target.value as CustomerType;
                        setCustType(next);
                        if (next !== 'TRAVEL_AGENCY') setAlsoActAsSupplier(false);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      <option value="TRAVEL_AGENCY">وكالة سفر (Agency)</option>
                      <option value="INDIVIDUAL">عميل فردي (Individual)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">العملة المفضلة</label>
                    <select
                      value={custCurrency}
                      onChange={(e) => setCustCurrency(e.target.value as CurrencyCode)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                    >
                      <option value="SAR">SAR — الريال السعودي</option>
                      <option value="MAD">MAD — الدرهم المغربي</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الاسم الكامل / اسم الوكالة</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={custFullName}
                    onChange={(e) => setCustFullName(e.target.value)}
                    placeholder="مثال: وكالة الأندلس للسياحة أو أ. كريم المنصوري"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
                    <input
                      type="text"
                      value={custCountry}
                      onChange={(e) => setCustCountry(e.target.value)}
                      placeholder="مثال: المملكة المغربية"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
                    <input
                      type="text"
                      value={custCity}
                      onChange={(e) => setCustCity(e.target.value)}
                      placeholder="مثال: الدار البيضاء"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف / واتساب</label>
                    <input
                      type="text"
                      value={custPhone}
                      onChange={(e) => setCustPhone(e.target.value)}
                      placeholder="+212 6..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                    <input
                      type="email"
                      value={custEmail}
                      onChange={(e) => setCustEmail(e.target.value)}
                      placeholder="agency@domain.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    حد الائتمان ({custCurrency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={!canSetCreditLimit}
                    value={canSetCreditLimit ? custCreditLimit : '0'}
                    onChange={(e) => setCustCreditLimit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {!canSetCreditLimit && (
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      الافتراضي 0 — تعديل السقف يتطلب صلاحية ائتمان/مالية
                    </span>
                  )}
                </div>

                {custType === 'TRAVEL_AGENCY' && (
                  <div className="p-2.5 rounded-xl bg-[#F8F6F2] border border-[#C9A84C]/40">
                    {canCreateDualRoleSupplier ? (
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="quick-entity-dual-role-checkbox"
                          checked={alsoActAsSupplier}
                          onChange={(e) => setAlsoActAsSupplier(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-[#0F1D3A]"
                        />
                        <div>
                          <span className="font-bold text-[#0F1D3A] block">
                            هل يمكن التعامل مع هذه الوكالة كمورد أيضاً؟
                          </span>
                          <span className="text-[10px] text-slate-600 block mt-0.5">
                            يُنشئ ملف مورد مرتبطاً ببيانات هوية مشتركة مع بقاء الذمم المالية مستقلة تماماً.
                          </span>
                        </div>
                      </label>
                    ) : (
                      <p className="text-[11px] text-slate-600">
                        تفعيل دور المورد المزدوج غير متاح لصلاحيات حسابك الحالية؛ يمكنك حفظ الوكالة كعميل فقط.
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الاسم التجاري للمورد</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={supTradeName}
                    onChange={(e) => setSupTradeName(e.target.value)}
                    placeholder="مثال: شركة ضيافة الحرمين للتوريد الفندقي"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#6E1423] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">العملة الافتراضية</label>
                    <select
                      value={supCurrency}
                      onChange={(e) => setSupCurrency(e.target.value as CurrencyCode)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                    >
                      <option value="SAR">SAR — الريال السعودي</option>
                      <option value="MAD">MAD — الدرهم المغربي</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
                    <input
                      type="text"
                      value={supCountry}
                      onChange={(e) => setSupCountry(e.target.value)}
                      placeholder="مثال: المملكة العربية السعودية"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
                    <input
                      type="text"
                      value={supCity}
                      onChange={(e) => setSupCity(e.target.value)}
                      placeholder="مثال: مكة المكرمة"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">جهة الاتصال</label>
                    <input
                      type="text"
                      value={supContactPerson}
                      onChange={(e) => setSupContactPerson(e.target.value)}
                      placeholder="مدير المبيعات / الحجوزات"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف / واتساب</label>
                    <input
                      type="text"
                      value={supPhone}
                      onChange={(e) => setSupPhone(e.target.value)}
                      placeholder="+966 5..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                    <input
                      type="email"
                      value={supEmail}
                      onChange={(e) => setSupEmail(e.target.value)}
                      placeholder="supply@domain.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">شروط الدفع الافتراضية</label>
                  <input
                    type="text"
                    value={supPaymentTerms}
                    onChange={(e) => setSupPaymentTerms(e.target.value)}
                    placeholder="مثال: سداد قبل الدخول بـ 72 ساعة"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </>
            )}

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                data-testid="quick-entity-submit-btn"
                className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ واختياره فوراً'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
