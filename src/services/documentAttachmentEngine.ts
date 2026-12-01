import type {
  Attachment,
  AttachmentActionType,
  AttachmentCategory,
  AttachmentEntityLink,
  AttachmentEntityType,
  AttachmentValidationResult,
  SupportedAttachmentExtension,
} from '../types/irm';

/**
 * COMMAND 34 — P2-C: Pure Deterministic Document & Attachment Security, Validation & Linking Engine
 * Strictly Offline-First: zero network calls, zero external storage dependencies.
 */

export const ATTACHMENT_LIMITS = {
  DEFAULT_MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB sensible default
  HARD_MAX_FILE_SIZE_BYTES: 25 * 1024 * 1024, // 25 MB hard ceiling (matches BACKUP_LIMITS)
  MAX_DISPLAY_NAME_LENGTH: 180,
  MAX_DESCRIPTION_LENGTH: 1000,
  MAX_TAGS_COUNT: 20,
  MAX_TAG_LENGTH: 40,
};

export const SUPPORTED_ATTACHMENT_TYPES: Record<
  SupportedAttachmentExtension,
  {
    extension: SupportedAttachmentExtension;
    canonicalMimeType: string;
    acceptedMimeTypes: string[];
    labelAr: string;
    previewKind: 'PDF' | 'IMAGE' | 'TEXT' | 'OFFICE';
  }
> = {
  pdf: {
    extension: 'pdf',
    canonicalMimeType: 'application/pdf',
    acceptedMimeTypes: ['application/pdf'],
    labelAr: 'ملف PDF',
    previewKind: 'PDF',
  },
  jpg: {
    extension: 'jpg',
    canonicalMimeType: 'image/jpeg',
    acceptedMimeTypes: ['image/jpeg', 'image/jpg'],
    labelAr: 'صورة JPEG',
    previewKind: 'IMAGE',
  },
  jpeg: {
    extension: 'jpeg',
    canonicalMimeType: 'image/jpeg',
    acceptedMimeTypes: ['image/jpeg', 'image/jpg'],
    labelAr: 'صورة JPEG',
    previewKind: 'IMAGE',
  },
  png: {
    extension: 'png',
    canonicalMimeType: 'image/png',
    acceptedMimeTypes: ['image/png'],
    labelAr: 'صورة PNG',
    previewKind: 'IMAGE',
  },
  webp: {
    extension: 'webp',
    canonicalMimeType: 'image/webp',
    acceptedMimeTypes: ['image/webp'],
    labelAr: 'صورة WebP',
    previewKind: 'IMAGE',
  },
  docx: {
    extension: 'docx',
    canonicalMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptedMimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    labelAr: 'مستند Word (DOCX)',
    previewKind: 'OFFICE',
  },
  xlsx: {
    extension: 'xlsx',
    canonicalMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    acceptedMimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    labelAr: 'جدول بيانات Excel (XLSX)',
    previewKind: 'OFFICE',
  },
  txt: {
    extension: 'txt',
    canonicalMimeType: 'text/plain',
    acceptedMimeTypes: ['text/plain', 'text/plain;charset=utf-8'],
    labelAr: 'ملف نصي (TXT)',
    previewKind: 'TEXT',
  },
};

export const SUPPORTED_EXTENSIONS_LIST: SupportedAttachmentExtension[] = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'docx',
  'xlsx',
  'txt',
];

const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'bash',
  'ps1',
  'msi',
  'apk',
  'jar',
  'js',
  'mjs',
  'cjs',
  'ts',
  'vbs',
  'scr',
  'com',
  'pif',
  'html',
  'htm',
  'xhtml',
  'svg',
  'php',
  'py',
  'rb',
  'pl',
  'cgi',
  'hta',
  'reg',
  'lnk',
  'iso',
  'dmg',
  'app',
]);

/**
 * Strict path traversal & unsafe filename guard.
 * Rejects ../, ..\, absolute paths, drive letters, NUL bytes, and control characters.
 */
