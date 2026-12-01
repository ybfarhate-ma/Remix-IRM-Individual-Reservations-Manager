import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'fflate';
import { irmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot } from '../repositories/seedData';
import { sqliteEngine } from '../database/sqliteEngine';
import { BackupFormatEngine } from './backupFormatEngine';
import { restoreService } from './restoreService';
import {
  ATTACHMENT_LIMITS,
  canUserPerformAttachmentActionPure,
  detectBinarySignaturePure,
  getNormalizedAttachmentLinksPure,
  sanitizeAttachmentFileNamePure,
  validateAttachmentFilePure,
} from './documentAttachmentEngine';

// ============================================================================
// DETERMINISTIC BINARY FIXTURE BUILDERS (REAL MAGIC BYTES — ZERO NETWORK)
// ============================================================================

function makePdfBytes(tag: string): Uint8Array {
  return new TextEncoder().encode(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% IRM-PRO-DOC:${tag}\n%%EOF\n`
  );
}

function makeJpegBytes(seedByte: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, seedByte, 0xff, 0xd9,
  ]);
}

function makePngBytes(seedByte: number): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, seedByte, 0x00, 0x00,
    0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
}

function makeWebpBytes(seedByte: number): Uint8Array {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // RIFF
    0x14, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, // WEBP
    0x56, 0x50, 0x38, 0x20,
    0x08, 0x00, 0x00, 0x00,
    seedByte, 0x01, 0x02, 0x03,
  ]);
}

function makeOoxmlBytes(kind: 'docx' | 'xlsx', tag: string): Uint8Array {
  const marker =
    kind === 'docx'
      ? '[Content_Types].xml\0word/document.xml\0'
      : '[Content_Types].xml\0xl/workbook.xml\0';
  const payload = new TextEncoder().encode(`${marker}IRM:${tag}`);
  const out = new Uint8Array(4 + payload.length);
  out.set([0x50, 0x4b, 0x03, 0x04], 0); // ZIP PK\x03\x04
  out.set(payload, 4);
  return out;
}

function makeTxtBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function makeExeBytes(): Uint8Array {
  return new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00]);
}

let seedInitialized = false;
async function ensureAdminReady() {
  if (!seedInitialized) {
    seedInitialized = true;
    await sqliteEngine.savePrimarySnapshot('irm_pro_db_v1', createInitialSeedSnapshot());
    await (irmRepository as any).commitState(createInitialSeedSnapshot());
  }
  await irmRepository.init();
  await irmRepository.verifyPinAndLogin('1234', 'USR-01');
  return irmRepository.getSnapshot();
}

// ============================================================================
// TEST 1: Importing a supported PDF
// ============================================================================
test('C34-01: Import supported PDF with magic-byte verification, SHA-256 hash & local binary blob storage', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];
  assert.ok(res0, 'Seed reservation required');

  const pdfBytes = makePdfBytes('C34-01-VOUCHER');
  const expectedSha = await sqliteEngine.computeSha256(pdfBytes);

  const outcome = await irmRepository.importAttachment({
    originalFileName: 'Hotel_Voucher_Makkah.pdf',
    displayFileName: 'قسيمة فندق مكة المؤكدة',
    declaredMimeType: 'application/pdf',
    bytes: pdfBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
    category: 'BOOKING_CONFIRMATION',
    description: 'قسيمة التأكيد الأصلية بصيغة PDF',
    tags: ['voucher', 'makkah'],
  });

  assert.equal(outcome.success, true, outcome.messageAr);
  assert.ok(outcome.attachment);
  assert.equal(outcome.attachment.fileExtension, 'pdf');
  assert.equal(outcome.attachment.mimeType, 'application/pdf');
  assert.equal(outcome.attachment.sha256Hash, expectedSha);
  assert.equal(outcome.attachment.hasBinaryContent, true);
  assert.ok(outcome.attachment.storageRef);

  const storedBlob = await sqliteEngine.loadAttachmentBlob(outcome.attachment.storageRef!);
  assert.ok(storedBlob, 'Binary blob must exist in dedicated attachment_blobs store');
  assert.deepEqual(storedBlob.bytes, pdfBytes);
});

// ============================================================================
// TEST 2: Importing supported images (JPEG, PNG, WebP)
// ============================================================================
test('C34-02: Import supported images (JPEG, PNG, WebP) with signature validation', async () => {
  const snap = await ensureAdminReady();
  const hotel0 = snap.hotels[0];
  assert.ok(hotel0);

  const fixtures = [
    { name: 'facade.jpg', mime: 'image/jpeg', ext: 'jpg', bytes: makeJpegBytes(0x11) },
    { name: 'lobby.png', mime: 'image/png', ext: 'png', bytes: makePngBytes(0x22) },
    { name: 'suite.webp', mime: 'image/webp', ext: 'webp', bytes: makeWebpBytes(0x33) },
  ] as const;

  for (const fx of fixtures) {
    const out = await irmRepository.importAttachment({
      originalFileName: fx.name,
      declaredMimeType: fx.mime,
      bytes: fx.bytes,
      linkedEntityType: 'HOTEL',
      linkedEntityId: hotel0.id,
      referenceCode: hotel0.code,
    });
    assert.equal(out.success, true, `${fx.name}: ${out.messageAr}`);
    assert.equal(out.attachment?.fileExtension, fx.ext);
    assert.equal(out.attachment?.hasBinaryContent, true);
  }
});

// ============================================================================
// TEST 3: Importing supported Office documents (DOCX, XLSX) and TXT
// ============================================================================
test('C34-03: Import supported Office documents (DOCX, XLSX) and UTF-8 TXT', async () => {
  const snap = await ensureAdminReady();
  const contract0 = snap.contracts[0];
  assert.ok(contract0);

  const docxRes = await irmRepository.importAttachment({
    originalFileName: 'Contract_Addendum_2026.docx',
    declaredMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    bytes: makeOoxmlBytes('docx', 'C34-03-DOCX'),
    linkedEntityType: 'CONTRACT',
    linkedEntityId: contract0.id,
    referenceCode: contract0.contractNumber,
  });
  assert.equal(docxRes.success, true, docxRes.messageAr);
  assert.equal(docxRes.attachment?.fileExtension, 'docx');

  const xlsxRes = await irmRepository.importAttachment({
    originalFileName: 'Rate_Sheet_2026.xlsx',
    declaredMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: makeOoxmlBytes('xlsx', 'C34-03-XLSX'),
    linkedEntityType: 'CONTRACT',
    linkedEntityId: contract0.id,
    referenceCode: contract0.contractNumber,
  });
  assert.equal(xlsxRes.success, true, xlsxRes.messageAr);
  assert.equal(xlsxRes.attachment?.fileExtension, 'xlsx');

  const txtRes = await irmRepository.importAttachment({
    originalFileName: 'Contract_Notes.txt',
    declaredMimeType: 'text/plain',
    bytes: makeTxtBytes('ملاحظات العقد الموسمية — 2026\nشامل الإفطار والضرائب'),
    linkedEntityType: 'CONTRACT',
    linkedEntityId: contract0.id,
    referenceCode: contract0.contractNumber,
  });
  assert.equal(txtRes.success, true, txtRes.messageAr);
  assert.equal(txtRes.attachment?.fileExtension, 'txt');
});

// ============================================================================
// TEST 4: Rejecting unsupported file types
// ============================================================================
test('C34-04: Reject unsupported and executable/script file types strictly', () => {
  const forbiddenFiles = [
    { name: 'payload.exe', mime: 'application/x-msdownload', bytes: makeExeBytes() },
    { name: 'script.sh', mime: 'application/x-sh', bytes: makeTxtBytes('#!/bin/bash\nrm -rf /') },
    { name: 'xss.html', mime: 'text/html', bytes: makeTxtBytes('<html><script>alert(1)</script></html>') },
    { name: 'vector.svg', mime: 'image/svg+xml', bytes: makeTxtBytes('<svg onload="alert(1)"></svg>') },
    { name: 'macro.js', mime: 'application/javascript', bytes: makeTxtBytes('console.log(1);') },
    { name: 'archive.zip', mime: 'application/zip', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]) },
    { name: 'runner.bat', mime: 'text/plain', bytes: makeTxtBytes('@echo off') },
  ];

  for (const item of forbiddenFiles) {
    const v = validateAttachmentFilePure({
      originalFileName: item.name,
      declaredMimeType: item.mime,
      bytes: item.bytes,
    });
    assert.equal(v.valid, false, `Expected ${item.name} to be rejected`);
    assert.ok(v.errorCode);
  }
});

// ============================================================================
// TEST 5: Rejecting MIME/signature mismatches & disguised payloads
// ============================================================================
test('C34-05: Reject MIME/signature mismatches and disguised executables/scripts', () => {
  // 1) Windows EXE renamed to .pdf
  const disguisedExe = validateAttachmentFilePure({
    originalFileName: 'fake_invoice.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makeExeBytes(),
  });
  assert.equal(disguisedExe.valid, false);
  assert.equal(disguisedExe.errorCode, 'EXECUTABLE_OR_SUSPICIOUS_CONTENT');

  // 2) HTML/JS renamed to .txt
  const disguisedHtml = validateAttachmentFilePure({
    originalFileName: 'notes.txt',
    declaredMimeType: 'text/plain',
    bytes: makeTxtBytes('<!DOCTYPE html><html><script>fetch("http://evil")</script></html>'),
  });
  assert.equal(disguisedHtml.valid, false);
  assert.equal(disguisedHtml.errorCode, 'EXECUTABLE_OR_SUSPICIOUS_CONTENT');

  // 3) PNG bytes declared as PDF
  const pngAsPdf = validateAttachmentFilePure({
    originalFileName: 'spoof.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePngBytes(0x44),
  });
  assert.equal(pngAsPdf.valid, false);
  assert.equal(pngAsPdf.errorCode, 'MIME_SIGNATURE_MISMATCH');

  // 4) Plain text renamed to .pdf
  const txtAsPdf = validateAttachmentFilePure({
    originalFileName: 'not_a_pdf.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makeTxtBytes('Just plain text without PDF header'),
  });
  assert.equal(txtAsPdf.valid, false);
  assert.equal(txtAsPdf.errorCode, 'MIME_SIGNATURE_MISMATCH');

  // 5) Plain ZIP without OOXML markers renamed to .docx
  const plainZipAsDocx = validateAttachmentFilePure({
    originalFileName: 'generic.docx',
    declaredMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x61, 0x62, 0x63]),
  });
  assert.equal(plainZipAsDocx.valid, false);
  assert.equal(plainZipAsDocx.errorCode, 'MIME_SIGNATURE_MISMATCH');

  // 6) Declared MIME conflicts with extension
  const mimeMismatch = validateAttachmentFilePure({
    originalFileName: 'photo.png',
    declaredMimeType: 'application/pdf',
    bytes: makePngBytes(0x55),
  });
  assert.equal(mimeMismatch.valid, false);
  assert.equal(mimeMismatch.errorCode, 'MIME_SIGNATURE_MISMATCH');

  assert.equal(detectBinarySignaturePure(makeExeBytes()).isExecutableOrSuspicious, true);
});

// ============================================================================
// TEST 6: Enforcing configurable file-size limits
// ============================================================================
test('C34-06: Enforce configurable file-size limits, hard ceiling, and empty file rejection', () => {
  // Empty file
  const emptyCheck = validateAttachmentFilePure({
    originalFileName: 'empty.txt',
    declaredMimeType: 'text/plain',
    bytes: new Uint8Array(0),
  });
  assert.equal(emptyCheck.valid, false);
  assert.equal(emptyCheck.errorCode, 'EMPTY_FILE');

  // Exceeds custom configured limit (e.g. 2 KB configured vs 3 KB file)
  const mediumPdf = new Uint8Array(3072);
  mediumPdf.set(makePdfBytes('BIG'), 0);
  const customLimitCheck = validateAttachmentFilePure({
    originalFileName: 'too_large.pdf',
    declaredMimeType: 'application/pdf',
    bytes: mediumPdf,
    maxFileSizeBytes: 2048,
  });
  assert.equal(customLimitCheck.valid, false);
  assert.equal(customLimitCheck.errorCode, 'FILE_TOO_LARGE');

  // Exceeds hard ceiling (25 MB) even if caller asks for 50 MB
  const fakeHuge = new Uint8Array(ATTACHMENT_LIMITS.HARD_MAX_FILE_SIZE_BYTES + 16);
  fakeHuge.set(makePdfBytes('HUGE'), 0);
  const hardLimitCheck = validateAttachmentFilePure({
    originalFileName: 'massive.pdf',
    declaredMimeType: 'application/pdf',
    bytes: fakeHuge,
    maxFileSizeBytes: 50 * 1024 * 1024,
  });
  assert.equal(hardLimitCheck.valid, false);
  assert.equal(hardLimitCheck.errorCode, 'FILE_TOO_LARGE');
});

// ============================================================================
// TEST 7: Calculating & verifying SHA-256 on import and download (tamper detection)
// ============================================================================
test('C34-07: Calculate SHA-256 on import, verify on download, and reject tampered local blob', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];

  const originalBytes = makePdfBytes('C34-07-SHA-VERIFY');
  const expectedSha = await sqliteEngine.computeSha256(originalBytes);

  const imported = await irmRepository.importAttachment({
    originalFileName: 'integrity_check.pdf',
    declaredMimeType: 'application/pdf',
    bytes: originalBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(imported.success, true);
  assert.equal(imported.attachment?.sha256Hash, expectedSha);

  // Clean download verifies SHA-256
  const dlOk = await irmRepository.downloadAttachment(imported.attachment!.id);
  assert.equal(dlOk.success, true, dlOk.messageAr);
  assert.equal(dlOk.sha256Verified, true);
  assert.deepEqual(dlOk.bytes, originalBytes);

  // Simulate local binary corruption/tampering in storage
  const corruptedBytes = new Uint8Array(originalBytes);
  corruptedBytes[corruptedBytes.length - 2] ^= 0xff;
  await sqliteEngine.saveAttachmentBlob({
    storageRef: imported.attachment!.storageRef!,
    sha256Hash: expectedSha,
    mimeType: 'application/pdf',
    bytes: corruptedBytes,
  });

  const dlCorrupted = await irmRepository.downloadAttachment(imported.attachment!.id);
  assert.equal(dlCorrupted.success, false, 'Download MUST fail when SHA-256 mismatches');
  assert.equal(dlCorrupted.sha256Verified, false);

  // Restore valid bytes so subsequent tests stay clean
  await sqliteEngine.saveAttachmentBlob({
    storageRef: imported.attachment!.storageRef!,
    sha256Hash: expectedSha,
    mimeType: 'application/pdf',
    bytes: originalBytes,
  });
});

// ============================================================================
// TEST 8: Detecting duplicate files (same entity + cross-entity binary dedup)
// ============================================================================
test('C34-08: Detect duplicate files by SHA-256 and preserve single physical blob across entities', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];
  const cust0 = snap.customers[0];

  const dupBytes = makePdfBytes('C34-08-DEDUP-CONTENT');

  const first = await irmRepository.importAttachment({
    originalFileName: 'shared_receipt.pdf',
    declaredMimeType: 'application/pdf',
    bytes: dupBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(first.success, true);
  assert.equal(Boolean(first.duplicateDetected), false);
  const countAfterFirst = irmRepository.getSnapshot().attachments.length;

  // Same file imported again to SAME entity -> detected as duplicate, no new attachment row
  const secondSameEntity = await irmRepository.importAttachment({
    originalFileName: 'shared_receipt_copy.pdf',
    declaredMimeType: 'application/pdf',
    bytes: dupBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(secondSameEntity.success, true);
  assert.equal(secondSameEntity.duplicateDetected, true);
  assert.equal(secondSameEntity.attachment?.id, first.attachment?.id);
  assert.equal(irmRepository.getSnapshot().attachments.length, countAfterFirst);

  // Same binary content imported to DIFFERENT entity -> reuses SAME physical storageRef & links cleanly
  const thirdOtherEntity = await irmRepository.importAttachment({
    originalFileName: 'shared_receipt_for_customer.pdf',
    declaredMimeType: 'application/pdf',
    bytes: dupBytes,
    linkedEntityType: 'CUSTOMER',
    linkedEntityId: cust0.id,
    referenceCode: cust0.code,
  });
  assert.equal(thirdOtherEntity.success, true);
  assert.equal(thirdOtherEntity.duplicateDetected, true);
  assert.equal(thirdOtherEntity.attachment?.id, first.attachment?.id);
  assert.equal(thirdOtherEntity.attachment?.storageRef, first.attachment?.storageRef);

  const links = getNormalizedAttachmentLinksPure(thirdOtherEntity.attachment!);
  assert.equal(links.length, 2);
  assert.ok(links.some((l) => l.entityType === 'RESERVATION' && l.entityId === res0.id));
  assert.ok(links.some((l) => l.entityType === 'CUSTOMER' && l.entityId === cust0.id));
});

// ============================================================================
// TEST 9 & TEST 10: Linking attachments to Reservation, Customer Invoice & Supplier Invoice
// ============================================================================
test('C34-09 & C34-10: Link attachments to Reservation, Customer Invoice, and Supplier Invoice', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];
  const cust0 = snap.customers[0];
  const sup0 = snap.suppliers[0];

  // Ensure a real Customer Invoice & Supplier Invoice exist
  let custInv = (snap.customerInvoices ?? [])[0];
  if (!custInv) {
    const created = await irmRepository.createCustomerInvoice({
      customerId: cust0.id,
      currency: 'SAR',
      issueDate: '2026-11-10',
      paymentTermCode: 'NET_15',
      lineItems: [{ description: 'إقامة فندقية', quantity: 2, unitPrice: 1000, taxAndFeesAmount: 0, discountAmount: 0 }],
      issueImmediately: true,
      idempotencyKey: 'IDEM-C34-TEST-CINV-1',
    });
    assert.equal(created.success, true, created.messageAr);
    custInv = created.data!;
  }

  let supInv = (snap.supplierInvoices ?? [])[0];
  if (!supInv) {
    const created = await irmRepository.createSupplierInvoice({
      supplierId: sup0.id,
      supplierReferenceNumber: 'SUP-REF-C34-10',
      currency: 'SAR',
      issueDate: '2026-11-10',
      paymentTermCode: 'NET_15',
      lineItems: [{ description: 'توريد غرف', quantity: 2, unitPrice: 700, taxAndFeesAmount: 0, discountAmount: 0 }],
      issueImmediately: true,
      idempotencyKey: 'IDEM-C34-TEST-SINV-1',
    });
    assert.equal(created.success, true, created.messageAr);
    supInv = created.data!;
  }

  const resAtt = await irmRepository.importAttachment({
    originalFileName: 'res_confirm_09.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('C34-09-RES'),
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(resAtt.success, true);

  const custInvAtt = await irmRepository.importAttachment({
    originalFileName: 'customer_invoice_10.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('C34-10-CINV'),
    linkedEntityType: 'CUSTOMER_INVOICE',
    linkedEntityId: custInv.id,
    referenceCode: custInv.invoiceNumber,
  });
  assert.equal(custInvAtt.success, true);

  const supInvAtt = await irmRepository.importAttachment({
    originalFileName: 'supplier_invoice_10.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('C34-10-SINV'),
    linkedEntityType: 'SUPPLIER_INVOICE',
    linkedEntityId: supInv.id,
    referenceCode: supInv.invoiceNumber,
  });
  assert.equal(supInvAtt.success, true);

  assert.ok(irmRepository.getAttachmentsForEntity('RESERVATION', res0.id).some((a) => a.id === resAtt.attachment!.id));
  assert.ok(irmRepository.getAttachmentsForEntity('CUSTOMER_INVOICE', custInv.id).some((a) => a.id === custInvAtt.attachment!.id));
  assert.ok(irmRepository.getAttachmentsForEntity('SUPPLIER_INVOICE', supInv.id).some((a) => a.id === supInvAtt.attachment!.id));
});

// ============================================================================
// TEST 11 & TEST 12: Multi-entity linking (1 physical blob) & safe unlink without physical deletion
// ============================================================================
test('C34-11 & C34-12: Link one document to multiple entities safely & unlink one without deleting shared physical file', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];
  const cust0 = snap.customers[0];
  const pay0 = snap.payments[0];
  assert.ok(res0 && cust0 && pay0);

  const sharedBytes = makePdfBytes('C34-11-MULTI-LINK-ONE-BLOB');
  const imp = await irmRepository.importAttachment({
    originalFileName: 'bank_transfer_proof.pdf',
    declaredMimeType: 'application/pdf',
    bytes: sharedBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(imp.success, true);
  const attId = imp.attachment!.id;
  const storageRef = imp.attachment!.storageRef!;

  // Link to Customer & Payment
  const l1 = await irmRepository.linkAttachmentToEntity({
    attachmentId: attId,
    entityType: 'CUSTOMER',
    entityId: cust0.id,
    referenceCode: cust0.code,
  });
  assert.equal(l1.success, true);

  const l2 = await irmRepository.linkAttachmentToEntity({
    attachmentId: attId,
    entityType: 'PAYMENT',
    entityId: pay0.id,
    referenceCode: pay0.referenceNumber,
  });
  assert.equal(l2.success, true);

  // Confirm exactly ONE physical blob matches storageRef
  const blobRefs = (await sqliteEngine.listAttachmentBlobRefs()).filter((r) => r === storageRef);
  assert.equal(blobRefs.length, 1);

  // Unlink from PAYMENT only -> physical blob MUST remain intact and downloadable via RESERVATION/CUSTOMER
  const unlinkPay = await irmRepository.unlinkAttachmentFromEntity({
    attachmentId: attId,
    entityType: 'PAYMENT',
    entityId: pay0.id,
    reason: 'فك ارتباط تجريبي من الدفعة فقط',
  });
  assert.equal(unlinkPay.success, true);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), true, 'Physical blob MUST NOT be deleted on unlink');

  const remainingLinks = getNormalizedAttachmentLinksPure(unlinkPay.attachment!);
  assert.equal(remainingLinks.length, 2);
  assert.equal(remainingLinks.some((l) => l.entityType === 'PAYMENT' && l.entityId === pay0.id), false);

  // Attempting physical deletion while still linked MUST be rejected
  const blockedDeleteWhileLinked = await irmRepository.physicallyDeleteAttachment({
    attachmentId: attId,
    reason: 'محاولة حذف قبل فك الروابط',
  });
  assert.equal(blockedDeleteWhileLinked.success, false);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), true);

  // Unlink remaining 2 links, then test retention protection & controlled admin deletion
  await irmRepository.unlinkAttachmentFromEntity({
    attachmentId: attId,
    entityType: 'RESERVATION',
    entityId: res0.id,
    reason: 'فك رابط الحجز',
  });
  await irmRepository.unlinkAttachmentFromEntity({
    attachmentId: attId,
    entityType: 'CUSTOMER',
    entityId: cust0.id,
    reason: 'فك رابط العميل',
  });

  // Mark retentionProtected = true -> physical deletion MUST be blocked
  const prot = await irmRepository.updateAttachmentMetadata({
    attachmentId: attId,
    retentionProtected: true,
  });
  assert.equal(prot.success, true);
  const blockedRetention = await irmRepository.physicallyDeleteAttachment({
    attachmentId: attId,
    reason: 'محاولة حذف وثيقة محمية',
  });
  assert.equal(blockedRetention.success, false);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), true);

  // Unprotect and execute controlled admin physical deletion
  await irmRepository.updateAttachmentMetadata({
    attachmentId: attId,
    retentionProtected: false,
  });
  const deleted = await irmRepository.physicallyDeleteAttachment({
    attachmentId: attId,
    reason: 'تنظيف ملف اختباري مفكوك الروابط',
  });
  assert.equal(deleted.success, true, deleted.messageAr);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), false, 'Physical blob removed when refcount hits 0');
});

// ============================================================================
// TEST 13, 14 & 15: RBAC — Reject unauthorized imports, downloads, and deletions
// ============================================================================
test('C34-13, C34-14 & C34-15: Enforce attachment RBAC + related entity RBAC on import, download, and deletion', async () => {
  const snap = await ensureAdminReady();
  const custInv = (snap.customerInvoices ?? [])[0];
  const contract0 = snap.contracts[0];
  assert.ok(custInv && contract0);

  // Admin imports a confidential Customer Invoice attachment
  const adminImp = await irmRepository.importAttachment({
    originalFileName: 'confidential_finance_inv.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('C34-13-14-15-FINANCE'),
    linkedEntityType: 'CUSTOMER_INVOICE',
    linkedEntityId: custInv.id,
    referenceCode: custInv.invoiceNumber,
  });
  assert.equal(adminImp.success, true);
  const finAttId = adminImp.attachment!.id;

  // Switch to Booking Agent (USR-02, ROLE-BOOKING — no MANAGE_FINANCE, no ATTACHMENTS_DELETE)
  const swBooking = await irmRepository.switchActiveUser('USR-02', '1234');
  assert.equal(swBooking.success, true);

  // 13a: Booking agent tries to import onto CUSTOMER_INVOICE (finance entity) -> REJECTED
  const unauthImport = await irmRepository.importAttachment({
    originalFileName: 'booking_tries_finance.pdf',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('UNAUTH-IMP'),
    linkedEntityType: 'CUSTOMER_INVOICE',
    linkedEntityId: custInv.id,
    referenceCode: custInv.invoiceNumber,
  });
  assert.equal(unauthImport.success, false, 'Booking agent MUST NOT import onto financial invoice');

  // 14a: Booking agent tries to download financial invoice attachment -> REJECTED
  const unauthDownload = await irmRepository.downloadAttachment(finAttId);
  assert.equal(unauthDownload.success, false, 'Booking agent MUST NOT download finance-only attachment');

  // 15a: Booking agent tries physical deletion -> REJECTED
  const unauthDelBooking = await irmRepository.physicallyDeleteAttachment({
    attachmentId: finAttId,
    reason: 'محاولة حذف غير مصرح بها',
  });
  assert.equal(unauthDelBooking.success, false, 'Booking agent MUST NOT physically delete');

  // Switch to Accountant (USR-03, ROLE-ACCOUNTANT — has finance access, NO ATTACHMENTS_DELETE, NO MANAGE_CONTRACTS)
  const swAcc = await irmRepository.switchActiveUser('USR-03', '1234');
  assert.equal(swAcc.success, true);

  // 15b: Accountant tries physical deletion -> REJECTED
  const unauthDelAcc = await irmRepository.physicallyDeleteAttachment({
    attachmentId: finAttId,
    reason: 'محاولة حذف من المحاسب',
  });
  assert.equal(unauthDelAcc.success, false, 'Accountant MUST NOT physically delete');

  // 13b & 14b: Pure RBAC check for a stripped read-only user with zero attachment permissions
  const pureImportCheck = canUserPerformAttachmentActionPure({
    userPermissions: ['VIEW_DASHBOARD'],
    action: 'IMPORT',
    entityType: 'RESERVATION',
  });
  const pureDownloadCheck = canUserPerformAttachmentActionPure({
    userPermissions: ['VIEW_DASHBOARD'],
    action: 'DOWNLOAD',
    linkedEntityTypes: ['RESERVATION'],
  });
  assert.equal(pureImportCheck.allowed, false);
  assert.equal(pureDownloadCheck.allowed, false);

  // Restore Admin user
  await irmRepository.switchActiveUser('USR-01', '1234');
});

// ============================================================================
// TEST 16: Preventing path traversal and unsafe filenames
// ============================================================================
test('C34-16: Prevent path traversal, drive letters, null bytes, and double executable extensions', () => {
  const maliciousNames = [
    '../../../etc/passwd.txt',
    '..\\..\\windows\\win.ini.txt',
    '/etc/shadow.pdf',
    'C:\\Users\\Admin\\evil.pdf',
    'voucher.pdf\0.png',
    'folder/subfolder/doc.pdf',
  ];

  for (const bad of maliciousNames) {
    const s = sanitizeAttachmentFileNamePure(bad);
    assert.equal(s.valid, false, `Expected malicious filename "${bad}" to be rejected`);
  }

  // Double executable extension rejected by full file validator
  const doubleExt = validateAttachmentFilePure({
    originalFileName: 'invoice.pdf.exe',
    declaredMimeType: 'application/pdf',
    bytes: makePdfBytes('DOUBLE-EXT'),
  });
  assert.equal(doubleExt.valid, false);

  const valid = sanitizeAttachmentFileNamePure('فاتورة_حجز_2026-01.pdf');
  assert.equal(valid.valid, true);
  assert.equal(valid.extension, 'pdf');
});

// ============================================================================
// TEST 17: Rolling back failed imports cleanly (zero orphaned blobs or metadata)
// ============================================================================
test('C34-17: Roll back failed imports atomically leaving zero orphaned blobs or metadata', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];

  const uniqueBytes1 = makePdfBytes('C34-17-ROLLBACK-AFTER-BLOB');
  const sha1 = await sqliteEngine.computeSha256(uniqueBytes1);
  const storageRef1 = `BLOB-SHA256-${sha1}`;
  const attCountBefore1 = irmRepository.getSnapshot().attachments.length;

  const fail1 = await irmRepository.importAttachment({
    originalFileName: 'rollback_test_1.pdf',
    declaredMimeType: 'application/pdf',
    bytes: uniqueBytes1,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
    simulatedFailure: 'FAIL_AFTER_BLOB_WRITE',
  });
  assert.equal(fail1.success, false);
  assert.equal(irmRepository.getSnapshot().attachments.length, attCountBefore1, 'No orphaned metadata allowed');
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef1), false, 'Orphaned binary blob MUST be rolled back');

  const uniqueBytes2 = makePdfBytes('C34-17-ROLLBACK-ON-COMMIT');
  const sha2 = await sqliteEngine.computeSha256(uniqueBytes2);
  const storageRef2 = `BLOB-SHA256-${sha2}`;
  const attCountBefore2 = irmRepository.getSnapshot().attachments.length;

  const fail2 = await irmRepository.importAttachment({
    originalFileName: 'rollback_test_2.pdf',
    declaredMimeType: 'application/pdf',
    bytes: uniqueBytes2,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
    simulatedFailure: 'FAIL_ON_COMMIT',
  });
  assert.equal(fail2.success, false);
  assert.equal(irmRepository.getSnapshot().attachments.length, attCountBefore2, 'Snapshot MUST rollback on commit failure');
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef2), false, 'Binary blob MUST rollback on commit failure');
});

// ============================================================================
// TEST 18: Preserving attachment references after reservation amendment
// ============================================================================
test('C34-18: Preserve attachment links & binary accessibility after reservation amendment', async () => {
  const snap = await ensureAdminReady();
  const targetRes = snap.reservations.find(
    (r) => r.status !== 'CANCELLED' && r.status !== 'NO_SHOW' && r.status !== 'COMPLETED'
  );
  assert.ok(targetRes, 'Need active amendable reservation');

  const bytes = makePdfBytes('C34-18-AMEND-PRESERVE');
  const imp = await irmRepository.importAttachment({
    originalFileName: 'passport_copy.pdf',
    declaredMimeType: 'application/pdf',
    bytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: targetRes.id,
    referenceCode: targetRes.reservationNumber,
  });
  assert.equal(imp.success, true);
  const attId = imp.attachment!.id;

  // Amend the reservation (update leadGuestName & notes)
  const amendRes = await irmRepository.amendCustomerReservation({
    reservationId: targetRes.id,
    checkIn: targetRes.checkIn,
    checkOut: targetRes.checkOut,
    leadGuestName: `${targetRes.leadGuestName} (معدّل)`,
    rooms: targetRes.rooms.map((rm) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomTypeNameAr: rm.roomTypeNameAr,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: [...rm.guestNames],
      mealPlan: rm.mealPlan,
      sellRatePerNight: rm.sellRatePerNight,
      buyRatePerNight: rm.buyRatePerNight,
    })),
    extraServicesAmount: targetRes.extraServicesAmount,
    taxesAndFeesAmount: targetRes.taxesAndFeesAmount,
    discountAmount: targetRes.discountAmount,
    supplierConfirmationNumber: targetRes.supplierConfirmationNumber,
    notes: `${targetRes.notes || ''} — تعديل للتحقق من بقاء المرفقات`.trim(),
    reason: 'اختبار الحفاظ على مرفقات الحجز بعد التعديل',
    expectedReservationVersion: targetRes.version ?? 1,
    idempotencyKey: `IDEM-C34-AMEND-${Date.now()}`,
  });
  assert.equal(amendRes.success, true, amendRes.messageAr);

  // Attachment MUST still be linked to the amended reservation and downloadable with verified SHA-256
  const linkedAfter = irmRepository.getAttachmentsForEntity('RESERVATION', targetRes.id);
  assert.ok(linkedAfter.some((a) => a.id === attId), 'Attachment reference MUST survive reservation amendment');

  const dlAfter = await irmRepository.downloadAttachment(attId);
  assert.equal(dlAfter.success, true);
  assert.equal(dlAfter.sha256Verified, true);
  assert.deepEqual(dlAfter.bytes, bytes);
});

// ============================================================================
// TEST 19 & TEST 20: Backup & Restore document contents via .irmbak + post-restore SHA-256 verification
// ============================================================================
test('C34-19 & C34-20: Backup and restore document metadata & binary blobs via .irmbak (AES-256-GCM) with SHA-256 verification', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];

  const docBytes = makePdfBytes('C34-19-20-BACKUP-RESTORE-VERIFY');
  const expectedSha = await sqliteEngine.computeSha256(docBytes);

  const imp = await irmRepository.importAttachment({
    originalFileName: 'signed_voucher_backup.pdf',
    declaredMimeType: 'application/pdf',
    bytes: docBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(imp.success, true);
  const storageRef = imp.attachment!.storageRef!;
  const attId = imp.attachment!.id;

  const snapWithAtt = irmRepository.getSnapshot();
  const activeBlobs = await irmRepository.collectActiveAttachmentBlobsForBackup(snapWithAtt);
  assert.ok(activeBlobs[storageRef], 'Active blob must be collected for backup');

  // Create AES-256-GCM encrypted .irmbak archive containing snapshot + binary attachment blobs
  const { binaryBuffer } = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snapWithAtt,
    attachmentBlobs: activeBlobs,
    passphrase: 'IRM-C34-STRONG-PASSWORD',
    platform: 'web',
  });

  // Verify parsed metadata contains exact SHA-256 of blob
  const preParsed = await BackupFormatEngine.parseIrmbakArchive(binaryBuffer, 'IRM-C34-STRONG-PASSWORD');
  assert.equal(preParsed.metadata.attachmentBlobHashes?.[storageRef], expectedSha);

  // Wipe the local binary blob to simulate restoring onto a fresh device
  await sqliteEngine.deleteAttachmentBlob(storageRef);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), false);

  // Execute 14-step restore protocol
  let committedState: typeof snapWithAtt | null = null;
  const restoreOutcome = await restoreService.executeRestore({
    archiveBuffer: binaryBuffer,
    passphrase: 'IRM-C34-STRONG-PASSWORD',
    activeSnapshot: snapWithAtt,
    commitStateCallback: async (nextState) => {
      committedState = nextState;
    },
  });

  assert.equal(restoreOutcome.success, true, restoreOutcome.messageAr);
  assert.ok(committedState);
  assert.equal(await sqliteEngine.hasAttachmentBlob(storageRef), true, 'Restored binary blob must exist in sqliteEngine');

  const restoredBlob = await sqliteEngine.loadAttachmentBlob(storageRef);
  assert.ok(restoredBlob);
  assert.deepEqual(restoredBlob.bytes, docBytes);
  const recomputedSha = await sqliteEngine.computeSha256(restoredBlob.bytes);
  assert.equal(recomputedSha, expectedSha, 'Post-restore SHA-256 must match original exactly');

  const dlRestored = await irmRepository.downloadAttachment(attId);
  assert.equal(dlRestored.success, true);
  assert.equal(dlRestored.sha256Verified, true);
});

// ============================================================================
// TEST 21: Handling missing or corrupted backup attachments explicitly
// ============================================================================
test('C34-21: Explicitly reject backups with missing or corrupted binary attachments without altering active state', async () => {
  const snap = await ensureAdminReady();
  const res0 = snap.reservations[0];

  const docBytes = makePdfBytes('C34-21-CORRUPT-ARCHIVE');
  const imp = await irmRepository.importAttachment({
    originalFileName: 'corrupt_check.pdf',
    declaredMimeType: 'application/pdf',
    bytes: docBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: res0.id,
    referenceCode: res0.reservationNumber,
  });
  assert.equal(imp.success, true);
  const storageRef = imp.attachment!.storageRef!;
  const snapNow = irmRepository.getSnapshot();
  const activeBlobs = await irmRepository.collectActiveAttachmentBlobsForBackup(snapNow);

  const { binaryBuffer: validBuf } = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snapNow,
    attachmentBlobs: activeBlobs,
    platform: 'web',
  });

  const view = new DataView(validBuf.buffer, validBuf.byteOffset, validBuf.byteLength);
  const headerLen = view.getUint32(16, false);
  const metadataJson = new TextDecoder().decode(validBuf.subarray(32, 32 + headerLen));
  const metadataObj = JSON.parse(metadataJson);
  const parsedValid = await BackupFormatEngine.parseIrmbakArchive(validBuf);

  // Case A: Tamper blob content while keeping metadata.attachmentBlobHashes unchanged
  const tamperedBlobsB64: Record<string, string> = {};
  for (const [ref, bytes] of Object.entries(parsedValid.attachmentBlobs)) {
    const mutated = new Uint8Array(bytes);
    if (ref === storageRef) mutated[0] ^= 0xff;
    tamperedBlobsB64[ref] = Buffer.from(mutated).toString('base64');
  }
  const tamperedEnvelopeBytes = new TextEncoder().encode(
    JSON.stringify({
      __irmbakPayloadEnvelopeV2: true,
      snapshot: parsedValid.snapshot,
      attachmentBlobsBase64: tamperedBlobsB64,
    })
  );
  const tamperedCompressed = deflateSync(tamperedEnvelopeBytes, { level: 6 });
  const headerMetaBytes = new TextEncoder().encode(JSON.stringify(metadataObj));
  const tamperedArchive = new Uint8Array(32 + headerMetaBytes.length + tamperedCompressed.length);
  tamperedArchive.set(validBuf.subarray(0, 32), 0);
  new DataView(tamperedArchive.buffer).setUint32(16, headerMetaBytes.length, false);
  tamperedArchive.set(headerMetaBytes, 32);
  tamperedArchive.set(tamperedCompressed, 32 + headerMetaBytes.length);

  let commitCalled = false;
  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: tamperedArchive,
        activeSnapshot: snapNow,
        commitStateCallback: async () => {
          commitCalled = true;
        },
      });
    },
    /SHA-256|تالف/
  );
  assert.equal(commitCalled, false, 'Active state MUST NOT be committed when attachment binary is corrupted');

  // Case B: Missing binary blob referenced by metadata.attachmentBlobHashes
  const missingBlobsB64: Record<string, string> = { ...tamperedBlobsB64 };
  delete missingBlobsB64[storageRef];
  const missingEnvelopeBytes = new TextEncoder().encode(
    JSON.stringify({
      __irmbakPayloadEnvelopeV2: true,
      snapshot: parsedValid.snapshot,
      attachmentBlobsBase64: missingBlobsB64,
    })
  );
  const missingCompressed = deflateSync(missingEnvelopeBytes, { level: 6 });
  const missingArchive = new Uint8Array(32 + headerMetaBytes.length + missingCompressed.length);
  missingArchive.set(validBuf.subarray(0, 32), 0);
  new DataView(missingArchive.buffer).setUint32(16, headerMetaBytes.length, false);
  missingArchive.set(headerMetaBytes, 32);
  missingArchive.set(missingCompressed, 32 + headerMetaBytes.length);

  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: missingArchive,
        activeSnapshot: snapNow,
        commitStateCallback: async () => {
          commitCalled = true;
        },
      });
    },
    /مفقود|غير مكتملة/
  );
  assert.equal(commitCalled, false);
});

// ============================================================================
// TEST 22: Preserving backward compatibility with legacy v1 .irmbak backups
// ============================================================================
test('C34-22: Preserve 100% backward compatibility with legacy v1 .irmbak backups without attachment blobs', async () => {
  const snap = await ensureAdminReady();

  // Create a legacy-style snapshot without binary attachment blobs
  const legacySnap = structuredClone(snap);
  legacySnap.attachments = legacySnap.attachments
    .filter((a) => !a.hasBinaryContent)
    .map((a) => ({
      ...a,
      hasBinaryContent: false,
      storageRef: undefined,
      sha256Hash: undefined,
    }));

  // Omit attachmentBlobs -> BackupFormatEngine writes classic V1 raw JSON payload (no V2 envelope)
  const { binaryBuffer } = await BackupFormatEngine.createIrmbakArchive({
    snapshot: legacySnap,
    platform: 'web',
  });

  const parsedLegacy = await BackupFormatEngine.parseIrmbakArchive(binaryBuffer);
  assert.equal(parsedLegacy.metadata.attachmentBlobHashes, undefined, 'Legacy V1 archive omits attachmentBlobHashes');
  assert.deepEqual(parsedLegacy.attachmentBlobs, {});
  assert.equal(parsedLegacy.snapshot.hotels.length, legacySnap.hotels.length);

  let committed = false;
  const outcome = await restoreService.executeRestore({
    archiveBuffer: binaryBuffer,
    activeSnapshot: snap,
    commitStateCallback: async () => {
      committed = true;
    },
  });
  assert.equal(outcome.success, true, outcome.messageAr);
  assert.equal(committed, true);
});
