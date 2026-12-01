import React, { useEffect, useState } from 'react';
import { Printer, X, FileSpreadsheet, Globe } from 'lucide-react';
import type { BusinessProfile, DocumentTemplate } from '../types/irm';
import { formatDate } from '../utils/formatDate';
import { ExportColumn, exportToExcelSpreadsheet } from '../services/exportService';
import { toastBus } from '../utils/irmUiHelpers';

export type PrintDocumentLanguage = 'ar' | 'en' | 'fr';

export interface PrintableTaxBreakdownLine {
  label: string;
  labelEn?: string;
  labelFr?: string;
  categoryAr: string;
  categoryEn?: string;
  categoryFr?: string;
  treatmentAr: string;
  treatmentEn?: string;
  treatmentFr?: string;
  amount: string;
}

export interface PrintableDocumentPayload {
  titleAr: string;
  titleEn?: string;
  titleFr?: string;
  subtitleAr?: string;
  subtitleEn?: string;
  subtitleFr?: string;
  referenceCode: string;
  issueDate: string;
  template: DocumentTemplate;
  metaPairs: Array<{ label: string; labelEn?: string; labelFr?: string; value: string }>;
  columns: Array<ExportColumn & { headerEn?: string; headerFr?: string }>;
  rows: Array<Record<string, string | number>>;
  summaryPairs?: Array<{ label: string; labelEn?: string; labelFr?: string; value: string }>;
  taxBreakdownLines?: PrintableTaxBreakdownLine[];
  taxSummaryNote?: { ar: string; en: string; fr: string };
}

interface PrintableDocumentModalProps {
  payload: PrintableDocumentPayload | null;
  businessProfile: BusinessProfile;
  onClose: () => void;
}

const COMMON_LABEL_TRANSLATIONS: Record<string, { en: string; fr: string }> = {
  'رقم الفاتورة': { en: 'Invoice Number', fr: 'Numéro de facture' },
  'العميل / الوكالة': { en: 'Customer / Agency', fr: 'Client / Agence' },
  'المورد': { en: 'Supplier', fr: 'Fournisseur' },
  'تاريخ الإصدار': { en: 'Issue Date', fr: "Date d'émission" },
  'تاريخ الاستحقاق': { en: 'Due Date', fr: "Date d'échéance" },
  'شرط السداد': { en: 'Payment Terms', fr: 'Conditions de paiement' },
  'الحالة': { en: 'Status', fr: 'Statut' },
  'رقم المرجع': { en: 'Reference No.', fr: 'N° de référence' },
  'مرجع الفاتورة الأصلية': { en: 'Original Invoice Ref.', fr: 'Réf. facture originale' },
  'البيان': { en: 'Description', fr: 'Désignation' },
  'الكمية': { en: 'Qty', fr: 'Qté' },
  'سعر الوحدة': { en: 'Unit Price', fr: 'Prix unitaire' },
  'الضريبة': { en: 'Tax / Fees', fr: 'Taxes / Frais' },
  'الخصم': { en: 'Discount', fr: 'Remise' },
  'الإجمالي': { en: 'Total', fr: 'Total' },
  'صافي الخدمة التجارية': { en: 'Net Commercial Service', fr: 'Service commercial net' },
  'صافي التكلفة قبل الضريبة': { en: 'Net Supply Cost (Excl. Tax)', fr: 'Coût net HT' },
  'الخصم الممنوح': { en: 'Discount Granted', fr: 'Remise accordée' },
  'الوعاء الخاضع للضريبة': { en: 'Taxable Base', fr: 'Base imposable' },
  'رسوم خدمة الوسيط': { en: 'Broker Service Fee', fr: 'Frais de service courtier' },
  'ضريبة المخرجات': { en: 'Output Tax', fr: 'Taxe collectée' },
  'الضرائب والرسوم العابرة': { en: 'Pass-Through Taxes & Fees', fr: 'Taxes & frais de passage' },
  'ضريبة المدخلات القابلة للاسترداد': { en: 'Recoverable Input Tax', fr: 'TVA déductible' },
  'ضريبة المدخلات غير القابلة للاسترداد': { en: 'Non-Recoverable Input Tax', fr: 'Taxe non récupérable' },
  'الإجمالي الصافي': { en: 'Grand Total', fr: 'Total TTC' },
  'إجمالي مستحق المورد': { en: 'Total Supplier Payable', fr: 'Total dû fournisseur' },
  'المدفوع': { en: 'Cash Paid', fr: 'Payé' },
  'التسويات غير النقدية': { en: 'Non-Cash Settlements', fr: 'Règlements non monétaires' },
  'المتبقي المستحق': { en: 'Balance Due', fr: 'Solde restant dû' },
};

