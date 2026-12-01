import { BackupFormatEngine, type ArchiveVerificationProof } from './backupFormatEngine';
import { CryptoUtils } from '../utils/cryptoUtils';

export interface GoogleDriveFileItem {
  id: string;
  name: string;
  size: number;
  createdTime: string;
  modifiedTime?: string;
  description?: string;
  sha256Checksum?: string;
  md5Checksum?: string;
  parents?: string[];
  trashed?: boolean;
}

const AUTHORIZED_IRM_BACKUP_FILE_RE = /^IRM_Pro_Backup_[A-Za-z0-9_.-]+\.(irmbak|db)$/;
const AUTHORIZED_IRM_MANIFEST_FILE_RE = /^IRM_Pro_Backup_[A-Za-z0-9_.-]+_Manifest\.json$/;

export function isAuthorizedIrmAppDataFileName(fileName: string | undefined | null): boolean {
  if (!fileName || typeof fileName !== 'string') return false;
  return AUTHORIZED_IRM_BACKUP_FILE_RE.test(fileName) || AUTHORIZED_IRM_MANIFEST_FILE_RE.test(fileName);
}

export class GoogleDriveService {
  private async fetchAppDataFileMetadata(
    fileId: string,
    accessToken: string
  ): Promise<GoogleDriveFileItem | null> {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?spaces=appDataFolder&fields=id,name,size,createdTime,modifiedTime,description,sha256Checksum,md5Checksum,parents,trashed`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (response.status === 401) {
      throw new Error('UNAUTHORIZED_EXPIRED_TOKEN');
    }
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`تعذر التحقق من بيانات الملف السحابي في Google Drive (HTTP ${response.status}).`);
    }

    const meta = await response.json();
    if (!meta || !meta.id) return null;
    return {
      id: String(meta.id),
      name: String(meta.name || ''),
      size: Number(meta.size || 0),
      createdTime: meta.createdTime || new Date().toISOString(),
      modifiedTime: meta.modifiedTime,
      description: meta.description,
      sha256Checksum: meta.sha256Checksum,
      md5Checksum: meta.md5Checksum,
      parents: Array.isArray(meta.parents) ? meta.parents : undefined,
      trashed: Boolean(meta.trashed),
    };
  }

  /**
   * FINAL-02: Verifies that a remote file exists in appDataFolder, is not trashed,
   * matches expected filename/size, and matches expected SHA-256 via server-computed
   * sha256Checksum AND/OR actual downloaded remote bytes (never trusting description/appProperties alone).
   */
  public async verifyRemoteBackupIntegrity(params: {
    fileId: string;
    expectedFileName: string;
    expectedSha256: string;
    expectedSizeBytes?: number;
    accessToken: string;
    initialMetadata?: Partial<GoogleDriveFileItem>;
  }): Promise<{
    verified: boolean;
    remoteSha256: string;
    reasonAr?: string;
  }> {
    try {
      if (!params.fileId || !params.expectedSha256) {
        return { verified: false, remoteSha256: '', reasonAr: 'معرف الملف السحابي أو البصمة المتوقعة مفقودة.' };
      }

      const expectedShaLower = params.expectedSha256.trim().toLowerCase();

      // Step 1: Verify metadata & appDataFolder scope
      let meta: GoogleDriveFileItem | null = null;
      try {
        meta = await this.fetchAppDataFileMetadata(params.fileId, params.accessToken);
      } catch (err: any) {
        if (err?.message === 'UNAUTHORIZED_EXPIRED_TOKEN') throw err;
        meta = null;
      }

      const effectiveMeta = meta || (params.initialMetadata as GoogleDriveFileItem | undefined);
      if (!effectiveMeta || !effectiveMeta.id || effectiveMeta.id !== params.fileId) {
        return { verified: false, remoteSha256: '', reasonAr: 'تعذر تأكيد وجود الملف داخل appDataFolder.' };
      }
      if (effectiveMeta.trashed) {
        return { verified: false, remoteSha256: '', reasonAr: 'الملف السحابي محذوف (trashed).' };
      }
      if (effectiveMeta.name && effectiveMeta.name !== params.expectedFileName) {
        return {
          verified: false,
          remoteSha256: '',
          reasonAr: `تعارض اسم الملف السحابي (${effectiveMeta.name}) مع المتوقع (${params.expectedFileName}).`,
        };
      }
      if (
        typeof params.expectedSizeBytes === 'number' &&
        params.expectedSizeBytes > 0 &&
        effectiveMeta.size > 0 &&
        effectiveMeta.size !== params.expectedSizeBytes
      ) {
        return {
          verified: false,
          remoteSha256: effectiveMeta.sha256Checksum || '',
          reasonAr: `تعارض حجم الملف السحابي (${effectiveMeta.size}) مع الحجم المحلي (${params.expectedSizeBytes}).`,
        };
      }

      // If Drive API returned server-computed sha256Checksum and it mismatches, reject immediately
      if (effectiveMeta.sha256Checksum) {
        const serverShaLower = effectiveMeta.sha256Checksum.trim().toLowerCase();
        if (serverShaLower !== expectedShaLower) {
          return {
            verified: false,
            remoteSha256: serverShaLower,
            reasonAr: 'عدم تطابق بصمة SHA-256 السحابية من الخادم مع بصمة الأرشيف المحلي.',
          };
        }
      }

      // Step 2: Download remote file bytes and compute SHA-256 directly to prove real remote content integrity
      const remoteBytes = await this.downloadFileContent(params.fileId, params.accessToken);
      if (!remoteBytes || remoteBytes.byteLength === 0) {
        return { verified: false, remoteSha256: '', reasonAr: 'محتوى الملف المنزل من Google Drive فارغ.' };
      }
      if (
        typeof params.expectedSizeBytes === 'number' &&
        params.expectedSizeBytes > 0 &&
        remoteBytes.byteLength !== params.expectedSizeBytes
      ) {
        return {
          verified: false,
          remoteSha256: '',
          reasonAr: 'حجم البيانات المنزلة من Google Drive لا يطابق حجم الأرشيف المحلي.',
        };
      }

      const computedRemoteSha = (await CryptoUtils.computeSha256(remoteBytes)).toLowerCase();
      if (computedRemoteSha !== expectedShaLower) {
        return {
          verified: false,
          remoteSha256: computedRemoteSha,
          reasonAr: 'بصمة SHA-256 الفعلية لمحتوى الملف في Google Drive لا تطابق الأرشيف المحلي.',
        };
      }

      return {
        verified: true,
        remoteSha256: computedRemoteSha,
      };
    } catch (err: any) {
      if (err?.message === 'UNAUTHORIZED_EXPIRED_TOKEN') throw err;
      return {
        verified: false,
        remoteSha256: '',
        reasonAr: err?.message || 'فشل التحقق الفعلي من سلامة النسخة السحابية.',
      };
    }
  }

  /**
   * Uploads binary .irmbak file to user's personal Google Drive appDataFolder via multipart upload API.
   * - Enforces BackupFormatEngine full cryptographic verification BEFORE any network request.
   * - Verifies actual remote file existence, metadata, and SHA-256 content AFTER upload.
   * - Never returns VERIFIED unless remote verification succeeds.
   */
  public async uploadBackupToAppData(params: {
    fileName: string;
    binaryBuffer: Uint8Array;
    accessToken: string;
    passphrase?: string;
    verificationProof?: ArchiveVerificationProof;
    manifestJson?: string;
    expectedSha256?: string;
  }): Promise<{
    fileId: string;
    manifestFileId?: string;
    createdTime: string;
    verifiedSha256: string;
    remoteVerified: boolean;
    verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION';
    failureReasonAr?: string;
  }> {
    const verification = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
      binaryBuffer: params.binaryBuffer,
      passphrase: params.passphrase,
      verificationProof: params.verificationProof,
      expectedSha256: params.expectedSha256,
      manifestJson: params.manifestJson,
    });

    if (!AUTHORIZED_IRM_BACKUP_FILE_RE.test(params.fileName)) {
      throw new Error(
        `رفض الرفع: اسم ملف النسخة الاحتياطية (${params.fileName}) لا يطابق الصيغة الموحدة المعتمدة (IRM_Pro_Backup_*.irmbak).`
      );
    }

    const boundary = `irm_drive_boundary_${Date.now()}`;
    const metadata = {
      name: params.fileName,
      parents: ['appDataFolder'],
      description: `IRM Pro Encrypted Backup (.irmbak) | backupId=${verification.backupId}`,
    };

    const backupBlob = new Blob(
      [
        params.binaryBuffer.buffer.slice(
          params.binaryBuffer.byteOffset,
          params.binaryBuffer.byteOffset + params.binaryBuffer.byteLength
        ) as ArrayBuffer,
      ],
      { type: 'application/octet-stream' }
    );

    const metaPart = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
          metadata
        )}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ],
      { type: 'text/plain' }
    );
    const closePart = new Blob([`\r\n--${boundary}--`], { type: 'text/plain' });

    const multipartBody = new Blob([metaPart, backupBlob, closePart], {
      type: `multipart/related; boundary=${boundary}`,
    });

    const response = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&spaces=appDataFolder&fields=id,name,size,createdTime,parents,sha256Checksum,md5Checksum,trashed',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
        body: multipartBody,
      }
    );

    if (response.status === 401) {
      throw new Error('UNAUTHORIZED_EXPIRED_TOKEN');
    }

    if (response.status === 403) {
      throw new Error('ACCESS_DENIED_DRIVE_SCOPE');
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`فشل الرفع إلى Google Drive (HTTP ${response.status}): ${errText}`);
    }

    const driveResult = await response.json();
    const fileId = driveResult?.id;
    if (!fileId || typeof fileId !== 'string') {
      throw new Error('استجابة Google Drive غير صالحة: معرف الملف السحابي مفقود.');
    }
    const createdTime = driveResult.createdTime || new Date().toISOString();

    let manifestFileId: string | undefined;

    if (params.manifestJson) {
      const manifestFileName = params.fileName.replace(/\.irmbak$/, '_Manifest.json');
      const manifestMetadata = {
        name: manifestFileName,
        parents: ['appDataFolder'],
      };
      const manifestBlob = new Blob([params.manifestJson], { type: 'application/json' });
      const mMetaPart = new Blob(
        [
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
            manifestMetadata
          )}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
        ],
        { type: 'text/plain' }
      );
      const mMultipartBody = new Blob([mMetaPart, manifestBlob, closePart], {
        type: `multipart/related; boundary=${boundary}`,
      });

      const mResponse = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&spaces=appDataFolder&fields=id,name,createdTime',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.accessToken}`,
          },
          body: mMultipartBody,
        }
      );

      if (mResponse.ok) {
        const mResult = await mResponse.json();
        manifestFileId = mResult.id;
      }
    }

    const remoteCheck = await this.verifyRemoteBackupIntegrity({
      fileId,
      expectedFileName: params.fileName,
      expectedSha256: verification.actualSha256,
      expectedSizeBytes: params.binaryBuffer.byteLength,
      accessToken: params.accessToken,
      initialMetadata: {
        id: fileId,
        name: driveResult.name,
        size: Number(driveResult.size || 0),
        createdTime,
        sha256Checksum: driveResult.sha256Checksum,
        md5Checksum: driveResult.md5Checksum,
        parents: driveResult.parents,
        trashed: driveResult.trashed,
      },
    });

    if (!remoteCheck.verified) {
      return {
        fileId,
        manifestFileId,
        createdTime,
        verifiedSha256: '',
        remoteVerified: false,
        verificationStatus: 'PENDING_VERIFICATION',
        failureReasonAr: remoteCheck.reasonAr || 'تعذر تأكيد تطابق الملف السحابي مع الأرشيف المحلي.',
      };
    }

    return {
      fileId,
      manifestFileId,
      createdTime,
      verifiedSha256: remoteCheck.remoteSha256,
      remoteVerified: true,
      verificationStatus: 'VERIFIED',
    };
  }

  /**
   * Lists authorized IRM Pro backup files stored inside user's Google Drive appDataFolder.
   */
  public async listAppDataBackups(accessToken: string): Promise<GoogleDriveFileItem[]> {
    const url =
      'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,size,createdTime,modifiedTime,description,sha256Checksum,md5Checksum,parents,trashed)&pageSize=100&orderBy=createdTime%20desc';

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (response.status === 401) {
      throw new Error('UNAUTHORIZED_EXPIRED_TOKEN');
    }

    if (!response.ok) {
      throw new Error(`تعذر استرجاع قائمة ملفات Google Drive (HTTP ${response.status}).`);
    }

    const data = await response.json();
    const files: any[] = data.files || [];

    return files
      .filter((f) => !f.trashed && AUTHORIZED_IRM_BACKUP_FILE_RE.test(String(f.name || '')))
      .map((f) => ({
        id: f.id,
        name: f.name,
        size: Number(f.size || 0),
        createdTime: f.createdTime || new Date().toISOString(),
        modifiedTime: f.modifiedTime,
        description: f.description,
        sha256Checksum: f.sha256Checksum,
        md5Checksum: f.md5Checksum,
        parents: Array.isArray(f.parents) ? f.parents : undefined,
        trashed: Boolean(f.trashed),
      }));
  }

  /**
   * Downloads binary file content from Google Drive appDataFolder by file ID.
   */
  public async downloadFileContent(fileId: string, accessToken: string): Promise<Uint8Array> {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (response.status === 401) {
      throw new Error('UNAUTHORIZED_EXPIRED_TOKEN');
    }

    if (response.status === 404) {
      throw new Error('الملف غير موجود في Google Drive appDataFolder.');
    }

    if (!response.ok) {
      throw new Error(`فشل تنزيل ملف النسخة الاحتياطية من Google Drive (HTTP ${response.status}).`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return new Uint8Array(arrayBuffer);
  }

  /**
   * FINAL-03 Guarded Delete:
   * Strictly restricts remote deletion to authorized IRM Pro backup/manifest files inside appDataFolder.
   */
  public async deleteFile(
    fileId: string,
    accessToken: string,
    options?: { expectedFileName?: string }
  ): Promise<boolean> {
    if (!fileId || !accessToken) return false;

    const meta = await this.fetchAppDataFileMetadata(fileId, accessToken);
    if (!meta) {
      return false;
    }
    if (!isAuthorizedIrmAppDataFileName(meta.name)) {
      throw new Error(
        `رفض الحذف السحابي: الملف (${meta.name}) ليس ملف نسخة احتياطية أو مانيفست معتمد لـ IRM Pro داخل appDataFolder.`
      );
    }
    if (options?.expectedFileName && meta.name !== options.expectedFileName) {
      throw new Error(
        `رفض الحذف السحابي: اسم الملف السحابي (${meta.name}) لا يطابق الاسم المتوقع (${options.expectedFileName}).`
      );
    }

    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?spaces=appDataFolder`;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    return response.ok || response.status === 404;
  }
}

export const googleDriveService = new GoogleDriveService();
