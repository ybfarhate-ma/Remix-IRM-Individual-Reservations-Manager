import type { BackupDestination, BackupManifest } from '../types/irm';
import { googleDriveService, isAuthorizedIrmAppDataFileName } from './googleDriveService';

export type NormalizedBackupDestination = 'LOCAL_FILE' | 'GOOGLE_DRIVE_APPDATA' | 'GOOGLE_DRIVE_FILE';

export function normalizeBackupDestination(destination?: BackupDestination | string | null): NormalizedBackupDestination {
  if (destination === 'GOOGLE_DRIVE_APPDATA') return 'GOOGLE_DRIVE_APPDATA';
  if (destination === 'GOOGLE_DRIVE_FILE') return 'GOOGLE_DRIVE_FILE';
  return 'LOCAL_FILE';
}

export function isEligibleVerifiedBackup(manifest: BackupManifest | undefined | null): boolean {
  if (!manifest || !manifest.backupId) return false;
  if (manifest.verificationStatus !== 'VERIFIED') return false;

  const createdMs = new Date(manifest.createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;

  const dest = normalizeBackupDestination(manifest.destination);
  if (dest === 'GOOGLE_DRIVE_APPDATA' || dest === 'GOOGLE_DRIVE_FILE') {
    return manifest.uploadStatus === 'SUCCESS';
  }
  // Local backups may have uploadStatus 'SUCCESS' or 'SKIPPED' (when cloud upload was not requested)
  return manifest.uploadStatus === 'SUCCESS' || manifest.uploadStatus === 'SKIPPED';
}

/**
 * SINGLE AUTHORITATIVE RETENTION POLICY ENGINE (FINAL-03):
 * - Retains all backups created within the rolling 10-day elapsed window (`createdMs >= nowMs - 10*86400000`).
 * - Permanently protects the newest VERIFIED & completed backup per destination (`PERMANENT_LATEST`).
 * - Never allows an unverified, failed, or pending backup to displace the latest VERIFIED backup.
 * - Preserves any backup with missing, unknown, or ambiguous verification metadata (never deletes it).
 * - If no VERIFIED backup exists for a destination, performs zero automatic deletion in that destination.
 */
export function evaluateAuthoritativeRetentionPolicyPure(params: {
  manifests: BackupManifest[];
  nowIso: string;
  retentionDaysWindow?: number;
}): {
  retainedManifests: BackupManifest[];
  expiredManifests: BackupManifest[];
  latestManifest: BackupManifest | null;
  latestManifestByDestination: Partial<Record<NormalizedBackupDestination, BackupManifest>>;
  cleanupCandidates: BackupManifest[];
} {
  const { manifests, nowIso, retentionDaysWindow = 10 } = params;
  if (!manifests || manifests.length === 0) {
    return {
      retainedManifests: [],
      expiredManifests: [],
      latestManifest: null,
      latestManifestByDestination: {},
      cleanupCandidates: [],
    };
  }

  const nowMs = new Date(nowIso).getTime();
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const thresholdMs = safeNowMs - retentionDaysWindow * 86400000;

  // Sort chronologically descending (newest first)
  const sorted = [...manifests]
    .map((m) => structuredClone(m))
    .sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });

  // Identify newest VERIFIED backup per destination independently
  const latestByDest: Partial<Record<NormalizedBackupDestination, BackupManifest>> = {};
  const permanentLatestIds = new Set<string>();

  for (const item of sorted) {
    const dest = normalizeBackupDestination(item.destination);
    if (!latestByDest[dest] && isEligibleVerifiedBackup(item)) {
      latestByDest[dest] = item;
      permanentLatestIds.add(item.backupId);
    }
  }

  // Overall newest verified backup across destinations (used for backwards-compatible summary field)
  const overallLatestVerified = sorted.find((m) => permanentLatestIds.has(m.backupId)) || null;

  const retainedManifests: BackupManifest[] = [];
  const expiredManifests: BackupManifest[] = [];
  const cleanupCandidates: BackupManifest[] = [];

  for (const item of sorted) {
    const dest = normalizeBackupDestination(item.destination);
    const hasVerifiedAnchorInDest = Boolean(latestByDest[dest]);
    const isPermanentLatest = permanentLatestIds.has(item.backupId);
    const createdMs = new Date(item.createdAt).getTime();
    const hasValidCreatedAt = Number.isFinite(createdMs);
    const isVerifiedEligible = isEligibleVerifiedBackup(item);

    item.isLatest = isPermanentLatest;

    if (isPermanentLatest) {
      item.retentionStatus = 'PERMANENT_LATEST';
      retainedManifests.push(item);
      continue;
    }

    // Fail-safe preservation rules:
    // 1. If no verified backup exists in this destination -> NEVER delete anything in this destination.
    // 2. If backup verification metadata is missing, unverified, pending, or failed -> NEVER delete it.
    // 3. If creation timestamp is missing/corrupt -> NEVER delete it.
    // 4. If within the 10-day elapsed window -> RETAINED.
    if (!hasVerifiedAnchorInDest || !isVerifiedEligible || !hasValidCreatedAt || createdMs >= thresholdMs) {
      item.retentionStatus = 'RETAINED';
      retainedManifests.push(item);
      continue;
    }

    // Older than 10 elapsed days, strictly verified/completed, and superseded by a newer VERIFIED backup in the SAME destination
    item.retentionStatus = 'EXPIRED';
    expiredManifests.push(item);
    cleanupCandidates.push(item);
  }

  return {
    retainedManifests,
    expiredManifests,
    latestManifest: overallLatestVerified,
    latestManifestByDestination: latestByDest,
    cleanupCandidates,
  };
}

