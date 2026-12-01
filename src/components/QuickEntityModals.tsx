import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Hotel as HotelIcon, Users, Wallet, X } from 'lucide-react';
import type {
  CurrencyCode,
  Customer,
  CustomerReservation,
  CustomerType,
  Hotel,
  PartnerDuplicateCandidate,
  PaymentMethod,
  Supplier,
  TransactionResult,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatMoney } from '../utils/formatDate';
import { toastBus } from '../utils/irmUiHelpers';
export { QuickEntityModal } from './QuickEntityModal';
export type { QuickEntityModalProps, QuickEntityType } from './QuickEntityModal';

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open, onClose]);
}

// ============================================================================
// 1. FLOATING QUICK CREATE CUSTOMER / AGENCY MODAL (z-[60])
// ============================================================================
interface QuickCreateCustomerModalProps {
  open: boolean;
  snapshot: IrmDatabaseSnapshot;
  onClose: () => void;
  onCreated: (customer: Customer) => void;
}

export const QuickCreateCustomerModal: React.FC<QuickCreateCustomerModalProps> = ({
  open,
  snapshot,
  onClose,
  onCreated,
}) => {
  const canSetCreditLimit = irmRepository.hasPermission([
    'APPROVE_CREDIT_OVERRIDE',
    'APPROVE_FINANCE',
    'MANAGE_SETTINGS',
  ]);
  const canCreateDualRoleSupplier =
    irmRepository.hasPermission([
      'SUPPLIERS_CREATE',
      'MANAGE_SUPPLIER_REQUESTS',
      'MANAGE_CONTRACTS',
      'MANAGE_MASTER_DATA',
    ]) &&
    irmRepository.hasPermission([
      'PARTNER_RELATIONSHIPS_MANAGE',
      'PARTY_RELATIONSHIP_MANAGE',
      'MANAGE_MASTER_DATA',
    ]);
  const [custType, setCustType] = useState<CustomerType>('TRAVEL_AGENCY');
  const [fullName, setFullName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [creditLimitInput, setCreditLimitInput] = useState('0');
  const [alsoActAsSupplier, setAlsoActAsSupplier] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState<PartnerDuplicateCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [submissionKey, setSubmissionKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setCustType('TRAVEL_AGENCY');
      setFullName('');
      setCountry('');
      setCity('');
      setPhone('');
      setEmail('');
      setCreditLimitInput('0');
      setAlsoActAsSupplier(false);
      setDuplicateCandidates([]);
      setSelectedCandidateId('');
      setSubmissionKey(`QCM-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
    }
  }, [open]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const executeSave = async (opts?: {
    linkExistingSupplierId?: string;
    confirmLinkExistingSupplier?: boolean;
    allowSeparateSupplierDespiteMatches?: boolean;
  }) => {
    setError(null);
    const trimmed = fullName.trim();
    if (!trimmed) return;
    if (snapshot.customers.some((c) => c.fullName.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('يوجد عميل أو وكالة بنفس الاسم مسبقاً في قاعدة البيانات.');
      return;
    }
    const numericLimit = Number(creditLimitInput);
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
          phone: phone.trim(),
          email: email.trim(),
          country: country.trim(),
          city: city.trim(),
          address: '',
          idDocumentNumber: '',
          preferredCurrency: currency,
          paymentTerms: '',
          creditLimit: safeLimit,
          notes: '',
          isActive: true,
        },
        alsoActAsSupplier: custType === 'TRAVEL_AGENCY' && alsoActAsSupplier,
        linkExistingSupplierId: opts?.linkExistingSupplierId,
        confirmLinkExistingSupplier: opts?.confirmLinkExistingSupplier,
        allowSeparateSupplierDespiteMatches: opts?.allowSeparateSupplierDespiteMatches,
        idempotencyKey: submissionKey,
      });

      if (result.requiresDuplicateResolution && result.duplicateCandidates?.length) {
        setDuplicateCandidates(result.duplicateCandidates);
        const firstUnlinked = result.duplicateCandidates.find((c) => !c.alreadyLinkedToCustomerId);
        setSelectedCandidateId(firstUnlinked?.supplierId ?? '');
        return;
      }

      if (!result.success || !result.customer) {
        setError(result.messageAr || 'تعذر حفظ بيانات العميل.');
        return;
      }

      onCreated(result.customer);
      toastBus.show(
        result.supplier
          ? `تمت إضافة الوكالة «${result.customer.fullName}» كعميل ومورد مرتبطين واختيارها تلقائياً`
          : `تمت إضافة العميل «${result.customer.fullName}» واختياره تلقائياً`,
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
    await executeSave();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0F1D3A]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overscroll-contain p-4 sm:p-5 border-2 border-[#C9A84C]/60 shadow-2xl space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0F1D3A] flex items-center justify-center">
              <Users className="w-4 h-4 text-[#C9A84C]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">إضافة عميل / وكالة أسفار سريعاً</h3>
              <p className="text-[11px] text-slate-500">نافذة طائرة — لن تُغلق أو تفقد بيانات الشاشة الخلفية</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {duplicateCandidates.length > 0 ? (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
              <p className="font-bold">تم العثور على مورد قائم مطابق أو مشابه</p>
              <p className="text-[11px] mt-0.5">اختر المورد للربط بتأكيد صريح أو أنشئ مورداً مستقلاً.</p>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {duplicateCandidates.map((cand) => {
                const isConflict = Boolean(cand.alreadyLinkedToCustomerId);
                return (
                  <label
                    key={cand.supplierId}
                    className={`flex items-start gap-2 p-2.5 rounded-xl border ${
                      isConflict ? 'opacity-60 cursor-not-allowed border-slate-200' : 'cursor-pointer border-slate-200 hover:border-[#0F1D3A]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="qcmDupCand"
                      disabled={isConflict}
                      checked={selectedCandidateId === cand.supplierId}
                      onChange={() => setSelectedCandidateId(cand.supplierId)}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="font-bold text-[#0F1D3A]">
                        {cand.tradeName} <span className="font-mono text-[10px] text-slate-500">({cand.supplierCode})</span>
                      </div>
                      <div className="text-[10px] text-amber-800">{cand.matchReasonsAr.join(' • ')}</div>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDuplicateCandidates([])}
                className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => executeSave({ allowSeparateSupplierDespiteMatches: true })}
                className="px-3 py-2 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
              >
                إنشاء مورد مستقل
              </button>
              <button
                type="button"
                disabled={saving || !selectedCandidateId}
                onClick={() =>
                  executeSave({
                    linkExistingSupplierId: selectedCandidateId,
                    confirmLinkExistingSupplier: true,
                  })
                }
                className="px-3.5 py-2 rounded-lg bg-[#0D684E] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                تأكيد الربط بالمورد
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">النوع</label>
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
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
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
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: وكالة الأندلس للسياحة أو أ. كريم المنصوري"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="مثال: المملكة المغربية"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="مثال: الدار البيضاء"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+212 6..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="agency@domain.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              حد الائتمان ({currency})
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={!canSetCreditLimit}
              value={canSetCreditLimit ? creditLimitInput : '0'}
              onChange={(e) => setCreditLimitInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100 disabled:text-slate-500"
            />
            {!canSetCreditLimit && (
              <span className="block text-[10px] text-slate-500 mt-0.5">
                الافتراضي 0 — تعديل السقف يتطلب صلاحية ائتمان/مالية
              </span>
            )}
          </div>

          {custType === 'TRAVEL_AGENCY' && canCreateDualRoleSupplier && (
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#F8F6F2] border border-[#C9A84C]/40 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoActAsSupplier}
                onChange={(e) => setAlsoActAsSupplier(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <div>
                <span className="font-bold text-[#0F1D3A] block">
                  هل يمكن التعامل مع هذه الوكالة كمورد أيضاً؟
                </span>
                <span className="text-[10px] text-slate-600 block mt-0.5">
                  يُنشئ ملف مورد مرتبطاً ببيانات هوية مشتركة وذمم مالية منفصلة.
                </span>
              </div>
            </label>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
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

// ============================================================================
// 2. FLOATING QUICK CREATE HOTEL MODAL (z-[60])
// ============================================================================
interface QuickCreateHotelModalProps {
  open: boolean;
  snapshot: IrmDatabaseSnapshot;
  onClose: () => void;
  onCreated: (hotel: Hotel) => void;
}

export const QuickCreateHotelModal: React.FC<QuickCreateHotelModalProps> = ({
  open,
  snapshot,
  onClose,
  onCreated,
}) => {
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [city, setCity] = useState('مكة المكرمة');
  const [stars, setStars] = useState(5);
  const [phone, setPhone] = useState('+966 12 ');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setNameAr('');
      setNameEn('');
      setCity('مكة المكرمة');
      setStars(5);
      setPhone('+966 12 ');
    }
  }, [open]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    const trimmed = nameAr.trim();
    if (!trimmed) return;
    if (snapshot.hotels.some((h) => h.nameAr.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('يوجد فندق مسجل بنفس الاسم مسبقاً.');
      return;
    }
    setSaving(true);
    try {
      const created = await irmRepository.saveHotel({
        code: `HTL-${snapshot.hotels.length + 10}`,
        nameAr: trimmed,
        nameEn: nameEn.trim() || trimmed,
        city,
        country: city.includes('مكة') || city.includes('المدينة') ? 'المملكة العربية السعودية' : 'المملكة المغربية',
        district: 'المنطقة المركزية',
        stars: Number(stars) || 5,
        address: city,
        geoLocation: '',
        phone,
        email: 'info@hotel-irm.pro',
        website: 'www.hotel-irm.pro',
        defaultCheckInTime: '16:00',
        defaultCheckOutTime: '12:00',
        facilities: ['إفطار', 'واي فاي', 'استقبال 24 ساعة'],
        notes: '',
        roomTypes: [
          {
            id: `RM-DBL-${Date.now()}`,
            hotelId: '',
            code: 'DBL',
            nameAr: 'غرفة مزدوجة ديلوكس (Double)',
            nameEn: 'Deluxe Double Room',
            occupancy: 2,
            extraBedAllowed: false,
            defaultMealPlan: 'BB - شامل الإفطار',
          },
          {
            id: `RM-TRP-${Date.now() + 1}`,
            hotelId: '',
            code: 'TRP',
            nameAr: 'غرفة ثلاثية (Triple)',
            nameEn: 'Triple Room',
            occupancy: 3,
            extraBedAllowed: true,
            defaultMealPlan: 'BB - شامل الإفطار',
          },
        ],
        supplierIds: [snapshot.suppliers[0]?.id ?? 'SUP-01'],
        isActive: true,
      });
      onCreated(created);
      toastBus.show(`تمت إضافة الفندق «${created.nameAr}» واختياره تلقائياً`, 'success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0F1D3A]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overscroll-contain p-4 sm:p-5 border-2 border-[#C9A84C]/60 shadow-2xl space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0F1D3A] flex items-center justify-center">
              <HotelIcon className="w-4 h-4 text-[#C9A84C]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">إضافة فندق جديد سريعاً</h3>
              <p className="text-[11px] text-slate-500">نافذة طائرة — لن تُغلق النموذج الحالي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">اسم الفندق بالعربية</label>
            <input
              type="text"
              required
              autoFocus
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: فندق بولمان زمزم مكة"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">الاسم بالإنجليزية (اختياري)</label>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="Pullman Zamzam Makkah"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">النجوم</label>
              <input
                type="number"
                min={1}
                max={5}
                value={stars}
                onChange={(e) => setStars(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الهاتف</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
              />
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ الفندق واختياره'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// 3. FLOATING QUICK CREATE SUPPLIER MODAL (z-[60])
// ============================================================================
interface QuickCreateSupplierModalProps {
  open: boolean;
  snapshot: IrmDatabaseSnapshot;
  onClose: () => void;
  onCreated: (supplier: Supplier) => void;
}

export const QuickCreateSupplierModal: React.FC<QuickCreateSupplierModalProps> = ({
  open,
  snapshot,
  onClose,
  onCreated,
}) => {
  const [tradeName, setTradeName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setTradeName('');
      setContactPerson('');
      setCountry('');
      setCity('');
      setPhone('');
      setEmail('');
      setPaymentTerms('');
    }
  }, [open]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    const trimmed = tradeName.trim();
    if (!trimmed) return;
    if (snapshot.suppliers.some((s) => s.tradeName.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('يوجد مورد مسجل بنفس الاسم التجاري مسبقاً.');
      return;
    }
    setSaving(true);
    try {
      const created = await irmRepository.saveSupplier({
        code: '',
        tradeName: trimmed,
        legalName: trimmed,
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: '',
        country: country.trim(),
        city: city.trim(),
        defaultCurrency: currency,
        paymentTerms: paymentTerms.trim(),
        cancellationPolicy: '',
        requestMethod: 'WHATSAPP_EMAIL',
        notes: '',
        hotelIds: [],
        isActive: true,
      });
      onCreated(created);
      toastBus.show(`تمت إضافة المورد «${created.tradeName}» واختياره تلقائياً`, 'success');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المورد.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0F1D3A]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto overscroll-contain p-4 sm:p-5 border-2 border-[#C9A84C]/60 shadow-2xl space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#6E1423] flex items-center justify-center">
              <Building2 className="w-4 h-4 text-[#C9A84C]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">إضافة مورد فندقي سريعاً</h3>
              <p className="text-[11px] text-slate-500">نافذة طائرة — لن تُغلق النموذج الحالي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">الاسم التجاري للمورد</label>
            <input
              type="text"
              required
              autoFocus
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              placeholder="مثال: شركة المقام للضيافة والتوريد"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="مثال: المملكة المغربية"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة المعتمدة</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
              >
                <option value="SAR">SAR — الريال السعودي</option>
                <option value="MAD">MAD — الدرهم المغربي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="مثال: مكة المكرمة"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الشخص المسؤول</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="اسم مسؤول المبيعات"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الهاتف / واتساب</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+966 5..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="supply@domain.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">شروط الدفع</label>
            <input
              type="text"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              placeholder="مثال: دفعة 50% عند التوقيع والباقي قبل الدخول"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ المورد واختياره'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// 4. FLOATING IN-PLACE RECORD PAYMENT MODAL FOR A RESERVATION (z-[60])
// Allows recording a customer collection or supplier payment directly from
// Reservations, Supplier Requests, or Operations without navigating to Finance!
// ============================================================================
interface QuickRecordPaymentModalProps {
  open: boolean;
  snapshot: IrmDatabaseSnapshot;
  reservation: CustomerReservation | null;
  defaultDirection?: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
  overrideSupplierId?: string;
  overrideSupplierAmount?: number;
  overrideCurrency?: CurrencyCode;
  onClose: () => void;
  onPrintReceipt?: (payment: import('../types/irm').Payment) => void;
}

export const QuickRecordPaymentModal: React.FC<QuickRecordPaymentModalProps> = ({
  open,
  snapshot,
  reservation,
  defaultDirection = 'INBOUND_FROM_CUSTOMER',
  overrideSupplierId,
  overrideSupplierAmount,
  overrideCurrency,
  onClose,
  onPrintReceipt,
}) => {
  const [direction, setDirection] = useState<'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER'>(defaultDirection);
  const [amount, setAmount] = useState<number>(0);
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [accountId, setAccountId] = useState<string>('ACC-BANK-SAR');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [notes, setNotes] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [result, setResult] = useState<TransactionResult | null>(null);
  const [busy, setBusy] = useState(false);

  const pickAccount = (cur: CurrencyCode) => {
    const found = snapshot.financialAccounts.find((a) => a.currency === cur);
    return found?.id ?? (cur === 'SAR' ? 'ACC-BANK-SAR' : 'ACC-BANK-MAD');
  };

  useEffect(() => {
    if (!open || !reservation) return;
    const cur = overrideCurrency ?? reservation.currency;
    setDirection(defaultDirection);
    setCurrency(cur);
    setAccountId(pickAccount(cur));
    setMethod('BANK_TRANSFER');
    setResult(null);
    setIdempotencyKey(`IDEM-QPAY-${reservation.id}-${Date.now()}`);
    if (defaultDirection === 'INBOUND_FROM_CUSTOMER') {
      const due = reservation.remainingBalance > 0 ? reservation.remainingBalance : reservation.totalSellAmount;
      setAmount(due);
      setNotes(`تحصيل فوري للحجز ${reservation.reservationNumber} — ${reservation.leadGuestName}`);
    } else {
      const cost = overrideSupplierAmount ?? (reservation.actualSupplyCost ?? reservation.totalSupplyCost);
      setAmount(cost);
      setNotes(`سداد للمورد عن الحجز ${reservation.reservationNumber}`);
    }
  }, [open, reservation?.id, defaultDirection, overrideSupplierAmount, overrideCurrency]);

  useEscapeClose(open, onClose);

  if (!open || !reservation) return null;

  const customer = snapshot.customers.find((c) => c.id === reservation.customerId);
  const contractSupplierId = reservation.contractId
    ? snapshot.contracts.find((c) => c.id === reservation.contractId)?.supplierId
    : undefined;
  const effectiveSupplierId = overrideSupplierId ?? reservation.supplierId ?? contractSupplierId;
  const supplier = snapshot.suppliers.find((s) => s.id === effectiveSupplierId);
  const selectedAccount = snapshot.financialAccounts.find((a) => a.id === accountId);
  const numericAmount = Number(amount) || 0;
  const projectedRemaining =
    direction === 'INBOUND_FROM_CUSTOMER'
      ? Math.max(0, reservation.remainingBalance - numericAmount)
      : reservation.remainingBalance;
  const projectedAccountBalance = selectedAccount
    ? direction === 'INBOUND_FROM_CUSTOMER'
      ? selectedAccount.currentBalance + numericAmount
      : selectedAccount.currentBalance - numericAmount
    : null;

  const handleDirectionSwitch = (nextDir: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER') => {
    setDirection(nextDir);
    setResult(null);
    setIdempotencyKey(`IDEM-QPAY-${reservation.id}-${Date.now()}`);
    if (nextDir === 'INBOUND_FROM_CUSTOMER') {
      const due = reservation.remainingBalance > 0 ? reservation.remainingBalance : reservation.totalSellAmount;
      setAmount(due);
      setNotes(`تحصيل فوري للحجز ${reservation.reservationNumber} — ${reservation.leadGuestName}`);
    } else {
      const cost = overrideSupplierAmount ?? (reservation.actualSupplyCost ?? reservation.totalSupplyCost);
      setAmount(cost);
      setNotes(`سداد للمورد عن الحجز ${reservation.reservationNumber}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const partyId = direction === 'INBOUND_FROM_CUSTOMER' ? reservation.customerId : effectiveSupplierId;
    if (!partyId || Number(amount) <= 0) return;

    setBusy(true);
    try {
      const acc = snapshot.financialAccounts.find((a) => a.id === accountId);
      const res = await irmRepository.recordPayment({
        direction,
        partyId,
        reservationId: reservation.id,
        amount: Number(amount),
        currency,
        method,
        financialAccountId: accountId,
        notes,
        idempotencyKey,
        expectedAccountVersion: acc?.version,
      });
      setResult(res);
      if (res.success) {
        toastBus.show(
          `تم تقييد الدفعة (${formatMoney(Number(amount), currency)}) وتحديث الرصيد بنجاح`,
          'success'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="quick-payment-modal"
      className="fixed inset-0 z-[60] bg-[#0F1D3A]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto overscroll-contain p-4 sm:p-5 border-2 border-[#C9A84C]/60 shadow-2xl space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0D684E] flex items-center justify-center">
              <Wallet className="w-4 h-4 text-[#FAF8F5]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">
                تقييد دفعة مالية مباشرة — {reservation.reservationNumber}
              </h3>
              <p className="text-[11px] text-slate-500">
                نافذة طائرة مرتبطة مباشرة بالخزينة وكشف الحساب دون مغادرة شاشة العمل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Reservation Quick Financial Strip */}
        <div className="grid grid-cols-3 gap-2 bg-[#FAF8F5] p-3 rounded-xl border border-slate-200 text-xs font-mono tabular-nums">
          <div>
            <span className="font-sans text-[11px] text-slate-500 block">إجمالي الحجز</span>
            <span className="font-bold text-[#0F1D3A]">
              {formatMoney(reservation.totalSellAmount, reservation.currency)}
            </span>
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 block">المسدد سابقاً</span>
            <span className="font-bold text-[#0D684E]">
              {formatMoney(reservation.paidAmount, reservation.currency)}
            </span>
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 block">المتبقي على العميل</span>
            <span className="font-bold text-[#6E1423]">
              {formatMoney(reservation.remainingBalance, reservation.currency)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {/* Direction Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1EFEA] rounded-xl">
            <button
              type="button"
              onClick={() => handleDirectionSwitch('INBOUND_FROM_CUSTOMER')}
              className={`py-2 rounded-lg font-bold cursor-pointer ${
                direction === 'INBOUND_FROM_CUSTOMER' ? 'bg-[#0D684E] text-white' : 'text-slate-700'
              }`}
            >
              تحصيل من العميل ({customer?.fullName ?? 'العميل'})
            </button>
            <button
              type="button"
              onClick={() => handleDirectionSwitch('OUTBOUND_TO_SUPPLIER')}
              className={`py-2 rounded-lg font-bold cursor-pointer ${
                direction === 'OUTBOUND_TO_SUPPLIER' ? 'bg-[#6E1423] text-white' : 'text-slate-700'
              }`}
            >
              سداد للمورد ({supplier?.tradeName ?? 'المورد'})
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">المبلغ ({currency})</label>
                {direction === 'INBOUND_FROM_CUSTOMER' && reservation.remainingBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(reservation.remainingBalance)}
                    className="text-[10px] font-bold text-[#0D684E] hover:underline cursor-pointer"
                  >
                    كامل المتبقي
                  </button>
                )}
              </div>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة</label>
              <select
                value={currency}
                onChange={(e) => {
                  const nextCur = e.target.value as CurrencyCode;
                  setCurrency(nextCur);
                  setAccountId(pickAccount(nextCur));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
              >
                <option value="SAR">SAR — الريال السعودي</option>
                <option value="MAD">MAD — الدرهم المغربي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الحساب المالي (بنك / صندوق)</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {snapshot.financialAccounts
                  .filter((a) => a.currency === currency)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nameAr} ({formatMoney(a.currentBalance, a.currency)})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">طريقة الدفع</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="BANK_TRANSFER">حوالة بنكية (Bank Transfer)</option>
                <option value="CASH">نقداً في الصندوق (Cash)</option>
                <option value="DEPOSIT">إيداع مصرفي (Deposit)</option>
                <option value="CARD">بطاقة إلكترونية (Card)</option>
                <option value="CHEQUE">شيك مصرفي (Cheque)</option>
              </select>
            </div>
          </div>

          {/* Live Financial Impact Preview */}
          {!result?.success && numericAmount > 0 && (
            <div className="grid grid-cols-2 gap-2 px-3 py-2 rounded-xl bg-emerald-50/50 border border-emerald-200/80 text-[11px]">
              <div>
                <span className="text-slate-600 block">
                  {direction === 'INBOUND_FROM_CUSTOMER'
                    ? 'المتبقي على العميل بعد الدفعة:'
                    : 'صافي الدفعة للمورد:'}
                </span>
                <span className="font-mono font-bold text-[#0F1D3A]">
                  {direction === 'INBOUND_FROM_CUSTOMER'
                    ? formatMoney(projectedRemaining, reservation.currency)
                    : formatMoney(numericAmount, currency)}
                </span>
              </div>
              {selectedAccount && projectedAccountBalance !== null && (
                <div>
                  <span className="text-slate-600 block">
                    رصيد «{selectedAccount.nameAr}» بعد العملية:
                  </span>
                  <span className="font-mono font-bold text-[#0D684E]">
                    {formatMoney(projectedAccountBalance, selectedAccount.currency)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">البيان / رقم الحوالة البنكية</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: حوالة مصرف الراجحي / دفعة نقدية..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          {result && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                result.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {result.success && <CheckCircle2 className="w-4 h-4 text-[#0D684E] shrink-0 mt-0.5" />}
              <div className="space-y-0.5">
                <div>{result.messageAr}</div>
                {result.success && (
                  <div className="text-[11px] font-normal text-emerald-800">
                    تم تحديث رصيد الحجز وكشف الحساب والصندوق/البنك تلقائياً دون مغادرة شاشة الحجز.
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              {result?.success ? 'تم — العودة للحجز' : 'إغلاق'}
            </button>
            {!result?.success ? (
              <button
                type="submit"
                disabled={busy}
                data-testid="quick-payment-submit-btn"
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'جاري التقييد...' : 'اعتماد وتقييد الدفعة الآن'}
              </button>
            ) : (
              <>
                {result.data && onPrintReceipt && (
                  <button
                    type="button"
                    onClick={() => onPrintReceipt(result.data as import('../types/irm').Payment)}
                    className="px-4 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white font-semibold cursor-pointer"
                  >
                    طباعة السند المالي
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setIdempotencyKey(`IDEM-QPAY-${reservation.id}-${Date.now()}`);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0D684E] text-white font-semibold cursor-pointer"
                >
                  تقييد دفعة إضافية
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