export function sanitizeAttachmentFileNamePure(rawFileName: string): {
  valid: boolean;
  errorCode?: 'PATH_TRAVERSAL_REJECTED' | 'INVALID_FILENAME';
  errorMessageAr?: string;
  sanitizedFileName?: string;
  extension?: string;
} {
  if (typeof rawFileName !== 'string' || !rawFileName.trim()) {
    return {
      valid: false,
      errorCode: 'INVALID_FILENAME',
      errorMessageAr: 'اسم الملف غير صالح أو فارغ.',
    };
  }

  // Reject NUL bytes or ASCII control chars (0x00 - 0x1F, 0x7F)
  if (/[\x00-\x1F\x7F]/.test(rawFileName)) {
    return {
      valid: false,
      errorCode: 'PATH_TRAVERSAL_REJECTED',
      errorMessageAr: 'تم رفض اسم الملف لاحتوائه على محارف تحكم غير آمنة.',
    };
  }

  const trimmed = rawFileName.trim();

  // Explicit path traversal / directory separator / Windows drive letter / URL-encoded traversal checks
  const lower = trimmed.toLowerCase();
  const hasTraversal =
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    /^[a-zA-Z]:/.test(trimmed) ||
    lower.includes('%2e%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c');

  if (hasTraversal) {
    return {
      valid: false,
      errorCode: 'PATH_TRAVERSAL_REJECTED',
      errorMessageAr:
        'تم رفض الملف لأسباب أمنية: اسم الملف يحتوي على مسار تنقل غير مسموح (Path Traversal Protection).',
    };
  }

  // Strip unsafe filesystem punctuation while preserving Arabic/Latin letters, digits, dots, dashes, underscores, spaces
  const safeName = trimmed
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!safeName || safeName === '.' || safeName.startsWith('.') || safeName.endsWith('.')) {
    return {
      valid: false,
      errorCode: 'INVALID_FILENAME',
      errorMessageAr: 'اسم الملف غير صالح بعد التنقية الأمنية.',
    };
  }

  const lastDotIdx = safeName.lastIndexOf('.');
  if (lastDotIdx <= 0 || lastDotIdx === safeName.length - 1) {
    return {
      valid: false,
      errorCode: 'INVALID_FILENAME',
      errorMessageAr: 'يجب أن يحتوي الملف على امتداد صريح ومعتمد.',
    };
  }

  const extension = safeName.slice(lastDotIdx + 1).toLowerCase();

  // Guard against double-extension executable tricks like "invoice.pdf.exe" or "report.exe.pdf"
  const parts = safeName.split('.');
  if (parts.length > 2) {
    for (let i = 1; i < parts.length; i += 1) {
      if (DANGEROUS_EXTENSIONS.has(parts[i].toLowerCase())) {
        return {
          valid: false,
          errorCode: 'PATH_TRAVERSAL_REJECTED',
          errorMessageAr: `تم رفض الملف لاحتوائه على امتداد تنفيذي أو مشبوه (${parts[i]}).`,
        };
      }
    }
  }

  return {
    valid: true,
    sanitizedFileName: safeName.slice(0, 200),
    extension,
  };
}

function startsWithBytes(bytes: Uint8Array, sig: number[]): boolean {
  if (bytes.length < sig.length) return false;
  for (let i = 0; i < sig.length; i += 1) {
    if (bytes[i] !== sig[i]) return false;
  }
  return true;
}

function asciiSlice(bytes: Uint8Array, maxBytes = 8192): string {
  const len = Math.min(bytes.length, maxBytes);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    const b = bytes[i];
    out += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ' ';
  }
  return out;
}

/**
 * Inspects actual raw binary file bytes (magic bytes & structural markers).
 * Explicitly detects and blocks executable / active script payloads regardless of extension.
 */