/**
 * AUTHORITATIVE SAFE CLEANUP LIFECYCLE (FINAL-03):
 * - Evaluates retention only after inspecting real `verificationStatus` and `uploadStatus`.
 * - Triggers cleanup ONLY for the destination of `newManifest` and ONLY when `newManifest`
 *   itself is genuinely VERIFIED & completed for that destination.
 */
export function processAuthoritativeBackupLifecyclePure(params: {
  existingManifests: BackupManifest[];
  newManifest: BackupManifest;
  nowIso: string;
  retentionDaysWindow?: number;
}): {
  updatedManifests: BackupManifest[];
  expiredManifestsToDelete: BackupManifest[];
  latestManifest: BackupManifest | null;
  safetyCheckPassed: boolean;
} {
  const { existingManifests, newManifest, nowIso, retentionDaysWindow = 10 } = params;

  const targetDest = normalizeBackupDestination(newManifest.destination);
  const candidateNewManifest: BackupManifest = {
    ...structuredClone(newManifest),
    destination: targetDest,
    uploadStatus: newManifest.uploadStatus ?? (targetDest === 'LOCAL_FILE' ? 'SKIPPED' : 'PENDING'),
    verificationStatus: newManifest.verificationStatus ?? 'UNVERIFIED',
    isLatest: false,
  };

  const isNewVerifiedAndCompleted = isEligibleVerifiedBackup(candidateNewManifest);
  const pool = [candidateNewManifest, ...existingManifests.map((m) => structuredClone(m))];

  const evalResult = evaluateAuthoritativeRetentionPolicyPure({
    manifests: pool,
    nowIso,
    retentionDaysWindow,
  });

  const destLatest = evalResult.latestManifestByDestination[targetDest] || null;
  const safetyCheckPassed = Boolean(
    isNewVerifiedAndCompleted &&
      destLatest &&
      evalResult.retainedManifests.some(
        (m) =>
          normalizeBackupDestination(m.destination) === targetDest &&
          isEligibleVerifiedBackup(m)
      )
  );

  // Only authorize cleanup of expired backups within the same destination when the new backup is verified & completed
  const expiredManifestsToDelete = safetyCheckPassed
    ? evalResult.expiredManifests.filter((m) => normalizeBackupDestination(m.destination) === targetDest)
    : [];

  // Re-retain any expired items from other destinations or when safetyCheckPassed is false
  const deleteIds = new Set(expiredManifestsToDelete.map((m) => m.backupId));
  const nonDeletedExpired = evalResult.expiredManifests
    .filter((m) => !deleteIds.has(m.backupId))
    .map((m) => ({ ...m, retentionStatus: 'RETAINED' as const }));

  return {
    updatedManifests: [...evalResult.retainedManifests, ...nonDeletedExpired],
    expiredManifestsToDelete,
    latestManifest: destLatest ?? evalResult.latestManifest,
    safetyCheckPassed,
  };
}

export class RetentionService {
  private static readonly RETENTION_DAYS_WINDOW = 10;