const CHROME_COPY: Record<
  PrintDocumentLanguage,
  {
    badgeOfficial: string;
    phone: string;
    email: string;
    website: string;
    taxId: string;
    refNo: string;
    issueDate: string;
    taxBreakdownHeading: string;
    taxLineCol: string;
    taxCatCol: string;
    taxTreatmentCol: string;
    taxAmountCol: string;
    stampBadge: string;
    stampFooter: string;
  }
> = {
  ar: {
    badgeOfficial: 'IRM Pro — Maroc | المستند الرسمي المعتمد',
    phone: 'هاتف',
    email: 'بريد',
    website: 'موقع',
    taxId: 'الرقم الضريبي',
    refNo: 'رقم المرجع',
    issueDate: 'تاريخ الإصدار',
    taxBreakdownHeading: 'التفصيل الضريبي والرسوم المعتمدة (Tax & Fee Breakdown)',
    taxLineCol: 'البند الضريبي / الرسم',
    taxCatCol: 'التصنيف',
    taxTreatmentCol: 'المعالجة',
    taxAmountCol: 'المبلغ',
    stampBadge: 'ختم معتمد',
    stampFooter: 'التوقيع والختم الرسمي المعتمد — IRM Pro',
  },
  en: {
    badgeOfficial: 'IRM Pro — Maroc | Official Approved Document',
    phone: 'Phone',
    email: 'Email',
    website: 'Web',
    taxId: 'Tax ID',
    refNo: 'Reference No.',
    issueDate: 'Issue Date',
    taxBreakdownHeading: 'Tax & Fee Breakdown',
    taxLineCol: 'Tax / Fee Item',
    taxCatCol: 'Classification',
    taxTreatmentCol: 'Treatment',
    taxAmountCol: 'Amount',
    stampBadge: 'Approved Stamp',
    stampFooter: 'Authorized Signature & Official Stamp — IRM Pro',
  },
  fr: {
    badgeOfficial: 'IRM Pro — Maroc | Document Officiel Approuvé',
    phone: 'Tél.',
    email: 'Email',
    website: 'Site',
    taxId: 'Identifiant fiscal',
    refNo: 'Référence',
    issueDate: "Date d'émission",
    taxBreakdownHeading: 'Détail des taxes et frais',
    taxLineCol: 'Taxe / Frais',
    taxCatCol: 'Classification',
    taxTreatmentCol: 'Traitement',
    taxAmountCol: 'Montant',
    stampBadge: 'Cachet officiel',
    stampFooter: 'Signature et cachet officiel — IRM Pro',
  },
};