export function detectBinarySignaturePure(bytes: Uint8Array): {
  isExecutableOrSuspicious: boolean;
  suspiciousReasonAr?: string;
  detectedKind: 'PDF' | 'JPEG' | 'PNG' | 'WEBP' | 'DOCX' | 'XLSX' | 'ZIP_UNKNOWN' | 'TEXT' | 'UNKNOWN';
} {
  if (!bytes || bytes.length === 0) {
    return { isExecutableOrSuspicious: false, detectedKind: 'UNKNOWN' };
  }

  // 1. Executable Binary Signatures (PE/MZ, ELF, Mach-O, Java Class, Shebang)
  if (startsWithBytes(bytes, [0x4d, 0x5a])) {
    return {
      isExecutableOrSuspicious: true,
      suspiciousReasonAr: 'تم اكتشاف توقيع ملف تنفيذي Windows (PE/MZ) — غير مسموح باستيراد الملفات التنفيذية.',
      detectedKind: 'UNKNOWN',
    };
  }
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return {
      isExecutableOrSuspicious: true,
      suspiciousReasonAr: 'تم اكتشاف توقيع ملف تنفيذي Linux/Unix (ELF) — غير مسموح باستيراد الملفات التنفيذية.',
      detectedKind: 'UNKNOWN',
    };
  }
  if (
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return {
      isExecutableOrSuspicious: true,
      suspiciousReasonAr: 'تم اكتشاف توقيع ملف تنفيذي/ثنائي غير مسموح (Mach-O / Class).',
      detectedKind: 'UNKNOWN',
    };
  }
  if (startsWithBytes(bytes, [0x23, 0x21])) {
    // '#!' shell script
    return {
      isExecutableOrSuspicious: true,
      suspiciousReasonAr: 'تم اكتشاف ملف نص برمجي تنفيذي (Shebang #!) — غير مسموح.',
      detectedKind: 'UNKNOWN',
    };
  }

  // 2. PDF: "%PDF-"
  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { isExecutableOrSuspicious: false, detectedKind: 'PDF' };
  }

  // 3. JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { isExecutableOrSuspicious: false, detectedKind: 'JPEG' };
  }

  // 4. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { isExecutableOrSuspicious: false, detectedKind: 'PNG' };
  }

  // 5. WebP: "RIFF" + 4 bytes size + "WEBP"
  if (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { isExecutableOrSuspicious: false, detectedKind: 'WEBP' };
  }

  // 6. OOXML Office Documents (DOCX / XLSX): ZIP Local File Header PK\x03\x04 + internal OOXML directory entries
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const scanText = asciiSlice(bytes, Math.min(bytes.length, 65536));
    const hasWordMarker = scanText.includes('word/') || scanText.includes('word\\');
    const hasExcelMarker = scanText.includes('xl/') || scanText.includes('xl\\');
    const hasContentTypes = scanText.includes('[Content_Types].xml');

    if (hasWordMarker) {
      return { isExecutableOrSuspicious: false, detectedKind: 'DOCX' };
    }
    if (hasExcelMarker) {
      return { isExecutableOrSuspicious: false, detectedKind: 'XLSX' };
    }
    if (hasContentTypes) {
      // Valid OOXML container but unclear subtype — will cross-check against extension/MIME
      return { isExecutableOrSuspicious: false, detectedKind: 'ZIP_UNKNOWN' };
    }
    return { isExecutableOrSuspicious: false, detectedKind: 'ZIP_UNKNOWN' };
  }

  // 7. Active HTML / Script / SVG / PHP content check (prevent active content disguised as .txt or other)
  const headText = asciiSlice(bytes, 4096).trimStart().toLowerCase();
  if (
    headText.includes('<script') ||
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<?php') ||
    headText.startsWith('<svg') ||
    headText.includes('javascript:')
  ) {
    return {
      isExecutableOrSuspicious: true,
      suspiciousReasonAr:
        'تم اكتشاف محتوى نشط أو برمجي (HTML/Script/SVG/PHP) — يُمنع استيراد المحتوى النشط كمستند عادي.',
      detectedKind: 'UNKNOWN',
    };
  }

  // 8. Plain UTF-8 Text validation (no NUL bytes, no high ratio of binary control bytes)
  let nonTextControlBytes = 0;
  const checkLen = Math.min(bytes.length, 8192);
  for (let i = 0; i < checkLen; i += 1) {
    const b = bytes[i];
    if (b === 0x00) {
      return { isExecutableOrSuspicious: false, detectedKind: 'UNKNOWN' };
    }
    if (b < 0x09 || (b > 0x0d && b < 0x20)) {
      nonTextControlBytes += 1;
    }
  }
  if (nonTextControlBytes === 0) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { isExecutableOrSuspicious: false, detectedKind: 'TEXT' };
    } catch {
      return { isExecutableOrSuspicious: false, detectedKind: 'UNKNOWN' };
    }
  }

  return { isExecutableOrSuspicious: false, detectedKind: 'UNKNOWN' };
}