  /**
   * Applies the single authoritative 10-day elapsed retention policy and per-destination PERMANENT_LATEST protection.
   * Restricts remote Google Drive deletion strictly to authorized IRM Pro files inside appDataFolder.
   */
  public async applyRetentionPolicy(params: {
    backups: BackupManifest[];
    accessToken?: string;
    nowIso?: string;
    retentionDaysWindow?: number;
    onDeleteBackup?: (manifest: BackupManifest) => Promise<void>;
  }): Promise<{
    retainedCount: number;
    purgedCount: number;
    permanentLatestId: string | null;
    permanentLatestIdsByDestination: Partial<Record<NormalizedBackupDestination, string>>;
    logs: string[];
  }> {
    const logs: string[] = [];
    if (!params.backups || params.backups.length === 0) {
      return {
        retainedCount: 0,
        purgedCount: 0,
        permanentLatestId: null,
        permanentLatestIdsByDestination: {},
        logs: ['لا توجد نسخ احتياطية لتنظيفها.'],
      };
    }

    const evalResult = evaluateAuthoritativeRetentionPolicyPure({
      manifests: params.backups,
      nowIso: params.nowIso || new Date().toISOString(),
      retentionDaysWindow: params.retentionDaysWindow ?? RetentionService.RETENTION_DAYS_WINDOW,
    });

    const byId = new Map<string, BackupManifest>();
    for (const item of [...evalResult.retainedManifests, ...evalResult.expiredManifests]) {
      byId.set(item.backupId, item);
    }

    // Synchronize caller's manifest objects in-place for status visibility
    for (const original of params.backups) {
      const evaluated = byId.get(original.backupId);
      if (evaluated) {
        original.isLatest = evaluated.isLatest;
        original.retentionStatus = evaluated.retentionStatus;
      }
    }

    const permanentLatestIdsByDestination: Partial<Record<NormalizedBackupDestination, string>> = {};
    for (const [dest, latest] of Object.entries(evalResult.latestManifestByDestination)) {
      if (latest) {
        permanentLatestIdsByDestination[dest as NormalizedBackupDestination] = latest.backupId;
        logs.push(`تم حماية أحدث نسخة موثقة (${latest.backupId}) لوجهة (${dest}) تحت قاعدة PERMANENT_LATEST.`);
      }
    }

    const permanentLatestId = evalResult.latestManifest ? evalResult.latestManifest.backupId : null;

    if (!permanentLatestId) {
      logs.push('تعذر العثور على نسخة احتياطية موثقة برمز VERIFIED ومكتملة. تم إيقاف أي حذف تلقائي لحماية البيانات.');
      return {
        retainedCount: evalResult.retainedManifests.length,
        purgedCount: 0,
        permanentLatestId: null,
        permanentLatestIdsByDestination,
        logs,
      };
    }

    let retainedCount = evalResult.retainedManifests.length;
    let purgedCount = 0;

    for (const expired of evalResult.expiredManifests) {
      const original = params.backups.find((b) => b.backupId === expired.backupId) || expired;
      const dest = normalizeBackupDestination(original.destination);

      try {
        if (original.googleDriveFileId && params.accessToken) {
          if (dest !== 'GOOGLE_DRIVE_APPDATA') {
            throw new Error(
              `تم تخطي الحذف السحابي للنسخة (${original.backupId}): الوجهة ليست appDataFolder.`
            );
          }
          if (original.databaseFileName && !isAuthorizedIrmAppDataFileName(original.databaseFileName)) {
            throw new Error(
              `تم تخطي الحذف السحابي للنسخة (${original.backupId}): اسم الملف (${original.databaseFileName}) لا يطابق نمط IRM Pro المعتمد.`
            );
          }
          await googleDriveService.deleteFile(original.googleDriveFileId, params.accessToken, {
            expectedFileName: original.databaseFileName || undefined,
          });
          if (original.googleDriveManifestFileId) {
            const expectedManifestName = original.databaseFileName
              ? original.databaseFileName.replace(/\.irmbak$/, '_Manifest.json')
              : undefined;
            await googleDriveService.deleteFile(original.googleDriveManifestFileId, params.accessToken, {
              expectedFileName: expectedManifestName,
            });
          }
          logs.push(`تم حذف النسخة المنتهية الصلاحية من Google Drive (${original.backupId}).`);
        }

        if (params.onDeleteBackup) {
          await params.onDeleteBackup(original);
        }

        original.retentionStatus = 'CLEANED_UP';
        purgedCount++;
      } catch (err: any) {
        original.retentionStatus = 'RETAINED';
        retainedCount++;
        logs.push(`تعذر حذف النسخة القديمة (${original.backupId}): ${err.message || err}`);
      }
    }

    return {
      retainedCount,
      purgedCount,
      permanentLatestId,
      permanentLatestIdsByDestination,
      logs,
    };
  }
}

export const retentionService = new RetentionService();