export const PrintableDocumentModal: React.FC<PrintableDocumentModalProps> = ({
  payload,
  businessProfile,
  onClose,
}) => {
  const [docLang, setDocLang] = useState<PrintDocumentLanguage>('ar');

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payload, onClose]);

  if (!payload) return null;
  const { visibility } = payload.template;
  const isRtl = docLang === 'ar';
  const copy = CHROME_COPY[docLang];

  const translateLabel = (
    arLabel: string,
    explicitEn?: string,
    explicitFr?: string
  ): string => {
    if (docLang === 'ar') return arLabel;
    if (docLang === 'en') {
      return explicitEn || COMMON_LABEL_TRANSLATIONS[arLabel]?.en || arLabel;
    }
    return explicitFr || COMMON_LABEL_TRANSLATIONS[arLabel]?.fr || arLabel;
  };

  const activeTitle =
    docLang === 'en'
      ? payload.titleEn || payload.titleAr
      : docLang === 'fr'
        ? payload.titleFr || payload.titleAr
        : payload.titleAr;

  const activeSubtitle =
    docLang === 'en'
      ? payload.subtitleEn || payload.subtitleAr
      : docLang === 'fr'
        ? payload.subtitleFr || payload.subtitleAr
        : payload.subtitleAr;

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    exportToExcelSpreadsheet({
      fileName: `${payload.referenceCode}_${payload.issueDate}`,
      sheetName: payload.referenceCode,
      titleAr: activeTitle,
      subtitleAr: activeSubtitle,
      columns: payload.columns,
      rows: payload.rows,
      businessProfile,
      template: payload.template,
    });
    toastBus.show('تم تصدير المستند إلى ملف Excel بنجاح', 'success');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={payload.titleAr}
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-2 sm:p-6 overflow-y-auto backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-[#130D24] rounded-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col border border-[#E2E0D8] shadow-2xl overflow-hidden my-auto overscroll-contain">
        {/* Top Control Bar (hidden on print) */}
        <div
          data-testid="printable-modal-control-bar"
          className="bg-[#0F1D3A] text-[#FAF8F5] px-4 sm:px-5 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-[#C9A84C]/30 shrink-0"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-bold flex items-center gap-2 truncate">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C9A84C] inline-block shrink-0"></span>
              <span className="truncate">{activeTitle}</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-[#C9A84C] truncate">
              معاينة المستند الرسمي وفق إعدادات ظهور الهوية المهنية ({payload.template.titleAr}) — IRM Pro Maroc
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Document Language Switcher (AR RTL / EN LTR / FR LTR) */}
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 p-1 text-[11px] font-bold"
              role="group"
              aria-label="لغة المستند للطباعة"
            >
              <Globe className="w-3.5 h-3.5 text-[#C9A84C] mx-1" />
              {(
                [
                  { id: 'ar', label: 'العربية (RTL)' },
                  { id: 'en', label: 'English (LTR)' },
                  { id: 'fr', label: 'Français (LTR)' },
                ] as const
              ).map((langOpt) => (
                <button
                  key={langOpt.id}
                  type="button"
                  data-testid={`print-lang-${langOpt.id}`}
                  onClick={() => setDocLang(langOpt.id)}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                    docLang === langOpt.id
                      ? 'bg-[#C9A84C] text-[#130D24]'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {langOpt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 sm:px-3.5 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 sm:px-3.5 py-2 rounded-lg bg-[#C9A84C] hover:bg-amber-500 text-[#130D24] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المعاينة"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Canvas */}
        <div
          id="irm-printable-document"
          dir={isRtl ? 'rtl' : 'ltr'}
          data-doc-lang={docLang}
          className="p-4 sm:p-8 space-y-6 bg-white text-[#130D24] relative flex-1 overflow-y-auto overscroll-contain"
        >
          {/* Brand Wide Banner Header Image as subtle background watermark */}
          {visibility.showBrandHeaderBanner && (
            <div className="w-full h-16 sm:h-20 rounded-xl overflow-hidden border border-[#130D24]/15 shadow-sm bg-[#130D24] relative flex items-center justify-center">
              <img
                src="/Images/App_Header_Banner.jpg"
                alt="IRM Pro Brand Header"
                className="w-full h-full object-cover opacity-25 mix-blend-luminosity filter contrast-125"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#130D24]/90 via-[#130D24]/70 to-[#130D24]/90 pointer-events-none" />
              <div className="absolute inset-0 flex items-center justify-center px-4">
                <span className="text-xs font-bold tracking-widest text-[#C9A84C]/90 uppercase">
                  {copy.badgeOfficial}
                </span>
              </div>
            </div>
          )}

          {/* Header with Dynamic Professional Identity Visibility */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#130D24] pb-5">
            <div className="flex items-center gap-4">
              {!visibility.showLogo && (
                <div className="w-14 h-14 rounded-xl bg-[#130D24] text-[#C9A84C] flex items-center justify-center font-bold text-xl border-2 border-[#C9A84C] overflow-hidden shadow">
                  <img src="/Images/Icon_Watermark.jpg" alt="Logo" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="space-y-1">
                {visibility.showTradeName && (
                  <h1 className="text-base sm:text-lg font-bold text-[#130D24]">
                    {docLang === 'ar'
                      ? businessProfile.tradeNameAr
                      : businessProfile.tradeNameEn || businessProfile.tradeNameAr}
                  </h1>
                )}
                {visibility.showPersonalName && businessProfile.professionalName && (
                  <p className="text-xs font-semibold text-[#6E1423]">
                    {businessProfile.professionalName}
                  </p>
                )}
                {visibility.showAddress && businessProfile.address && (
                  <p className="text-xs text-slate-600">{businessProfile.address}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono">
                  {visibility.showPhone && businessProfile.phone && (
                    <span>
                      {copy.phone}: {businessProfile.phone}
                    </span>
                  )}
                  {visibility.showEmail && businessProfile.email && (
                    <span>
                      {copy.email}: {businessProfile.email}
                    </span>
                  )}
                  {visibility.showWebsite && businessProfile.website && (
                    <span>
                      {copy.website}: {businessProfile.website}
                    </span>
                  )}
                  {visibility.showTaxNumber && businessProfile.taxNumber && (
                    <span className="text-[#06B6D4] font-bold">
                      {copy.taxId}: {businessProfile.taxNumber}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`${
                isRtl ? 'text-left' : 'text-right'
              } font-mono space-y-1 bg-[#FAF8F5] px-4 py-3 rounded-xl border border-[#E2E0D8] shadow-sm`}
            >
              <div className="text-xs font-sans font-bold text-[#6E1423]">{activeTitle}</div>
              <div className="text-xs text-slate-700">
                {copy.refNo}: <span className="font-bold text-[#130D24]">{payload.referenceCode}</span>
              </div>
              <div className="text-xs text-slate-700">
                {copy.issueDate}:{' '}
                <span className="font-bold text-[#130D24]">{formatDate(payload.issueDate)}</span>
              </div>
            </div>
          </div>

          {payload.template.customHeaderNote && (
            <div className="rounded-lg bg-[#FAF8F5] border border-[#C9A84C]/30 px-4 py-2.5 text-xs font-medium text-slate-700 border-s-4 border-s-[#C9A84C]">
              {payload.template.customHeaderNote}
            </div>
          )}

          {/* Metadata Grid */}
          {payload.metaPairs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF8F5] p-4 rounded-xl border border-[#E2E0D8]">
              {payload.metaPairs.map((item, idx) => (
                <div key={idx}>
                  <div className="text-[11px] text-slate-500">
                    {translateLabel(item.label, item.labelEn, item.labelFr)}
                  </div>
                  <div className="text-xs font-bold text-[#130D24] mt-0.5 tabular-nums">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Main Data Table */}
          <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl shadow-sm">
            <table className={`w-full ${isRtl ? 'text-right' : 'text-left'} text-xs`}>
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  {payload.columns.map((col) => (
                    <th key={col.key} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                      {translateLabel(col.headerAr, col.headerEn, col.headerFr)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {payload.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {payload.columns.map((col) => (
                      <td key={col.key} className="px-3.5 py-2.5 tabular-nums text-slate-800">
                        {String(row[col.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Structured Tax & Fee Breakdown Table (when provided) */}
          {payload.taxBreakdownLines && payload.taxBreakdownLines.length > 0 && (
            <div className="space-y-2" data-testid="printable-tax-breakdown-section">
              <h3 className="text-xs font-bold text-[#0F1D3A]">{copy.taxBreakdownHeading}</h3>
              <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
                <table className={`w-full ${isRtl ? 'text-right' : 'text-left'} text-xs`}>
                  <thead className="bg-[#FAF8F5] text-slate-700 border-b border-[#E2E0D8]">
                    <tr>
                      <th className="px-3 py-2 font-bold">{copy.taxLineCol}</th>
                      <th className="px-3 py-2 font-bold">{copy.taxCatCol}</th>
                      <th className="px-3 py-2 font-bold">{copy.taxTreatmentCol}</th>
                      <th className="px-3 py-2 font-bold">{copy.taxAmountCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {payload.taxBreakdownLines.map((line, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-semibold text-[#130D24]">
                          {docLang === 'en'
                            ? line.labelEn || line.label
                            : docLang === 'fr'
                              ? line.labelFr || line.label
                              : line.label}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {docLang === 'en'
                            ? line.categoryEn || line.categoryAr
                            : docLang === 'fr'
                              ? line.categoryFr || line.categoryAr
                              : line.categoryAr}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {docLang === 'en'
                            ? line.treatmentEn || line.treatmentAr
                            : docLang === 'fr'
                              ? line.treatmentFr || line.treatmentAr
                              : line.treatmentAr}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold tabular-nums text-[#0F1D3A]">
                          {line.amount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {payload.taxSummaryNote && (
                <p className="text-[11px] text-slate-500">
                  {payload.taxSummaryNote[docLang]}
                </p>
              )}
            </div>
          )}

          {/* Summary Totals & Stamp */}
          <div className="flex flex-wrap items-end justify-between gap-6 pt-3">
            {payload.summaryPairs && payload.summaryPairs.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#FAF8F5] p-4 rounded-xl border border-[#E2E0D8]">
                {payload.summaryPairs.map((sp, i) => (
                  <div key={i}>
                    <div className="text-[11px] text-slate-500">
                      {translateLabel(sp.label, sp.labelEn, sp.labelFr)}
                    </div>
                    <div className="text-sm font-bold text-[#130D24] font-mono tabular-nums">
                      {sp.value}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div />
            )}

            {visibility.showStampAndSignature && (
              <div className="border border-dashed border-[#130D24]/40 rounded-xl px-6 py-4 text-center bg-[#FAF8F5]/50 relative">
                <div className="absolute -top-3 start-4 bg-[#C9A84C] text-[#130D24] text-[10px] font-bold px-2 py-0.5 rounded shadow">
                  {copy.stampBadge}
                </div>
                <p className="text-xs font-bold text-[#130D24] mt-1">
                  {businessProfile.stampSignatureText}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">{copy.stampFooter}</p>
              </div>
            )}
          </div>

          {visibility.showFooterNotes && payload.template.customFooterNote && (
            <div className="border-t border-[#E2E0D8] pt-3 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6E1423]"></span>
              <span>{payload.template.customFooterNote}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