/**
 * Full security & format validation for any imported attachment.
 * Never trusts filename extensions alone: validates filename safety, size limits,
 * allowlisted extensions, declared MIME type, and actual binary magic-byte signature.
 */
export function validateAttachmentFilePure(params: {
  originalFileName: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  maxFileSizeBytes?: number;
}): AttachmentValidationResult {
  const { originalFileName, declaredMimeType, bytes } = params;

  // 1. Path traversal & filename safety check
  const nameCheck = sanitizeAttachmentFileNamePure(originalFileName);
  if (!nameCheck.valid || !nameCheck.sanitizedFileName || !nameCheck.extension) {
    return {
      valid: false,
      errorCode: nameCheck.errorCode || 'INVALID_FILENAME',
      errorMessageAr: nameCheck.errorMessageAr || 'اسم الملف غير صالح.',
    };
  }

  const ext = nameCheck.extension;
  if (DANGEROUS_EXTENSIONS.has(ext) || !(ext in SUPPORTED_ATTACHMENT_TYPES)) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_EXTENSION',
      errorMessageAr: `صيغة الملف (.${ext}) غير مدعومة أو غير مسموح بها. الصيغ المعتمدة فقط: PDF, JPG/JPEG, PNG, WebP, DOCX, XLSX, TXT.`,
    };
  }

  const allowedExt = ext as SupportedAttachmentExtension;
  const spec = SUPPORTED_ATTACHMENT_TYPES[allowedExt];

  // 2. Empty file & size limit enforcement
  if (!bytes || !(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      errorMessageAr: 'الملف فارغ (0 بايت) — لا يمكن استيراد ملفات فارغة.',
    };
  }

  const effectiveLimit = Math.min(
    ATTACHMENT_LIMITS.HARD_MAX_FILE_SIZE_BYTES,
    Math.max(1024, params.maxFileSizeBytes ?? ATTACHMENT_LIMITS.DEFAULT_MAX_FILE_SIZE_BYTES)
  );
  if (bytes.byteLength > effectiveLimit) {
    const maxMb = (effectiveLimit / (1024 * 1024)).toFixed(1);
    const actualMb = (bytes.byteLength / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessageAr: `حجم الملف (${actualMb} MB) يتجاوز الحد الأقصى المسموح به (${maxMb} MB).`,
    };
  }

  // 3. Declared MIME validation (reject explicitly mismatched MIME types)
  const normalizedDeclaredMime = (declaredMimeType || '').trim().toLowerCase().split(';')[0].trim();
  if (normalizedDeclaredMime && normalizedDeclaredMime !== 'application/octet-stream') {
    const acceptedClean = spec.acceptedMimeTypes.map((m) => m.split(';')[0].trim().toLowerCase());
    if (!acceptedClean.includes(normalizedDeclaredMime)) {
      return {
        valid: false,
        errorCode: 'MIME_SIGNATURE_MISMATCH',
        errorMessageAr: `عدم تطابق بين نوع الملف المصرّح به (${normalizedDeclaredMime}) وامتداد الملف (.${allowedExt}) — تم رفض الاستيراد حمايةً للنظام.`,
      };
    }
  }

  // 4. Actual binary signature inspection (never trust extension or MIME alone!)
  const sig = detectBinarySignaturePure(bytes);
  if (sig.isExecutableOrSuspicious) {
    return {
      valid: false,
      errorCode: 'EXECUTABLE_OR_SUSPICIOUS_CONTENT',
      errorMessageAr:
        sig.suspiciousReasonAr || 'تم رفض الملف لاحتوائه على محتوى تنفيذي أو مشبوه.',
    };
  }

  // Cross-check detected binary signature against declared extension
  const expectedKindsByExt: Record<SupportedAttachmentExtension, string[]> = {
    pdf: ['PDF'],
    jpg: ['JPEG'],
    jpeg: ['JPEG'],
    png: ['PNG'],
    webp: ['WEBP'],
    docx: ['DOCX'],
    xlsx: ['XLSX'],
    txt: ['TEXT'],
  };

  if (!expectedKindsByExt[allowedExt].includes(sig.detectedKind)) {
    return {
      valid: false,
      errorCode: 'MIME_SIGNATURE_MISMATCH',
      errorMessageAr: `فشل التحقق من توقيع الملف الفعلي (Magic Bytes): الملف بامتداد (.${allowedExt}) لكن محتواه الثنائي لا يطابق الصيغة المصرّح بها (${sig.detectedKind}).`,
    };
  }

  return {
    valid: true,
    sanitizedOriginalFileName: nameCheck.sanitizedFileName,
    normalizedExtension: allowedExt,
    canonicalMimeType: spec.canonicalMimeType,
    detectedFileType: allowedExt,
  };
}

