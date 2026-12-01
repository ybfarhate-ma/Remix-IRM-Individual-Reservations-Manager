import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Unlink,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type {
  Attachment,
  AttachmentCategory,
  AttachmentEntityType,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  ATTACHMENT_LIMITS,
  defaultCategoryForEntityPure,
  formatFileSizePure,
  getAttachmentCategoryLabelArPure,
  getAttachmentEntityLabelArPure,
  getNormalizedAttachmentLinksPure,
  isAttachmentLinkedToEntityPure,
  SUPPORTED_ATTACHMENT_TYPES,
} from '../services/documentAttachmentEngine';
import { formatDate } from '../utils/formatDate';
import { toastBus, UnifiedModal } from '../utils/irmUiHelpers';
import { triggerBlobDownload } from '../services/exportService';

const ALL_ENTITY_TYPES: AttachmentEntityType[] = [
  'RESERVATION',
  'CONTRACT',
  'CUSTOMER',
  'SUPPLIER',
  'HOTEL',
  'CUSTOMER_INVOICE',
  'SUPPLIER_INVOICE',
  'PAYMENT',
  'EXPENSE',
  'SALES_QUOTATION',
  'SUPPLIER_REQUEST',
];

const ALL_CATEGORIES: AttachmentCategory[] = [
  'BOOKING_CONFIRMATION',
  'SUPPLIER_CONTRACT',
  'INVOICE',
  'PAYMENT_PROOF',
  'RECEIPT',
  'STATEMENT',
  'CUSTOMER_DOC',
  'SUPPLIER_DOC',
  'HOTEL_DOC',
  'EXPENSE_RECEIPT',
  'QUOTATION_DOC',
  'INVENTORY_REPORT',
  'GENERAL',
];

export interface EntityAttachmentsPanelProps {
  snapshot: IrmDatabaseSnapshot;
  /** When provided, scopes the panel to a single business record */
  entityType?: AttachmentEntityType;
  entityId?: string;
  referenceCode?: string;
  entityDisplayName?: string;
  compact?: boolean;
  titleAr?: string;
  onJumpToEntity?: (entityType: AttachmentEntityType, entityId: string) => void;
}

