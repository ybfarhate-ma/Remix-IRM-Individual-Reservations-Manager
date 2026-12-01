import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CloudOff,
  CloudUpload,
  Download,
  RefreshCw,
  Key,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileCheck,
  HardDrive,
  Clock,
  Database,
  History,
} from 'lucide-react';
import { googleDriveAuthService, type GoogleUserProfile } from '../services/googleDriveAuthService';
import { googleDriveService, type GoogleDriveFileItem } from '../services/googleDriveService';
import { type IrmbakManifest } from '../services/backupFormatEngine';
import { restoreService } from '../services/restoreService';
import { autoBackupScheduler } from '../services/autoBackupScheduler';
import { irmRepository } from '../repositories/irmRepository';
import { formatDateTime } from '../utils/formatDate';
import { triggerBlobDownload } from '../services/exportService';
import type { BackupManifest, GoogleDriveConnectionStatus } from '../types/irm';

export const BackupSettingsSection: React.FC = () => {
  const [connectionStatus, setConnectionStatus] = useState<GoogleDriveConnectionStatus>('DISCONNECTED');
  const [userProfile, setUserProfile] = useState<GoogleUserProfile | null>(null);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [useEncryption, setUseEncryption] = useState(true);

  const [isConnecting, setIsConnecting] = useState(false);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isListingDriveFiles, setIsListingDriveFiles] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const [driveFiles, setDriveFiles] = useState<GoogleDriveFileItem[]>([]);
  const [showDriveFilesModal, setShowDriveFilesModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [selectedDriveFile, setSelectedDriveFile] = useState<GoogleDriveFileItem | null>(null);
  const [selectedLocalFile, setSelectedLocalFile] = useState<File | null>(null);
  const [selectedHistoryBackup, setSelectedHistoryBackup] = useState<BackupManifest | null>(null);

  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' | 'warning' } | null>(
    null
  );

  const [lastBackupManifest, setLastBackupManifest] = useState<IrmbakManifest | BackupManifest | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupManifest[]>(() => irmRepository.getSnapshot().backupManifests || []);

  useEffect(() => {
    const syncFromRepo = () => {
      const snap = irmRepository.getSnapshot();
      setBackupHistory(snap.backupManifests || []);
      const token = googleDriveAuthService.getActiveToken();
      if (token && googleDriveAuthService.isAuthenticated()) {
        setConnectionStatus('CONNECTED');
        setUserProfile(
          googleDriveAuthService.getUserProfile() || { email: snap.googleDriveConfig?.connectedEmail || '' }
        );
      } else {
        setConnectionStatus(snap.googleDriveConfig?.connectionStatus === 'ERROR' ? 'ERROR' : 'DISCONNECTED');
        setUserProfile(null);
      }
    };
    syncFromRepo();
    return irmRepository.subscribe(syncFromRepo);
  }, []);

  const handleConnectGoogleDrive = async () => {
    setIsConnecting(true);
    setStatusMessage({ text: 'جارٍ الاتصال بـ Google OAuth 2.0...', type: 'info' });
    try {
      const { accessToken, profile } = await googleDriveAuthService.requestAccessToken();
      await irmRepository.connectGoogleDriveAccount(profile.email, accessToken);
      setConnectionStatus('CONNECTED');
      setUserProfile(profile);
      setStatusMessage({
        text: `تم ربط حساب Google بنجاح (${profile.email}). تم تفعيل الوصول المباشر إلى appDataFolder.`,
        type: 'success',
      });
    } catch (err: any) {
      setConnectionStatus('ERROR');
      setStatusMessage({
        text: err.message || 'فشل الاتصال بـ Google OAuth. يرجى التحقق من إعدادات VITE_GOOGLE_CLIENT_ID.',
        type: 'error',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectGoogleDrive = async () => {
    await googleDriveAuthService.disconnectAccount();
    await irmRepository.disconnectGoogleDriveAccount();
    setConnectionStatus('DISCONNECTED');
    setUserProfile(null);
    setAutoBackupEnabled(false);
    autoBackupScheduler.setAutoBackupEnabled(false);
    setStatusMessage({ text: 'تم فصل حساب Google Drive وإلغاء الرمز المحلي بنجاح.', type: 'info' });
  };

  const handleToggleAutoBackup = (enabled: boolean) => {
    if (enabled && connectionStatus !== 'CONNECTED') {
      setStatusMessage({ text: 'يرجى ربط حساب Google Drive أولاً قبل تفعيل الجدولة الدوريّة للنسخ السحابي.', type: 'warning' });
      return;
    }
    setAutoBackupEnabled(enabled);
    autoBackupScheduler.setAutoBackupEnabled(enabled);
    autoBackupScheduler.setPassphraseProvider(() => (useEncryption && passphrase ? passphrase : undefined));
    setStatusMessage({
      text: enabled
        ? 'تم تفعيل الجدولة التلقائية الدوريّة للنسخ السحابي إلى Google Drive (Debounce Idle).'
        : 'تم تعطيل الجدولة التلقائية السحابية.',
      type: 'info',
    });
  };

  const handleCreateBackupNow = async () => {
    const pass = useEncryption && passphrase.trim() !== '' ? passphrase.trim() : undefined;
    const shouldUploadToDrive = connectionStatus === 'CONNECTED' && Boolean(googleDriveAuthService.getActiveToken());

    if (shouldUploadToDrive && !pass) {
      setStatusMessage({
        text: 'يلزم تفعيل التشفير وإدخال كلمة مرور قوية قبل الرفع السحابي إلى Google Drive. لا يُسمح برفع نسخ غير مشفرة.',
        type: 'warning',
      });
      return;
    }

    setIsCreatingBackup(true);
    setStatusMessage({ text: 'جارٍ إنشاء حاوية النسخة الاحتياطية الموحدة (.irmbak) وحفظها محلياً...', type: 'info' });

    try {
      const { manifest, backupBlob } = await irmRepository.createAndStoreBackupArchive({
        passphrase: pass,
        uploadToDrive: shouldUploadToDrive,
      });

      setLastBackupManifest(manifest);
      triggerBlobDownload(backupBlob, manifest.databaseFileName);

      if (shouldUploadToDrive && manifest.verificationStatus !== 'VERIFIED') {
        setStatusMessage({
          text: `تم حفظ النسخة المشفرة محلياً (${manifest.databaseFileName}) بأمان، ولكن تعذر إتمام التحقق السحابي المباشر في Google Drive (PENDING_VERIFICATION). تم الحفاظ على جميع النسخ السابقة دون حذف.`,
          type: 'warning',
        });
      } else {
        setStatusMessage({
          text: `تم إنشاء وحفظ النسخة الموحدة (${manifest.databaseFileName} - ${(manifest.sizeBytes / 1024).toFixed(1)} KB) ببصمة SHA-256 (${manifest.sha256Checksum.slice(0, 14)}...)${
            manifest.destination === 'GOOGLE_DRIVE_APPDATA'
              ? ' ورفعها والتحقق من سلامتها في Google Drive appDataFolder.'
              : ' محلياً بنجاح.'
          }`,
          type: 'success',
        });
      }
    } catch (err: any) {
      setStatusMessage({ text: `فشل إنشاء النسخة الاحتياطية: ${err.message || err}`, type: 'error' });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const handleFetchDriveFiles = async () => {
    const token = googleDriveAuthService.getActiveToken();
    if (!token) {
      setStatusMessage({ text: 'يرجى ربط حساب Google Drive أولاً.', type: 'warning' });
      return;
    }
    setIsListingDriveFiles(true);
    try {
      const files = await googleDriveService.listAppDataBackups(token);
      setDriveFiles(files);
      setShowDriveFilesModal(true);
    } catch (err: any) {
      setStatusMessage({ text: `تعذر استرجاع ملفات Google Drive: ${err.message || err}`, type: 'error' });
    } finally {
      setIsListingDriveFiles(false);
    }
  };

  const handleSelectDriveFileForRestore = (file: GoogleDriveFileItem) => {
    setSelectedDriveFile(file);
    setSelectedLocalFile(null);
    setSelectedHistoryBackup(null);
    setShowDriveFilesModal(false);
    setShowRestoreModal(true);
  };

  const handleLocalFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedLocalFile(file);
      setSelectedDriveFile(null);
      setSelectedHistoryBackup(null);
      setShowRestoreModal(true);
    }
  };

  const handleSelectHistoryBackupForRestore = (manifest: BackupManifest) => {
    setSelectedHistoryBackup(manifest);
    setSelectedDriveFile(null);
    setSelectedLocalFile(null);
    setShowRestoreModal(true);
  };

  const handleExecuteRestore = async () => {
    setIsRestoring(true);
    setStatusMessage({ text: 'جارٍ قراءة وفحص واستعادة النسخة الاحتياطية عبر بروتوكول Staging الآمن...', type: 'info' });

    try {
      if (selectedHistoryBackup) {
        const res = await irmRepository.restoreSelectedBackup(
          selectedHistoryBackup.backupId,
          restorePassphrase.trim() || undefined
        );
        if (!res.success) {
          throw new Error(res.messageAr);
        }
        setShowRestoreModal(false);
        setSelectedHistoryBackup(null);
        setRestorePassphrase('');
        setStatusMessage({
          text: res.messageAr,
          type: 'success',
        });
        return;
      }

      let buffer: Uint8Array;

      if (selectedDriveFile) {
        const token = googleDriveAuthService.getActiveToken();
        if (!token) throw new Error('يرجى ربط حساب Google Drive لتنزيل النسخة.');
        buffer = await googleDriveService.downloadFileContent(selectedDriveFile.id, token);
      } else if (selectedLocalFile) {
        const arrayBuf = await selectedLocalFile.arrayBuffer();
        buffer = new Uint8Array(arrayBuf);
      } else {
        throw new Error('لم يتم تحديد أي ملف للاستعادة.');
      }

      const outcome = await restoreService.executeRestore({
        archiveBuffer: buffer,
        passphrase: restorePassphrase.trim() || undefined,
        activeSnapshot: irmRepository.getSnapshot(),
        commitStateCallback: async (nextState) => {
          await irmRepository.applyRestoredSnapshot(nextState);
        },
      });

      setShowRestoreModal(false);
      setSelectedDriveFile(null);
      setSelectedLocalFile(null);
      setRestorePassphrase('');

      setStatusMessage({
        text: outcome.messageAr,
        type: 'success',
      });
    } catch (err: any) {
      setStatusMessage({ text: `فشلت الاستعادة: ${err.message || err}`, type: 'error' });
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION HEADER */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-xl font-bold text-white flex flex-wrap items-center gap-2">
                <span>النسخ الاحتياطي الموحد (.irmbak) — المحلي وGoogle Drive</span>
                <span className="text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-normal border border-emerald-500/30">
                  Offline-First & AppData Scope
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                محرك نسخ احتياطي موحد يحفظ أرشيف البيانات والمرفقات محلياً مع خيار الرفع المشفر إلى Google Drive (`appDataFolder`).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connectionStatus === 'CONNECTED' ? (
              <button
                type="button"
                onClick={handleDisconnectGoogleDrive}
                className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium hover:bg-rose-500/30 transition flex items-center gap-2 cursor-pointer"
              >
                <CloudOff className="w-4 h-4" />
                فصل حساب Google
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogleDrive}
                disabled={isConnecting}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition flex items-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                {isConnecting ? 'جارٍ الربط...' : 'ربط حساب Google Drive'}
              </button>
            )}
          </div>
        </div>

        {/* CONNECTION STATUS BADGE & ACCOUNT PROFILE */}
        <div className="mt-6 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-400">حالة الاتصال السحابي:</span>
            {connectionStatus === 'CONNECTED' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                مرتبط بنجاح ({userProfile?.email || 'حساب Google مفعّل'})
              </span>
            ) : connectionStatus === 'ERROR' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                غير متصل / تعذر التحقق من OAuth
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                <CloudOff className="w-3.5 h-3.5" />
                غير مرتبط (النسخ محلي فقط)
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 text-slate-400">
            <span>النطاق: <code className="text-emerald-400 font-mono">drive.appdata</code></span>
            <span>نافذة الاحتفاظ: <strong className="text-white">أحدث 10 نسخ (PERMANENT_LATEST)</strong></span>
          </div>
        </div>
      </div>

      {/* STATUS NOTIFICATION BANNER */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 transition-all ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : statusMessage.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : statusMessage.type === 'warning'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
            {statusMessage.type === 'error' && <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />}
            {statusMessage.type === 'warning' && <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />}
            {statusMessage.type === 'info' && <RefreshCw className="w-4 h-4 shrink-0 text-blue-400 animate-spin" />}
            <span>{statusMessage.text}</span>
          </div>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white text-xs">
            إغلاق
          </button>
        </div>
      )}

      {/* CONTROLS & ENCRYPTION OPTIONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* BACKUP CREATION CARD */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white space-y-4">
          <h4 className="text-base font-bold flex items-center gap-2 text-white">
            <CloudUpload className="w-5 h-5 text-emerald-400" />
            إنشاء نسخة احتياطية موحدة (.irmbak)
          </h4>
          <p className="text-xs text-slate-400">
            تغليف وتشفير شجرة البيانات الـ 25 بالكامل مع المرفقات وبصمات SHA-256 لكل مرفق (PBKDF2 600,000 جولة + AES-256-GCM).
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                <input
                  type="checkbox"
                  checked={useEncryption}
                  onChange={(e) => setUseEncryption(e.target.checked)}
                  className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
                />
                تشفير النسخة بكلمة مرور (AES-256-GCM)
              </label>
            </div>

            {useEncryption && (
              <div className="space-y-1">
                <label className="text-xs text-slate-400 flex items-center gap-1">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  كلمة مرور التشفير الخاصة بالنسخة:
                </label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => {
                    setPassphrase(e.target.value);
                    autoBackupScheduler.setPassphraseProvider(() => e.target.value);
                  }}
                  placeholder="أدخل كلمة مرور قوية لتشفير الحاوية..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[10px] text-amber-400/80">
                  تنبيه: كلمة المرور لا تُحفظ في الكود أو السجلات. نسيانها يمنع فك تشفير النسخة نهائياً.
                </p>
              </div>
            )}

            <button
              type="button"
              data-testid="create-unified-backup-btn"
              onClick={handleCreateBackupNow}
              disabled={isCreatingBackup}
              className="w-full mt-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/30 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="w-4 h-4" />
              {isCreatingBackup ? 'جارٍ التشفير والحفظ...' : 'إنشاء نسخة احتياطية (.irmbak) الآن وتنزيلها'}
            </button>
          </div>
        </div>

        {/* AUTO-BACKUP SCHEDULER & DRIVE MANAGEMENT CARD */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white space-y-4">
          <h4 className="text-base font-bold flex items-center gap-2 text-white">
            <Clock className="w-5 h-5 text-blue-400" />
            الجدولة التلقائية واسترجاع الملفات
          </h4>
          <p className="text-xs text-slate-400">
            تفعيل الجدولة التلقائية الدوريّة لخمول المستخدم (Debounce Idle) واستعادة النسخ من ملف محلي أو من Google Drive.
          </p>

          <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-200">الجدولة الدوريّة التلقائية:</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBackupEnabled}
                  onChange={(e) => handleToggleAutoBackup(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              يقوم النظام بتتبع تغييرات البيانات (`isDirty`) ويجري نسخة احتياطية مشفرة واحدة على الأقل لكل جلسة عمل عند توقف المستخدم عن الكتابة لـ 5 دقائق.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleFetchDriveFiles}
              disabled={isListingDriveFiles || connectionStatus !== 'CONNECTED'}
              className="py-2.5 px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-medium text-xs transition flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <HardDrive className="w-4 h-4 text-blue-400 shrink-0" />
              <span>عرض نسخ Google Drive</span>
            </button>

            <label className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-xs transition flex items-center justify-center gap-2 cursor-pointer">
              <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>استعادة من ملف (.irmbak)</span>
              <input type="file" accept=".irmbak,.json" onChange={handleLocalFileSelected} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {/* LAST BACKUP SUMMARY & MANIFEST DETAILS */}
      {lastBackupManifest && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 text-white space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h5 className="text-xs font-bold text-slate-300 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-400" />
              سجل ومانيفست أحدث نسخة تم إنشاؤها:
            </h5>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              {lastBackupManifest.verificationStatus || 'VERIFIED'}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-slate-300">
            <div>
              <span className="text-slate-500 block text-[10px]">كود النسخة:</span>
              <strong className="font-mono text-emerald-400">{lastBackupManifest.backupId}</strong>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">تاريخ الإنشاء:</span>
              <span className="font-mono">{formatDateTime(lastBackupManifest.createdAt)}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">الحجم الإجمالي:</span>
              <span>
                {(
                  ((lastBackupManifest.sizeBytes ||
                    ('totalSizeBytes' in lastBackupManifest ? lastBackupManifest.totalSizeBytes : 0)) ??
                    0) / 1024
                ).toFixed(1)}{' '}
                KB
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">الوجهة والتخزين:</span>
              <span className="text-blue-400 font-medium">{lastBackupManifest.destination || 'LOCAL_ONLY'}</span>
            </div>
          </div>
        </div>
      )}

      {/* UNIFIED LOCAL & CLOUD BACKUP HISTORY TABLE */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#FAF8F5]">
          <h4 className="font-bold text-sm text-[#0F1D3A] flex items-center gap-2">
            <History className="w-4 h-4 text-[#6E1423]" />
            <span>سجل النسخ الاحتياطية المحفوظة ({backupHistory.length} نسخة — سياسة الاحتفاظ بأحدث 10 نسخ)</span>
          </h4>
          <span className="font-mono text-[11px] text-[#0D684E] font-bold">SHA-256 Verified Archives</span>
        </div>
        {backupHistory.length === 0 ? (
          <div className="p-6 text-center text-slate-500">
            لا توجد نسخ احتياطية مسجلة بعد. اضغط على «إنشاء نسخة احتياطية (.irmbak) الآن» لحفظ أول نسخة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  <th className="px-3.5 py-2.5">كود النسخة</th>
                  <th className="px-3.5 py-2.5">الملف</th>
                  <th className="px-3.5 py-2.5">التاريخ والوقت</th>
                  <th className="px-3.5 py-2.5">السجلات</th>
                  <th className="px-3.5 py-2.5">بصمة SHA-256</th>
                  <th className="px-3.5 py-2.5">الوجهة</th>
                  <th className="px-3.5 py-2.5">الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {backupHistory.map((item) => (
                  <tr key={item.backupId} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#6E1423]">
                      {item.backupId}
                      {item.isLatest && (
                        <span className="mr-1.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#0D684E] text-[10px]">
                          الأحدث
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[#0F1D3A]">{item.databaseFileName}</td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600">{formatDateTime(item.createdAt)}</td>
                    <td className="px-3.5 py-2.5 font-mono">{item.recordsCount}</td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-500 max-w-[140px] truncate">
                      {item.sha256Checksum}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px]">
                      {item.destination === 'GOOGLE_DRIVE_APPDATA' ? 'Google Drive + محلي' : 'تخزين محلي آمن'}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <button
                        type="button"
                        data-testid={`restore-history-btn-${item.backupId}`}
                        onClick={() => handleSelectHistoryBackupForRestore(item)}
                        className="px-3 py-1 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                      >
                        استعادة هذه النسخة
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: GOOGLE DRIVE FILES LIST */}
      {showDriveFilesModal && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDriveFilesModal(false);
          }}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col p-4 sm:p-6 text-white space-y-4 shadow-2xl my-auto overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-blue-400" />
                ملفات النسخ الاحتياطية في Google Drive (`appDataFolder`)
              </h3>
              <button
                type="button"
                onClick={() => setShowDriveFilesModal(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                إغلاق
              </button>
            </div>

            {driveFiles.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                <CloudOff className="w-8 h-8 mx-auto text-slate-600" />
                <p>لا توجد نسخ احتياطية مرفوعة في مجلد التطبيق المخصص حتى الآن.</p>
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {driveFiles.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-center justify-between hover:border-slate-600 transition"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                        <Database className="w-3.5 h-3.5 text-emerald-400" />
                        {file.name}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-3">
                        <span>التاريخ: {formatDateTime(file.createdTime)}</span>
                        <span>الحجم: {(file.size / 1024).toFixed(1)} KB</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectDriveFileForRestore(file)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      استعادة هذه النسخة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: RESTORE CONFIRMATION & PASSPHRASE */}
      {showRestoreModal && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRestoreModal(false);
          }}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-4 sm:p-6 text-white space-y-5 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                تأكيد استعادة بيانات النظام
              </h3>
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                إلغاء
              </button>
            </div>

            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 space-y-2">
              <p className="font-bold">تحذير أمان استعادة البيانات:</p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                سيتم تشغيل بروتوكول الاستعادة الوقائي (14-Step Staging Protocol). سيتم حفظ لقطة أمان وقائية (
                <code className="text-emerald-400 font-mono">BKP-SAFETY-TIMESTAMP</code>) في قاعدة البيانات المحلية للتراجع التلقائي عند حدوث أي خطأ.
              </p>
              {selectedHistoryBackup && (
                <p className="text-[11px] font-mono text-emerald-300">
                  النسخة المحددة: {selectedHistoryBackup.backupId} ({selectedHistoryBackup.databaseFileName})
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs text-slate-300 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                كلمة مرور فك تشفير النسخة (إن كانت مشفرة):
              </label>
              <input
                type="password"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
                placeholder="أدخل كلمة مرور النسخة..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs transition"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleExecuteRestore}
                disabled={isRestoring}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {isRestoring ? 'جارٍ الاستعادة...' : 'تأكيد واستعادة البيانات'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