export function buildAttachmentStorageRefPure(sha256Hash: string): string {
  return `BLOB-SHA256-${sha256Hash.trim().toLowerCase()}`;
}

export function getNormalizedAttachmentLinksPure(att: Attachment): AttachmentEntityLink[] {
  const existing = Array.isArray(att.links) ? att.links : [];
  if (existing.length > 0) {
    const seen = new Set<string>();
    const deduped: AttachmentEntityLink[] = [];
    for (const l of existing) {
      const key = `${l.entityType}::${l.entityId}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(l);
      }
    }
    return deduped;
  }
  if (att.linkedEntityType && att.linkedEntityId && att.linkedEntityId !== 'UNLINKED') {
    return [
      {
        entityType: att.linkedEntityType,
        entityId: att.linkedEntityId,
        referenceCode: att.referenceCode,
        linkedAt: att.uploadedAt,
        linkedBy: att.uploadedBy,
        linkedByUserId: att.uploadedByUserId,
      },
    ];
  }
  return [];
}

export function isAttachmentLinkedToEntityPure(
  att: Attachment,
  entityType: AttachmentEntityType,
  entityId: string
): boolean {
  if (att.status === 'DELETED') return false;
  const links = getNormalizedAttachmentLinksPure(att);
  return links.some((l) => l.entityType === entityType && l.entityId === entityId);
}

/**
 * RBAC + Related Entity Access Verification for Attachments.
 * Validates BOTH attachment action permission AND access rights to the target business entity.
 */
export function canUserPerformAttachmentActionPure(params: {
  userPermissions: string[];
  action: AttachmentActionType;
  entityType?: AttachmentEntityType;
  linkedEntityTypes?: AttachmentEntityType[];
}): { allowed: boolean; messageAr: string } {
  const perms = new Set(params.userPermissions || []);

  if (perms.has('ALL_MODULES')) {
    return { allowed: true, messageAr: 'مصرح به (صلاحية كاملة).' };
  }

  // 1. Check Attachment-level Action Permission
  const requiredActionPerm: Record<AttachmentActionType, string[]> = {
    VIEW: ['ATTACHMENTS_VIEW'],
    IMPORT: ['ATTACHMENTS_IMPORT'],
    DOWNLOAD: ['ATTACHMENTS_DOWNLOAD'],
    EDIT_METADATA: ['ATTACHMENTS_EDIT_METADATA', 'ATTACHMENTS_IMPORT'],
    LINK: ['ATTACHMENTS_IMPORT', 'ATTACHMENTS_EDIT_METADATA'],
    UNLINK: ['ATTACHMENTS_UNLINK', 'ATTACHMENTS_EDIT_METADATA'],
    ARCHIVE: ['ATTACHMENTS_UNLINK', 'ATTACHMENTS_DELETE'],
    PHYSICAL_DELETE: ['ATTACHMENTS_DELETE'],
  };

  const allowedActionPerms = requiredActionPerm[params.action];
  const hasActionPerm = allowedActionPerms.some((p) => perms.has(p));
  if (!hasActionPerm) {
    const actionLabelMap: Record<AttachmentActionType, string> = {
      VIEW: 'عرض المرفقات',
      IMPORT: 'استيراد ورفع المرفقات',
      DOWNLOAD: 'تنزيل المرفقات',
      EDIT_METADATA: 'تعديل بيانات المرفقات',
      LINK: 'ربط المرفقات بالسجلات',
      UNLINK: 'فك ارتباط المرفقات',
      ARCHIVE: 'أرشفة المرفقات',
      PHYSICAL_DELETE: 'الحذف الفعلي للملفات',
    };
    return {
      allowed: false,
      messageAr: `غير مصرح لك بتنفيذ إجراء (${actionLabelMap[params.action]}) وفق صلاحيات دورك الوظيفي (RBAC).`,
    };
  }

  // 2. Validate Related Business Entity Permission
  const entityPermissionMap: Record<AttachmentEntityType, string[]> = {
    CUSTOMER: ['MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'VIEW_STATEMENTS', 'INVOICE_CREATE', 'AGING_VIEW_CUSTOMER'],
    SUPPLIER: ['MANAGE_CONTRACTS', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_FINANCE', 'AGING_VIEW_SUPPLIER'],
    HOTEL: ['MANAGE_CONTRACTS', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS', 'VIEW_INVENTORY'],
    CONTRACT: ['MANAGE_CONTRACTS', 'VIEW_INVENTORY'],
    RESERVATION: ['MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'VIEW_STATEMENTS'],
    SUPPLIER_REQUEST: ['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS'],
    CUSTOMER_INVOICE: ['MANAGE_FINANCE', 'INVOICE_CREATE', 'AGING_VIEW_CUSTOMER', 'VIEW_STATEMENTS'],
    SUPPLIER_INVOICE: ['MANAGE_FINANCE', 'INVOICE_CREATE', 'AGING_VIEW_SUPPLIER', 'VIEW_STATEMENTS'],
    PAYMENT: ['MANAGE_FINANCE', 'PAYMENT_ALLOCATE', 'VIEW_STATEMENTS'],
    EXPENSE: ['MANAGE_FINANCE', 'VIEW_STATEMENTS'],
    SALES_QUOTATION: ['MANAGE_RESERVATIONS', 'MANAGE_FINANCE'],
  };

  // Write operations on reservations/quotations require MANAGE_RESERVATIONS (not just finance read-only)
  const entityWritePermissionMap: Record<AttachmentEntityType, string[]> = {
    CUSTOMER: ['MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'INVOICE_CREATE'],
    SUPPLIER: ['MANAGE_CONTRACTS', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_FINANCE'],
    HOTEL: ['MANAGE_CONTRACTS', 'MANAGE_SUPPLIER_REQUESTS'],
    CONTRACT: ['MANAGE_CONTRACTS'],
    RESERVATION: ['MANAGE_RESERVATIONS'],
    SUPPLIER_REQUEST: ['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS'],
    CUSTOMER_INVOICE: ['MANAGE_FINANCE', 'INVOICE_CREATE', 'INVOICE_EDIT_DRAFT'],
    SUPPLIER_INVOICE: ['MANAGE_FINANCE', 'INVOICE_CREATE', 'INVOICE_EDIT_DRAFT'],
    PAYMENT: ['MANAGE_FINANCE', 'PAYMENT_ALLOCATE'],
    EXPENSE: ['MANAGE_FINANCE'],
    SALES_QUOTATION: ['MANAGE_RESERVATIONS'],
  };

  const isWriteAction =
    params.action === 'IMPORT' ||
    params.action === 'EDIT_METADATA' ||
    params.action === 'LINK' ||
    params.action === 'UNLINK' ||
    params.action === 'ARCHIVE' ||
    params.action === 'PHYSICAL_DELETE';

  const checkSingleEntity = (et: AttachmentEntityType): boolean => {
    const requiredList = isWriteAction ? entityWritePermissionMap[et] : entityPermissionMap[et];
    return requiredList.some((p) => perms.has(p));
  };

  if (params.entityType) {
    if (!checkSingleEntity(params.entityType)) {
      return {
        allowed: false,
        messageAr: `لا تملك صلاحية الوصول إلى الكيان المرتبط (${getAttachmentEntityLabelArPure(params.entityType)}) لتنفيذ هذا الإجراء على المرفق.`,
      };
    }
  } else if (params.linkedEntityTypes && params.linkedEntityTypes.length > 0) {
    const hasAnyEntityAccess = params.linkedEntityTypes.some((et) => checkSingleEntity(et));
    if (!hasAnyEntityAccess) {
      return {
        allowed: false,
        messageAr: 'لا تملك صلاحية الوصول إلى السجلات المرتبطة بهذا المستند.',
      };
    }
  }

  return { allowed: true, messageAr: 'مصرح به.' };
}

export function getAttachmentEntityLabelArPure(entityType: AttachmentEntityType): string {
  switch (entityType) {
    case 'CUSTOMER':
      return 'عميل / وكالة';
    case 'SUPPLIER':
      return 'مورد فندقي';
    case 'HOTEL':
      return 'فندق';
    case 'CONTRACT':
      return 'عقد توريد';
    case 'RESERVATION':
      return 'حجز عميل';
    case 'CUSTOMER_INVOICE':
      return 'فاتورة عميل';
    case 'SUPPLIER_INVOICE':
      return 'فاتورة مورد';
    case 'PAYMENT':
      return 'دفعة / سند قبض أو صرف';
    case 'EXPENSE':
      return 'مصروف تشغيلي';
    case 'SALES_QUOTATION':
      return 'عرض سعر';
    case 'SUPPLIER_REQUEST':
      return 'طلب مورد';
    default:
      return entityType;
  }
}

export function getAttachmentCategoryLabelArPure(category: AttachmentCategory): string {
  switch (category) {
    case 'SUPPLIER_CONTRACT':
      return 'عقد مورد فندقي';
    case 'BOOKING_CONFIRMATION':
      return 'تأكيد حجز / قسيمة Voucher';
    case 'INVOICE':
      return 'فاتورة رسمية';
    case 'RECEIPT':
      return 'إيصال / سند';
    case 'PAYMENT_PROOF':
      return 'إثبات تحويل / دفع';
    case 'STATEMENT':
      return 'كشف حساب';
    case 'INVENTORY_REPORT':
      return 'تقرير مخزون';
    case 'CUSTOMER_DOC':
      return 'مستند عميل / جواز / تفويض';
    case 'SUPPLIER_DOC':
      return 'مستند مورد';
    case 'HOTEL_DOC':
      return 'مستند فندق';
    case 'EXPENSE_RECEIPT':
      return 'إيصال مصروف';
    case 'QUOTATION_DOC':
      return 'مستند عرض سعر';
    case 'GENERAL':
    default:
      return 'مستند عام';
  }
}

export function defaultCategoryForEntityPure(entityType: AttachmentEntityType): AttachmentCategory {
  switch (entityType) {
    case 'CONTRACT':
      return 'SUPPLIER_CONTRACT';
    case 'RESERVATION':
    case 'SUPPLIER_REQUEST':
      return 'BOOKING_CONFIRMATION';
    case 'CUSTOMER_INVOICE':
    case 'SUPPLIER_INVOICE':
      return 'INVOICE';
    case 'PAYMENT':
      return 'PAYMENT_PROOF';
    case 'EXPENSE':
      return 'EXPENSE_RECEIPT';
    case 'SALES_QUOTATION':
      return 'QUOTATION_DOC';
    case 'CUSTOMER':
      return 'CUSTOMER_DOC';
    case 'SUPPLIER':
      return 'SUPPLIER_DOC';
    case 'HOTEL':
      return 'HOTEL_DOC';
    default:
      return 'GENERAL';
  }
}

export function formatFileSizePure(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeTagsPure(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = String(raw || '').trim().slice(0, ATTACHMENT_LIMITS.MAX_TAG_LENGTH);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
      if (result.length >= ATTACHMENT_LIMITS.MAX_TAGS_COUNT) break;
    }
  }
  return result;
}