export const EntityAttachmentsPanel: React.FC<EntityAttachmentsPanelProps> = ({
  snapshot,
  entityType,
  entityId,
  referenceCode,
  entityDisplayName,
  compact = false,
  titleAr,
  onJumpToEntity,
}) => {
  const isScoped = Boolean(entityType && entityId);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [entityTypeFilter, setEntityTypeFilter] = useState<'ALL' | AttachmentEntityType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTargetEntityType, setImportTargetEntityType] = useState<AttachmentEntityType>(
    entityType || 'RESERVATION'
  );
  const [importTargetEntityId, setImportTargetEntityId] = useState<string>(entityId || '');
  const [importFile, setImportFile] = useState<{
    name: string;
    mimeType: string;
    bytes: Uint8Array;
  } | null>(null);
  const [importDisplayTitle, setImportDisplayTitle] = useState('');
  const [importDescription, setImportDescription] = useState('');
  const [importTagsInput, setImportTagsInput] = useState('');
  const [importCategory, setImportCategory] = useState<AttachmentCategory>(
    entityType ? defaultCategoryForEntityPure(entityType) : 'GENERAL'
  );
  const [importRetentionProtected, setImportRetentionProtected] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Link Existing Modal State
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedExistingAttId, setSelectedExistingAttId] = useState('');
  const [linkTargetEntityType, setLinkTargetEntityType] = useState<AttachmentEntityType>(
    entityType || 'RESERVATION'
  );
  const [linkTargetEntityId, setLinkTargetEntityId] = useState<string>(entityId || '');

  // Preview Modal State
  const [previewTarget, setPreviewTarget] = useState<Attachment | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(null);
  const [previewShaVerified, setPreviewShaVerified] = useState<boolean>(false);

  // Edit Metadata Modal State
  const [editTarget, setEditTarget] = useState<Attachment | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTagsInput, setEditTagsInput] = useState('');
  const [editCategory, setEditCategory] = useState<AttachmentCategory>('GENERAL');
  const [editRetention, setEditRetention] = useState(false);

  // Unlink Confirmation Modal State
  const [unlinkTarget, setUnlinkTarget] = useState<{
    attachment: Attachment;
    entityType: AttachmentEntityType;
    entityId: string;
    referenceCode?: string;
  } | null>(null);

  // Physical Delete Modal State (Admin-only, controlled)
  const [deleteTarget, setDeleteTarget] = useState<Attachment | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  // Permissions for active user
  const canView = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('VIEW', entityType).allowed,
    [snapshot.activeUserId, snapshot.roles, entityType]
  );
  const canImport = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('IMPORT', entityType).allowed,
    [snapshot.activeUserId, snapshot.roles, entityType]
  );
  const canDownload = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('DOWNLOAD', entityType).allowed,
    [snapshot.activeUserId, snapshot.roles, entityType]
  );
  const canEditMeta = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('EDIT_METADATA', entityType).allowed,
    [snapshot.activeUserId, snapshot.roles, entityType]
  );
  const canUnlink = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('UNLINK', entityType).allowed,
    [snapshot.activeUserId, snapshot.roles, entityType]
  );
  const canPhysicalDelete = useMemo(
    () => irmRepository.canCurrentUserPerformAttachmentAction('PHYSICAL_DELETE').allowed,
    [snapshot.activeUserId, snapshot.roles]
  );

  // Cleanup preview Blob URL whenever modal closes or changes
  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  // Entity options for Global Import or Cross-Entity Linking
  const getEntityOptions = (et: AttachmentEntityType): Array<{ id: string; label: string; refCode: string }> => {
    switch (et) {
      case 'CUSTOMER':
        return snapshot.customers.map((c) => ({ id: c.id, label: `${c.code} — ${c.fullName}`, refCode: c.code }));
      case 'SUPPLIER':
        return snapshot.suppliers.map((s) => ({ id: s.id, label: `${s.code} — ${s.tradeName}`, refCode: s.code }));
      case 'HOTEL':
        return snapshot.hotels.map((h) => ({ id: h.id, label: `${h.code} — ${h.nameAr}`, refCode: h.code }));
      case 'CONTRACT':
        return snapshot.contracts.map((c) => ({ id: c.id, label: `${c.contractNumber}`, refCode: c.contractNumber }));
      case 'RESERVATION':
        return snapshot.reservations.map((r) => ({
          id: r.id,
          label: `${r.reservationNumber} — ${r.leadGuestName}`,
          refCode: r.reservationNumber,
        }));
      case 'CUSTOMER_INVOICE':
        return (snapshot.customerInvoices || []).map((i) => ({
          id: i.id,
          label: `${i.invoiceNumber} — ${i.customerName}`,
          refCode: i.invoiceNumber,
        }));
      case 'SUPPLIER_INVOICE':
        return (snapshot.supplierInvoices || []).map((i) => ({
          id: i.id,
          label: `${i.invoiceNumber} — ${i.supplierName}`,
          refCode: i.invoiceNumber,
        }));
      case 'PAYMENT':
        return snapshot.payments.map((p) => ({
          id: p.id,
          label: `${p.referenceNumber} — ${p.partyName}`,
          refCode: p.referenceNumber,
        }));
      case 'EXPENSE':
        return (snapshot.expenses || []).map((e) => ({
          id: e.id,
          label: `${e.referenceNumber} — ${e.description}`,
          refCode: e.referenceNumber,
        }));
      case 'SALES_QUOTATION':
        return (snapshot.salesQuotations || []).map((q) => ({
          id: q.id,
          label: `${q.quotationNumber} — ${q.customerName}`,
          refCode: q.quotationNumber,
        }));
      case 'SUPPLIER_REQUEST':
        return snapshot.supplierRequests.map((sr) => ({
          id: sr.id,
          label: `${sr.requestNumber}`,
          refCode: sr.requestNumber,
        }));
      default:
        return [];
    }
  };

  // Base accessible attachments
  const accessibleAttachments = useMemo(() => {
    if (isScoped && entityType && entityId) {
      return irmRepository.getAttachmentsForEntity(entityType, entityId);
    }
    return irmRepository.getAllAccessibleAttachments();
  }, [snapshot.attachments, snapshot.activeUserId, snapshot.roles, isScoped, entityType, entityId]);

  const filteredAttachments = useMemo(() => {
    return accessibleAttachments.filter((att) => {
      if (statusFilter === 'ACTIVE' && att.status === 'ARCHIVED') return false;
      if (statusFilter === 'ARCHIVED' && att.status !== 'ARCHIVED') return false;
      if (typeFilter !== 'ALL') {
        const ext = (att.fileExtension || att.fileName.split('.').pop() || '').toLowerCase();
        if (typeFilter === 'IMAGE' && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return false;
        if (typeFilter === 'OFFICE' && !['docx', 'xlsx'].includes(ext)) return false;
        if (typeFilter === 'PDF' && ext !== 'pdf') return false;
        if (typeFilter === 'TXT' && ext !== 'txt') return false;
      }
      if (!isScoped && entityTypeFilter !== 'ALL') {
        const links = getNormalizedAttachmentLinksPure(att);
        if (!links.some((l) => l.entityType === entityTypeFilter)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const linksText = getNormalizedAttachmentLinksPure(att)
          .map((l) => `${l.referenceCode || ''} ${l.entityId}`)
          .join(' ')
          .toLowerCase();
        const tagsText = (att.tags || []).join(' ').toLowerCase();
        const hay = `${att.displayFileName || att.title} ${att.originalFileName || att.fileName} ${att.description || ''} ${att.contentPreview || ''} ${att.referenceCode} ${tagsText} ${linksText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accessibleAttachments, statusFilter, typeFilter, entityTypeFilter, searchQuery, isScoped]);

  // Existing attachments available to link to this entity
  const linkableExistingAttachments = useMemo(() => {
    if (!isScoped || !entityType || !entityId) return [];
    return irmRepository
      .getAllAccessibleAttachments()
      .filter((att) => !isAttachmentLinkedToEntityPure(att, entityType, entityId));
  }, [snapshot.attachments, isScoped, entityType, entityId]);

  const openImportDialog = () => {
    const targetType = entityType || 'RESERVATION';
    const opts = getEntityOptions(targetType);
    setImportTargetEntityType(targetType);
    setImportTargetEntityId(entityId || opts[0]?.id || '');
    setImportFile(null);
    setImportDisplayTitle('');
    setImportDescription('');
    setImportTagsInput('');
    setImportCategory(defaultCategoryForEntityPure(targetType));
    setImportRetentionProtected(
      targetType === 'CUSTOMER_INVOICE' ||
        targetType === 'SUPPLIER_INVOICE' ||
        targetType === 'PAYMENT' ||
        targetType === 'CONTRACT'
    );
    setImportError(null);
    setShowImportModal(true);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setImportFile(null);
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      setImportFile({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        bytes,
      });
      if (!importDisplayTitle.trim()) {
        setImportDisplayTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch {
      setImportError('تعذر قراءة الملف المختار محلياً.');
    }
  };

  const handleSubmitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    if (!importFile) {
      setImportError('يرجى اختيار ملف أولاً للاستيراد المحلي.');
      return;
    }
    const targetType = isScoped && entityType ? entityType : importTargetEntityType;
    const targetId = isScoped && entityId ? entityId : importTargetEntityId;
    if (!targetId) {
      setImportError('يرجى تحديد السجل التجاري المرتبط بهذا المستند.');
      return;
    }

    setImporting(true);
    try {
      const opts = getEntityOptions(targetType);
      const refCodeResolved =
        (isScoped ? referenceCode : undefined) ||
        opts.find((o) => o.id === targetId)?.refCode ||
        targetId;

      const tags = importTagsInput
        .split(/[,،]/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await irmRepository.importAttachment({
        originalFileName: importFile.name,
        displayFileName: importDisplayTitle.trim() || undefined,
        declaredMimeType: importFile.mimeType,
        bytes: importFile.bytes,
        linkedEntityType: targetType,
        linkedEntityId: targetId,
        referenceCode: refCodeResolved,
        category: importCategory,
        description: importDescription.trim(),
        tags,
        retentionProtected: importRetentionProtected,
      });

      if (!res.success) {
        setImportError(res.messageAr);
        return;
      }

      setShowImportModal(false);
      setImportFile(null);
      setFeedbackBanner({
        kind: res.duplicateDetected ? 'warning' : 'success',
        text: res.messageAr,
      });
      toastBus.show(res.messageAr, res.duplicateDetected ? 'warning' : 'success');
    } finally {
      setImporting(false);
    }
  };

  const handleOpenPreview = async (att: Attachment) => {
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewTextContent(null);
    setPreviewError(null);
    setPreviewShaVerified(false);
    setPreviewTarget(att);
    setPreviewLoading(true);

    try {
      const outcome = await irmRepository.downloadAttachment(att.id);
      if (!outcome.success || !outcome.bytes) {
        setPreviewError(outcome.messageAr);
        return;
      }
      setPreviewShaVerified(Boolean(outcome.sha256Verified));

      const ext = (att.fileExtension || att.fileName.split('.').pop() || '').toLowerCase();
      const mime = outcome.mimeType || att.mimeType;

      if (mime.startsWith('text/') || ext === 'txt') {
        const text = new TextDecoder('utf-8').decode(outcome.bytes);
        setPreviewTextContent(text);
      } else if (mime.startsWith('image/') || mime === 'application/pdf') {
        const safeCopy = new Uint8Array(outcome.bytes.byteLength);
        safeCopy.set(outcome.bytes);
        const blob = new Blob([safeCopy], { type: mime });
        const url = URL.createObjectURL(blob);
        setPreviewBlobUrl(url);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadOriginal = async (att: Attachment) => {
    const outcome = await irmRepository.downloadAttachment(att.id, { recordAudit: true });
    if (!outcome.success || !outcome.bytes) {
      setFeedbackBanner({ kind: 'error', text: outcome.messageAr });
      toastBus.show(outcome.messageAr, 'warning');
      return;
    }
    const safeCopy = new Uint8Array(outcome.bytes.byteLength);
    safeCopy.set(outcome.bytes);
    const blob = new Blob([safeCopy], { type: outcome.mimeType || 'application/octet-stream' });
    triggerBlobDownload(blob, outcome.fileName || att.originalFileName || att.fileName);
    toastBus.show(`تم تنزيل «${outcome.fileName || att.fileName}» بعد التحقق من البصمة الرقمية`, 'success');
  };

  const openEditModal = (att: Attachment) => {
    setEditTarget(att);
    setEditTitle(att.displayFileName || att.title);
    setEditDescription(att.description || '');
    setEditTagsInput((att.tags || []).join(', '));
    setEditCategory(att.category);
    setEditRetention(Boolean(att.retentionProtected));
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const tags = editTagsInput
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await irmRepository.updateAttachmentMetadata({
      attachmentId: editTarget.id,
      displayFileName: editTitle,
      description: editDescription,
      tags,
      category: editCategory,
      retentionProtected: editRetention,
    });
    if (!res.success) {
      setFeedbackBanner({ kind: 'error', text: res.messageAr });
      toastBus.show(res.messageAr, 'warning');
      return;
    }
    setEditTarget(null);
    setFeedbackBanner({ kind: 'success', text: res.messageAr });
    toastBus.show(res.messageAr, 'success');
  };

  const handleConfirmLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExistingAttId) return;
    const tType = isScoped && entityType ? entityType : linkTargetEntityType;
    const tId = isScoped && entityId ? entityId : linkTargetEntityId;
    if (!tId) return;
    const opts = getEntityOptions(tType);
    const refCodeResolved =
      (isScoped ? referenceCode : undefined) || opts.find((o) => o.id === tId)?.refCode || tId;

    const res = await irmRepository.linkAttachmentToEntity({
      attachmentId: selectedExistingAttId,
      entityType: tType,
      entityId: tId,
      referenceCode: refCodeResolved,
    });
    if (!res.success) {
      setFeedbackBanner({ kind: 'error', text: res.messageAr });
      toastBus.show(res.messageAr, 'warning');
      return;
    }
    setShowLinkModal(false);
    setFeedbackBanner({ kind: 'success', text: res.messageAr });
    toastBus.show(res.messageAr, 'success');
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget) return;
    const res = await irmRepository.unlinkAttachmentFromEntity({
      attachmentId: unlinkTarget.attachment.id,
      entityType: unlinkTarget.entityType,
      entityId: unlinkTarget.entityId,
      reason: `فك ارتباط من واجهة ${getAttachmentEntityLabelArPure(unlinkTarget.entityType)}`,
    });
    setUnlinkTarget(null);
    if (!res.success) {
      setFeedbackBanner({ kind: 'error', text: res.messageAr });
      toastBus.show(res.messageAr, 'warning');
      return;
    }
    setFeedbackBanner({ kind: 'success', text: res.messageAr });
    toastBus.show(res.messageAr, 'success');
  };

  const handleConfirmPhysicalDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    const res = await irmRepository.physicallyDeleteAttachment({
      attachmentId: deleteTarget.id,
      reason: deleteReason,
    });
    if (!res.success) {
      setFeedbackBanner({ kind: 'error', text: res.messageAr });
      toastBus.show(res.messageAr, 'warning');
      return;
    }
    setDeleteTarget(null);
    setDeleteReason('');
    setFeedbackBanner({ kind: 'success', text: res.messageAr });
    toastBus.show(res.messageAr, 'success');
  };

  const renderFileIcon = (att: Attachment) => {
    const ext = (att.fileExtension || att.fileName.split('.').pop() || '').toLowerCase();
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return <ImageIcon className="w-4 h-4 text-emerald-700 shrink-0" />;
    }
    if (ext === 'xlsx') {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-800 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-[#6E1423] shrink-0" />;
  };

  if (!canView) {
    return (
      <div
        data-testid={isScoped ? `attachments-panel-${entityType}-${entityId}` : 'attachments-panel-global'}
        className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2"
      >
        <Lock className="w-4 h-4 shrink-0" />
        <span>لا تملك صلاحية عرض المرفقات لهذا السجل وفق قواعد الصلاحيات (RBAC).</span>
      </div>
    );
  }

  const panelTestId = isScoped
    ? `attachments-panel-${entityType}-${entityId}`
    : 'attachments-panel-global';

  return (
    <div
      data-testid={panelTestId}
      className={`bg-white rounded-xl border border-slate-200 ${compact ? 'p-3.5 space-y-3' : 'p-4 space-y-4'}`}
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-[#6E1423] shrink-0" />
            <h4 className="text-xs sm:text-sm font-bold text-[#0F1D3A] truncate">
              {titleAr ||
                (isScoped
                  ? `المرفقات والوثائق المحلية (${accessibleAttachments.length})`
                  : `أرشيف الوثائق والمرفقات الموحّد (${accessibleAttachments.length})`)}
            </h4>
            {entityDisplayName && (
              <span className="text-[11px] text-slate-500 truncate hidden sm:inline">
                — {entityDisplayName}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            تخزين ثنائي محلي آمن (SHA-256) · الصيغ المدعومة: PDF, JPG, PNG, WebP, DOCX, XLSX, TXT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canImport && isScoped && linkableExistingAttachments.length > 0 && (
            <button
              type="button"
              data-testid={`link-existing-attachment-btn-${entityType}`}
              onClick={() => {
                setSelectedExistingAttId(linkableExistingAttachments[0]?.id || '');
                setShowLinkModal(true);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#6E1423]" />
              <span>ربط مستند قائم</span>
            </button>
          )}
          {canImport && (
            <button
              type="button"
              data-testid={isScoped ? `import-attachment-btn-${entityType}` : 'import-attachment-btn-global'}
              onClick={openImportDialog}
              className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-[#530E1A] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>استيراد مرفق محلي</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          data-testid="attachment-feedback-banner"
          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedbackBanner.kind === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : feedbackBanner.kind === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="font-semibold">{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] underline shrink-0 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            data-testid={isScoped ? `attachment-search-${entityType}` : 'attachment-search-global'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالعنوان، اسم الملف، الوسم، أو المرجع..."
            className="w-full rounded-lg border border-slate-300 pr-8 pl-2.5 py-1.5 text-xs"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
        >
          <option value="ALL">جميع الصيغ</option>
          <option value="PDF">PDF</option>
          <option value="IMAGE">صور (JPG/PNG/WebP)</option>
          <option value="OFFICE">مستندات Office (DOCX/XLSX)</option>
          <option value="TXT">نصوص (TXT)</option>
        </select>

        {!isScoped && (
          <select
            data-testid="attachment-entity-filter-global"
            value={entityTypeFilter}
            onChange={(e) => setEntityTypeFilter(e.target.value as 'ALL' | AttachmentEntityType)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="ALL">جميع الكيانات التجارية</option>
            {ALL_ENTITY_TYPES.map((et) => (
              <option key={et} value={et}>
                {getAttachmentEntityLabelArPure(et)}
              </option>
            ))}
          </select>
        )}

        {!isScoped && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'ARCHIVED')}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="ALL">النشطة والمؤرشفة</option>
            <option value="ACTIVE">مرتبطة نشطة</option>
            <option value="ARCHIVED">مؤرشفة (غير مرتبطة)</option>
          </select>
        )}
      </div>

      {/* Attachment List */}
      {filteredAttachments.length === 0 ? (
        <div className="p-5 rounded-lg bg-[#FAF8F5] border border-dashed border-slate-300 text-center text-xs text-slate-500">
          لا توجد مرفقات مطابقة حالياً. يمكنك استيراد ملف PDF أو صورة أو مستند Office محلياً دون إلزامية على سير العمل.
        </div>
      ) : (
        <div className="space-y-2" data-testid={isScoped ? `attachment-list-${entityType}` : 'attachment-list-global'}>
          {filteredAttachments.map((att) => {
            const links = getNormalizedAttachmentLinksPure(att);
            const ext = (att.fileExtension || att.fileName.split('.').pop() || 'file').toUpperCase();
            return (
              <div
                key={att.id}
                data-testid={`attachment-item-${att.id}`}
                className="p-3 rounded-lg border border-slate-200 hover:border-[#C9A84C]/60 bg-[#FAF8F5]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {renderFileIcon(att)}
                    <span className="font-bold text-xs text-[#0F1D3A] truncate">
                      {att.displayFileName || att.title}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                      {ext}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600">
                      {getAttachmentCategoryLabelArPure(att.category)}
                    </span>
                    {att.hasBinaryContent && att.sha256Hash && (
                      <span
                        title={`SHA-256: ${att.sha256Hash}`}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-mono text-emerald-800"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>{att.sha256Hash.slice(0, 8)}</span>
                      </span>
                    )}
                    {att.retentionProtected && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                        <Lock className="w-3 h-3" />
                        <span>محمي للتدقيق</span>
                      </span>
                    )}
                    {att.status === 'ARCHIVED' && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 text-[10px] font-bold text-slate-700">
                        غير مرتبط (مؤرشف)
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="font-mono text-slate-600">{att.originalFileName || att.fileName}</span>
                    <span className="font-mono">{formatFileSizePure(att.sizeBytes)}</span>
                    <span className="font-mono">{formatDate(att.uploadedAt)}</span>
                    <span>بواسطة: {att.uploadedBy}</span>
                  </div>

                  {att.description && (
                    <p className="text-[11px] text-slate-600 line-clamp-2">{att.description}</p>
                  )}

                  {/* Tags & Related Records */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {(att.tags || []).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0F1D3A]/5 text-[#0F1D3A] text-[10px] font-semibold"
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {tag}
                      </span>
                    ))}
                    {links.map((lk) => (
                      <button
                        key={`${lk.entityType}::${lk.entityId}`}
                        type="button"
                        onClick={() => onJumpToEntity?.(lk.entityType, lk.entityId)}
                        className="px-1.5 py-0.5 rounded bg-[#6E1423]/10 text-[#6E1423] text-[10px] font-bold font-mono cursor-pointer hover:bg-[#6E1423]/20"
                      >
                        {getAttachmentEntityLabelArPure(lk.entityType)}: {lk.referenceCode || lk.entityId}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid={`preview-attachment-btn-${att.id}`}
                    onClick={() => handleOpenPreview(att)}
                    className="px-2 py-1 rounded-lg bg-[#0F1D3A] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-[#C9A84C]" />
                    <span>معاينة</span>
                  </button>

                  {canDownload && (
                    <button
                      type="button"
                      data-testid={`download-attachment-btn-${att.id}`}
                      onClick={() => handleDownloadOriginal(att)}
                      className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>تنزيل</span>
                    </button>
                  )}

                  {canEditMeta && (
                    <button
                      type="button"
                      data-testid={`edit-attachment-btn-${att.id}`}
                      onClick={() => openEditModal(att)}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>تعديل</span>
                    </button>
                  )}

                  {canImport && !isScoped && (
                    <button
                      type="button"
                      data-testid={`link-more-attachment-btn-${att.id}`}
                      onClick={() => {
                        setSelectedExistingAttId(att.id);
                        const opts = getEntityOptions(linkTargetEntityType);
                        setLinkTargetEntityId(opts[0]?.id || '');
                        setShowLinkModal(true);
                      }}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>ربط بسجل</span>
                    </button>
                  )}

                  {canUnlink && isScoped && entityType && entityId && (
                    <button
                      type="button"
                      data-testid={`unlink-attachment-btn-${att.id}`}
                      onClick={() =>
                        setUnlinkTarget({
                          attachment: att,
                          entityType,
                          entityId,
                          referenceCode,
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>فك الارتباط</span>
                    </button>
                  )}

                  {canUnlink && !isScoped && links.length > 0 && (
                    <button
                      type="button"
                      data-testid={`unlink-attachment-btn-${att.id}`}
                      onClick={() =>
                        setUnlinkTarget({
                          attachment: att,
                          entityType: links[0].entityType,
                          entityId: links[0].entityId,
                          referenceCode: links[0].referenceCode,
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>فك ارتباط</span>
                    </button>
                  )}

                  {canPhysicalDelete && links.length === 0 && !att.retentionProtected && (
                    <button
                      type="button"
                      data-testid={`delete-attachment-btn-${att.id}`}
                      onClick={() => {
                        setDeleteTarget(att);
                        setDeleteReason('');
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>حذف فعلي</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== MODAL 1: IMPORT ATTACHMENT ==================== */}
      <UnifiedModal
        open={showImportModal}
        title="استيراد مرفق ومستند محلي آمن"
        subtitle={`الحد الأقصى الافتراضي: ${(ATTACHMENT_LIMITS.DEFAULT_MAX_FILE_SIZE_BYTES / (1024 * 1024)).toFixed(0)} MB — تحقق ثنائي كامل (Magic Bytes + SHA-256)`}
        onClose={() => setShowImportModal(false)}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="command34-import-attachment-form"
              disabled={importing || !importFile}
              data-testid="confirm-import-attachment-btn"
              className="px-4 py-2 rounded-lg bg-[#6E1423] hover:bg-[#530E1A] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {importing ? 'جارٍ التحقق والحفظ المحلي...' : 'حفظ واستيراد المستند محلياً'}
            </button>
          </div>
        }
      >
        <form id="command34-import-attachment-form" onSubmit={handleSubmitImport} className="space-y-3 text-xs">
          {importError && (
            <div
              data-testid="import-attachment-error"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {!isScoped && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">نوع السجل المرتبط *</label>
                <select
                  data-testid="import-entity-type-select"
                  value={importTargetEntityType}
                  onChange={(e) => {
                    const nextType = e.target.value as AttachmentEntityType;
                    setImportTargetEntityType(nextType);
                    const opts = getEntityOptions(nextType);
                    setImportTargetEntityId(opts[0]?.id || '');
                    setImportCategory(defaultCategoryForEntityPure(nextType));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {ALL_ENTITY_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {getAttachmentEntityLabelArPure(et)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">السجل المستهدف *</label>
                <select
                  data-testid="import-entity-id-select"
                  value={importTargetEntityId}
                  onChange={(e) => setImportTargetEntityId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {getEntityOptions(importTargetEntityType).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">اختيار الملف من الجهاز *</label>
            <input
              type="file"
              data-testid="import-attachment-file-input"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.txt"
              onChange={handleFileInputChange}
              className="w-full rounded-lg border border-slate-300 p-2 text-xs bg-[#FAF8F5]"
            />
            {importFile && (
              <div className="mt-1.5 text-[11px] text-emerald-800 font-semibold font-mono">
                ✓ {importFile.name} — {formatFileSizePure(importFile.bytes.byteLength)} ({importFile.mimeType})
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">عنوان العرض (قابل للتعديل لاحقاً)</label>
              <input
                type="text"
                data-testid="import-attachment-title-input"
                value={importDisplayTitle}
                onChange={(e) => setImportDisplayTitle(e.target.value)}
                placeholder="مثال: نسخة جواز السفر / إيصال التحويل"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تصنيف المستند</label>
              <select
                value={importCategory}
                onChange={(e) => setImportCategory(e.target.value as AttachmentCategory)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getAttachmentCategoryLabelArPure(cat)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">الوصف والملاحظات (اختياري)</label>
            <textarea
              rows={2}
              data-testid="import-attachment-desc-input"
              value={importDescription}
              onChange={(e) => setImportDescription(e.target.value)}
              placeholder="ملاحظة توثيقية مختصرة حول محتوى المستند..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">الوسوم / Tags (افصل بينها بفاصلة)</label>
            <input
              type="text"
              data-testid="import-attachment-tags-input"
              value={importTagsInput}
              onChange={(e) => setImportTagsInput(e.target.value)}
              placeholder="مثال: تحويل بنكي, موسم الحج, معتمد"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={importRetentionProtected}
              onChange={(e) => setImportRetentionProtected(e.target.checked)}
            />
            <span className="font-semibold text-amber-900">
              حماية المستند بسياسة الاحتفاظ القانوني والتدقيق (يمنع الحذف الفعلي)
            </span>
          </label>
        </form>
      </UnifiedModal>

      {/* ==================== MODAL 2: LINK EXISTING ATTACHMENT ==================== */}
      <UnifiedModal
        open={showLinkModal}
        title="ربط مستند محفوظ مسبقاً (دون تكرار الملف الثنائي)"
        subtitle="يحافظ النظام على ملف ثنائي واحد مشترك في التخزين المحلي مع استقلالية الروابط."
        onClose={() => setShowLinkModal(false)}
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLinkModal(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="command34-link-existing-form"
              data-testid="confirm-link-existing-btn"
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
            >
              تأكيد الربط الآمن
            </button>
          </div>
        }
      >
        <form id="command34-link-existing-form" onSubmit={handleConfirmLink} className="space-y-3 text-xs">
          {isScoped ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">اختر المستند المحفوظ مسبقاً *</label>
              <select
                data-testid="link-existing-select"
                value={selectedExistingAttId}
                onChange={(e) => setSelectedExistingAttId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                {linkableExistingAttachments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayFileName || a.title} ({a.originalFileName || a.fileName})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">نوع الكيان المستهدف *</label>
                <select
                  value={linkTargetEntityType}
                  onChange={(e) => {
                    const nextType = e.target.value as AttachmentEntityType;
                    setLinkTargetEntityType(nextType);
                    const opts = getEntityOptions(nextType);
                    setLinkTargetEntityId(opts[0]?.id || '');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {ALL_ENTITY_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {getAttachmentEntityLabelArPure(et)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">السجل المستهدف *</label>
                <select
                  value={linkTargetEntityId}
                  onChange={(e) => setLinkTargetEntityId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {getEntityOptions(linkTargetEntityType).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </form>
      </UnifiedModal>

      {/* ==================== MODAL 3: SAFE IN-APP PREVIEW ==================== */}
      <UnifiedModal
        open={Boolean(previewTarget)}
        title={previewTarget?.displayFileName || previewTarget?.title || 'معاينة المستند'}
        subtitle={
          previewTarget
            ? `${previewTarget.originalFileName || previewTarget.fileName} · ${formatFileSizePure(previewTarget.sizeBytes)} · ${formatDate(previewTarget.uploadedAt)}`
            : undefined
        }
        onClose={() => {
          if (previewBlobUrl) {
            URL.revokeObjectURL(previewBlobUrl);
            setPreviewBlobUrl(null);
          }
          setPreviewTarget(null);
        }}
        maxWidth="3xl"
        footer={
          previewTarget ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-mono text-slate-500">
                {previewTarget.sha256Hash ? `SHA-256: ${previewTarget.sha256Hash}` : 'سجل وصفي'}
              </div>
              <div className="flex items-center gap-2">
                {canDownload && (
                  <button
                    type="button"
                    onClick={() => handleDownloadOriginal(previewTarget)}
                    className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل الملف الأصلي</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (previewBlobUrl) {
                      URL.revokeObjectURL(previewBlobUrl);
                      setPreviewBlobUrl(null);
                    }
                    setPreviewTarget(null);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {previewTarget && (
          <div className="space-y-3 text-xs" data-testid="attachment-preview-modal-body">
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200">
              <span className="font-bold text-[#0F1D3A]">
                {getAttachmentCategoryLabelArPure(previewTarget.category)}
              </span>
              <span className="text-slate-400">·</span>
              <span>بواسطة: {previewTarget.uploadedBy}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono">{previewTarget.mimeType}</span>
              {previewShaVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>تم التحقق من SHA-256</span>
                </span>
              )}
            </div>

            {previewLoading ? (
              <div className="p-8 text-center text-slate-500">جارٍ التحقق من سلامة الملف وتحميل المعاينة...</div>
            ) : previewError ? (
              <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold">
                {previewError}
              </div>
            ) : previewTextContent !== null ? (
              <pre
                data-testid="attachment-text-preview"
                className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-auto max-h-[380px] whitespace-pre-wrap"
              >
                {previewTextContent}
              </pre>
            ) : previewBlobUrl && previewTarget.mimeType.startsWith('image/') ? (
              <div className="flex justify-center bg-slate-100 p-3 rounded-lg border border-slate-200">
                <img
                  src={previewBlobUrl}
                  alt={previewTarget.displayFileName || previewTarget.title}
                  data-testid="attachment-image-preview"
                  className="max-h-[420px] rounded object-contain"
                />
              </div>
            ) : previewBlobUrl && previewTarget.mimeType === 'application/pdf' ? (
              <iframe
                src={previewBlobUrl}
                title={previewTarget.displayFileName || previewTarget.title}
                data-testid="attachment-pdf-preview"
                className="w-full h-[420px] rounded-lg border border-slate-200 bg-white"
              />
            ) : (
              <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-2">
                <p className="font-bold text-[#0F1D3A]">
                  {SUPPORTED_ATTACHMENT_TYPES[
                    (previewTarget.fileExtension as keyof typeof SUPPORTED_ATTACHMENT_TYPES) || 'pdf'
                  ]?.labelAr || previewTarget.mimeType}
                </p>
                <p className="text-slate-600">
                  {previewTarget.description || previewTarget.contentPreview}
                </p>
                <p className="text-[11px] text-slate-500">
                  لحماية النظام، يتم فتح مستندات Office (DOCX/XLSX) عبر التنزيل الآمن للنسخة الأصلية دون تشغيل أي ماكرو داخل المتصفح.
                </p>
              </div>
            )}

            {/* Related Linked Records */}
            <div className="p-3 rounded-lg bg-white border border-slate-200">
              <div className="font-bold text-[#0F1D3A] mb-1.5">
                السجلات التجارية المرتبطة ({getNormalizedAttachmentLinksPure(previewTarget).length}):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {getNormalizedAttachmentLinksPure(previewTarget).length === 0 ? (
                  <span className="text-slate-400">غير مرتبط حالياً (محفوظ في الأرشيف).</span>
                ) : (
                  getNormalizedAttachmentLinksPure(previewTarget).map((lk) => (
                    <span
                      key={`${lk.entityType}::${lk.entityId}`}
                      className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-200 font-mono text-[11px] font-bold text-[#6E1423]"
                    >
                      {getAttachmentEntityLabelArPure(lk.entityType)} — {lk.referenceCode || lk.entityId}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* ==================== MODAL 4: EDIT METADATA ==================== */}
      <UnifiedModal
        open={Boolean(editTarget)}
        title="تعديل بيانات عرض المستند"
        subtitle="تعديل العنوان والوصف والوسوم دون تعديل اسم الملف الأصلي أو محتواه الثنائي."
        onClose={() => setEditTarget(null)}
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="command34-edit-meta-form"
              data-testid="confirm-edit-attachment-btn"
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
            >
              حفظ التعديلات
            </button>
          </div>
        }
      >
        {editTarget && (
          <form id="command34-edit-meta-form" onSubmit={handleSaveMetadata} className="space-y-3 text-xs">
            <div className="p-2 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-600">
              الملف الأصلي (ثابت): {editTarget.originalFileName || editTarget.fileName}
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">عنوان العرض *</label>
              <input
                type="text"
                required
                data-testid="edit-attachment-title-input"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">التصنيف</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as AttachmentCategory)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getAttachmentCategoryLabelArPure(cat)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الوصف</label>
              <textarea
                rows={2}
                data-testid="edit-attachment-desc-input"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الوسوم (مفصولة بفاصلة)</label>
              <input
                type="text"
                data-testid="edit-attachment-tags-input"
                value={editTagsInput}
                onChange={(e) => setEditTagsInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editRetention}
                onChange={(e) => setEditRetention(e.target.checked)}
              />
              <span className="font-semibold text-slate-700">حماية ضد الحذف الفعلي (سياسة الاحتفاظ القانوني)</span>
            </label>
          </form>
        )}
      </UnifiedModal>

      {/* ==================== MODAL 5: SAFE UNLINK CONFIRMATION ==================== */}
      <UnifiedModal
        open={Boolean(unlinkTarget)}
        title="تأكيد فك ارتباط المستند"
        subtitle="إجراء آمن: يزيل الارتباط عن هذا السجل فقط ولا يحذف الملف الفعلي."
        onClose={() => setUnlinkTarget(null)}
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setUnlinkTarget(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              تراجع
            </button>
            <button
              type="button"
              data-testid="confirm-unlink-attachment-btn"
              onClick={handleConfirmUnlink}
              className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
            >
              تأكيد فك الارتباط الآمن
            </button>
          </div>
        }
      >
        {unlinkTarget && (
          <div className="space-y-2 text-xs text-slate-700">
            <p>
              هل تريد فك ارتباط المستند{' '}
              <strong className="text-[#0F1D3A]">
                «{unlinkTarget.attachment.displayFileName || unlinkTarget.attachment.title}»
              </strong>{' '}
              عن ({getAttachmentEntityLabelArPure(unlinkTarget.entityType)}:{' '}
              <span className="font-mono">{unlinkTarget.referenceCode || unlinkTarget.entityId}</span>)؟
            </p>
            <p className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
              لن يتم حذف الملف الثنائي الفعلي أو التأثير على أي سجلات أخرى مرتبطة بهذا المستند.
            </p>
          </div>
        )}
      </UnifiedModal>

      {/* ==================== MODAL 6: CONTROLLED PHYSICAL DELETE ==================== */}
      <UnifiedModal
        open={Boolean(deleteTarget)}
        title="حذف فعلي مضبوط للمستند (صلاحية الإدارة)"
        subtitle="إجراء نهائي مسجل في سجل التدقيق — متاح فقط للملفات غير المرتبطة وغير المحمية قانونياً."
        onClose={() => setDeleteTarget(null)}
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="command34-physical-delete-form"
              data-testid="confirm-physical-delete-attachment-btn"
              disabled={deleteReason.trim().length < 3}
              className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              تأكيد الحذف الفعلي
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <form id="command34-physical-delete-form" onSubmit={handleConfirmPhysicalDelete} className="space-y-3 text-xs">
            <p className="text-rose-900 font-semibold">
              سيتم حذف السجل «{deleteTarget.displayFileName || deleteTarget.title}» وإزالة ملفه الثنائي إذا لم يعد مستخدماً من أي سجل آخر.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب الحذف الفعلي (إلزامي لسجل التدقيق) *</label>
              <input
                type="text"
                required
                minLength={3}
                data-testid="physical-delete-reason-input"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="مثال: ملف تجريبي مكرر غير مرتبط بأي معاملة"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </form>
        )}
      </UnifiedModal>
    </div>
  );
};
