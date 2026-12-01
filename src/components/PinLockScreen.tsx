import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  irmRepository,
  type AuthBootstrapSummary,
  type PreAuthAccountStatusSummary,
} from '../repositories/irmRepository';

interface PinLockScreenProps {
  onUnlocked: () => void;
  businessName: string;
  professionalName: string;
  authBootstrap?: AuthBootstrapSummary;
}

type ScreenMode =
  | 'LOADING'
  | 'STORAGE_ERROR'
  | 'FIRST_RUN_SETUP'
  | 'RECOVERY_REQUIRED'
  | 'LOGIN'
  | 'MANDATORY_PIN_CHANGE'
  | 'RECOVERY';

function resolveDefaultModeFromBootstrap(bootstrap: AuthBootstrapSummary): ScreenMode {
  switch (bootstrap.state) {
    case 'LOADING':
      return 'LOADING';
    case 'STORAGE_ERROR':
      return 'STORAGE_ERROR';
    case 'SETUP_REQUIRED':
      return 'FIRST_RUN_SETUP';
    case 'RECOVERY_REQUIRED':
      return 'RECOVERY_REQUIRED';
    case 'LOGIN_REQUIRED':
    default:
      return 'LOGIN';
  }
}

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  onUnlocked,
  businessName,
  professionalName,
  authBootstrap: externalBootstrap,
}) => {
  const [bootstrapStatus, setBootstrapStatus] = useState<AuthBootstrapSummary>(
    () => externalBootstrap ?? irmRepository.getAuthBootstrapStatus()
  );
  const [mode, setMode] = useState<ScreenMode>(() =>
    resolveDefaultModeFromBootstrap(externalBootstrap ?? irmRepository.getAuthBootstrapStatus())
  );

  // Login state
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  // First-run admin setup state
  const [setupFullName, setSetupFullName] = useState<string>('');
  const [setupUsername, setSetupUsername] = useState<string>('admin');
  const [setupJobTitle, setSetupJobTitle] = useState<string>('المدير العام للنظام');
  const [setupPin, setSetupPin] = useState<string>('');
  const [setupConfirmPin, setSetupConfirmPin] = useState<string>('');

  // Mandatory PIN change state (after admin reset or forced rotation)
  const [currentPinForRotation, setCurrentPinForRotation] = useState<string>('');
  const [newRotatedPin, setNewRotatedPin] = useState<string>('');
  const [confirmRotatedPin, setConfirmRotatedPin] = useState<string>('');
  const [rotationReasonText, setRotationReasonText] = useState<string>('');

  // Hardened Recovery & RECOVERY_REQUIRED backup restore state
  const [recoveryMethod, setRecoveryMethod] = useState<'KEY' | 'BOUND_GOOGLE'>('KEY');
  const [recoveryCode, setRecoveryCode] = useState<string>('');
  const [recoveryNewPin, setRecoveryNewPin] = useState<string>('');
  const [recoveryConfirmPin, setRecoveryConfirmPin] = useState<string>('');
  const [recoveryBackupFile, setRecoveryBackupFile] = useState<File | null>(null);
  const [recoveryBackupPassphrase, setRecoveryBackupPassphrase] = useState<string>('');
  const [recoveryBackupKey, setRecoveryBackupKey] = useState<string>('');
  const [recoveryUseGoogleAuth, setRecoveryUseGoogleAuth] = useState<boolean>(false);
  const [authStatusTick, setAuthStatusTick] = useState<number>(0);

  const syncModeWithBootstrap = (nextBootstrap: AuthBootstrapSummary) => {
    setBootstrapStatus(nextBootstrap);
    setMode((prevMode) => {
      if (nextBootstrap.state === 'LOADING') return 'LOADING';
      if (nextBootstrap.state === 'STORAGE_ERROR') return 'STORAGE_ERROR';
      if (nextBootstrap.state === 'SETUP_REQUIRED') return 'FIRST_RUN_SETUP';
      if (nextBootstrap.state === 'RECOVERY_REQUIRED') {
        if (prevMode === 'LOGIN' || prevMode === 'RECOVERY') return prevMode;
        return 'RECOVERY_REQUIRED';
      }
      // LOGIN_REQUIRED: NEVER leave the user trapped in LOADING, STORAGE_ERROR, FIRST_RUN_SETUP, or RECOVERY_REQUIRED
      if (
        prevMode === 'LOADING' ||
        prevMode === 'STORAGE_ERROR' ||
        prevMode === 'FIRST_RUN_SETUP' ||
        prevMode === 'RECOVERY_REQUIRED'
      ) {
        return 'LOGIN';
      }
      return prevMode;
    });
    setAuthStatusTick((t) => t + 1);
  };

  const refreshPreAuthState = () => {
    syncModeWithBootstrap(irmRepository.getAuthBootstrapStatus());
  };

  useEffect(() => {
    syncModeWithBootstrap(irmRepository.getAuthBootstrapStatus());
    const unsub = irmRepository.subscribe(refreshPreAuthState);
    return unsub;
  }, []);

  useEffect(() => {
    if (externalBootstrap) {
      syncModeWithBootstrap(externalBootstrap);
    }
  }, [externalBootstrap?.state, externalBootstrap?.errorMessageAr]);

  const preAuthStatus: PreAuthAccountStatusSummary | null = useMemo(() => {
    if (!usernameInput.trim()) return null;
    return irmRepository.lookupPreAuthAccountStatus(usernameInput);
  }, [usernameInput, authStatusTick]);

  useEffect(() => {
    if (preAuthStatus?.isLocked && preAuthStatus.lockedRemainingSeconds > 0) {
      setLockoutSeconds(preAuthStatus.lockedRemainingSeconds);
    } else {
      setLockoutSeconds(0);
    }
  }, [preAuthStatus?.isLocked, preAuthStatus?.lockedUntil, preAuthStatus?.lockedRemainingSeconds]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          refreshPreAuthState();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmitLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const identifier = usernameInput.trim();
    if (!identifier) {
      setErrorMsg('يرجى إدخال اسم المستخدم.');
      return;
    }
    if (!pin.trim()) {
      setErrorMsg('يرجى إدخال كلمة المرور أو رمز PIN.');
      return;
    }

    setIsVerifying(true);
    try {
      const res = await irmRepository.verifyPinAndLogin(pin, identifier);
      if (!res.success) {
        setErrorMsg('اسم المستخدم أو كلمة المرور غير صحيحة.');
        setPin('');
        if (res.lockedSeconds && res.lockedSeconds > 0) {
          setLockoutSeconds(res.lockedSeconds);
        }
        return;
      }

      if (res.requiresPinChange) {
        setCurrentPinForRotation(pin);
        setPin('');
        setRotationReasonText(
          'تمت إعادة ضبط رمز الحماية لحسابك مؤخراً. يجب تعيين كلمة مرور أو رمز PIN شخصي جديد قبل الدخول.'
        );
        setMode('MANDATORY_PIN_CHANGE');
        return;
      }

      setPin('');
      setUsernameInput('');
      onUnlocked();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsVerifying(true);
    try {
      const res = await irmRepository.completeFirstRunAdminSetup({
        fullName: setupFullName,
        username: setupUsername,
        jobTitle: setupJobTitle,
        pin: setupPin,
        confirmPin: setupConfirmPin,
      });
      if (!res.success) {
        const latestBootstrap = irmRepository.getAuthBootstrapStatus();
        setBootstrapStatus(latestBootstrap);
        if (res.code === 'ADMIN_ALREADY_EXISTS' || latestBootstrap.state === 'LOGIN_REQUIRED') {
          setSetupPin('');
          setSetupConfirmPin('');
          setSuccessMsg(
            'يوجد بالفعل حساب مدير نظام نشط في قاعدة البيانات. تم نقلك إلى شاشة تسجيل الدخول — يرجى إدخال اسم المستخدم وكلمة المرور.'
          );
          setMode('LOGIN');
          return;
        }
        if (res.code === 'RECOVERY_REQUIRED' || latestBootstrap.state === 'RECOVERY_REQUIRED') {
          setSetupPin('');
          setSetupConfirmPin('');
          setErrorMsg(res.messageAr);
          setMode('RECOVERY_REQUIRED');
          return;
        }
        setErrorMsg(res.messageAr);
        return;
      }
      setSuccessMsg(res.messageAr);
      onUnlocked();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleNavigateToLoginFromSetup = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const latest = irmRepository.getAuthBootstrapStatus();
    setBootstrapStatus(latest);
    if (latest.state === 'SETUP_REQUIRED') {
      setErrorMsg(
        'لا توجد حسابات مسجّلة في قاعدة البيانات النظيفة بعد. يرجى إكمال إنشاء حساب مدير النظام للبدء.'
      );
      return;
    }
    if (latest.state === 'STORAGE_ERROR') {
      setMode('STORAGE_ERROR');
      return;
    }
    setMode('LOGIN');
  };

  const handleRetryDatabaseInit = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsVerifying(true);
    try {
      await irmRepository.init(true);
      refreshPreAuthState();
    } catch (err) {
      setBootstrapStatus(irmRepository.getAuthBootstrapStatus());
      setErrorMsg((err as Error).message || 'تعذر الوصول إلى قاعدة البيانات المحلية.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRestoreBackupDuringRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryBackupFile) {
      setErrorMsg('يرجى اختيار ملف نسخة احتياطية (.irmbak) أولاً.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsVerifying(true);
    try {
      const arrayBuf = await recoveryBackupFile.arrayBuffer();
      const res = await irmRepository.restoreBackupDuringRecovery({
        archiveBuffer: new Uint8Array(arrayBuf),
        passphrase: recoveryBackupPassphrase.trim() || undefined,
        recoveryKey: recoveryBackupKey.trim() || undefined,
        useBoundGoogleAuth: recoveryUseGoogleAuth,
      });
      if (!res.success) {
        setErrorMsg(res.messageAr);
        return;
      }
      setRecoveryBackupFile(null);
      setRecoveryBackupPassphrase('');
      setRecoveryBackupKey('');
      setRecoveryUseGoogleAuth(false);
      setSuccessMsg(res.messageAr);
      setBootstrapStatus(irmRepository.getAuthBootstrapStatus());
      setMode('LOGIN');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCompleteMandatoryPinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsVerifying(true);
    try {
      const res = await irmRepository.completeMandatoryPinChange(
        currentPinForRotation,
        newRotatedPin,
        confirmRotatedPin
      );
      if (!res.success) {
        setErrorMsg(res.messageAr);
        return;
      }
      setNewRotatedPin('');
      setConfirmRotatedPin('');
      setCurrentPinForRotation('');
      onUnlocked();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const identifier = usernameInput.trim();
    if (!identifier) {
      setErrorMsg('يرجى تحديد الحساب المستهدف للاسترداد.');
      return;
    }

    setIsVerifying(true);
    try {
      const res =
        recoveryMethod === 'KEY'
          ? await irmRepository.resetPinWithRecovery(
              recoveryCode,
              recoveryNewPin,
              recoveryConfirmPin,
              identifier
            )
          : await irmRepository.resetPinWithGoogleAuth(
              recoveryNewPin,
              recoveryConfirmPin,
              identifier
            );
      if (!res.success) {
        setErrorMsg(res.messageAr);
        return;
      }
      setSuccessMsg(res.messageAr);
      setRecoveryCode('');
      setRecoveryNewPin('');
      setRecoveryConfirmPin('');
      refreshPreAuthState();
      setMode('LOGIN');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="pin-lock-screen"
      className="min-h-screen w-full bg-[#0B152B] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden"
    >
      {/* Subtle Architectural Royal Velvet Grid Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(198,164,91,0.32), transparent 45%), radial-gradient(circle at 80% 80%, rgba(30,58,138,0.45), transparent 50%)',
        }}
      />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden shadow-2xl border border-[#C6A45B]/25 bg-[#F8F7F4]">
        {/* Right Identity & Security Posture Column */}
        <div className="lg:col-span-5 bg-[#0F1D3A] text-white p-6 sm:p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-l border-[#C6A45B]/20">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-[#C6A45B]/15 border border-[#C6A45B]/40 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6 text-[#C6A45B]" />
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-[#C6A45B] uppercase">
                  IRM PRO ENTERPRISE
                </div>
                <h1 className="text-base font-bold text-white leading-snug">{businessName}</h1>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed mb-6">{professionalName}</p>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="font-semibold text-[#E8D5A3] flex items-center gap-2 mb-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>بوابة مصادقة محلية محمية 100%</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  يعمل النظام بنمط Offline-First مع اشتقاق مفاتيح PBKDF2-HMAC-SHA256 بواقع 600,000 دورة وقفل أمني تدريجي ضد المحاولات الخاطئة.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="font-semibold text-white flex items-center gap-2 mb-1">
                  <UserCheck className="w-3.5 h-3.5 text-[#C6A45B]" />
                  <span>جلسات موثّقة وصلاحيات دقيقة</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  كل عملية مالية أو إدارية مرتبطة بهوية المستخدم المصادق عليه ومجموعة صلاحياته وتُوثَّق في سجل التدقيق المحلي.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
            <span>البيانات محلية بالكامل على الجهاز</span>
            <span className="font-mono text-[#C6A45B]">PBKDF2 · 600K</span>
          </div>
        </div>

        {/* Left Interactive Auth Workspace */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center bg-[#F8F7F4]">
          {/* DATABASE INITIALIZATION LOADING STATE */}
          {mode === 'LOADING' && (
            <div className="py-12 text-center space-y-4" data-testid="auth-loading-state">
              <div className="w-12 h-12 mx-auto rounded-xl bg-[#0F1D3A] text-[#C6A45B] flex items-center justify-center">
                <Database className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F1D3A]">جارٍ تهيئة قاعدة البيانات المحلية...</h2>
                <p className="text-xs text-slate-600 mt-1">
                  يتم الآن قراءة الحالة الفعلية لقاعدة البيانات المحلية بأمان قبل عرض شاشة المصادقة.
                </p>
              </div>
            </div>
          )}

          {/* DATABASE STORAGE ERROR STATE (RECOVERABLE WITHOUT CLEARING DATA) */}
          {mode === 'STORAGE_ERROR' && (
            <div className="space-y-4" data-testid="auth-storage-error-state">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F1D3A]">تعذر قراءة قاعدة البيانات المحلية</h2>
                  <p className="text-xs text-slate-600">
                    تم إيقاف الإعداد الأولي حمايةً لبياناتك القائمة، ولن يتم مسح أي بيانات محلية.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed">
                {errorMsg || bootstrapStatus.errorMessageAr || 'حدث خطأ أثناء فتح قاعدة البيانات المحلية (IndexedDB / SQLite).'}
              </div>

              <button
                type="button"
                data-testid="retry-db-init-btn"
                disabled={isVerifying}
                onClick={handleRetryDatabaseInit}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-[#C6A45B] ${isVerifying ? 'animate-spin' : ''}`} />
                <span>{isVerifying ? 'جارٍ إعادة المحاولة...' : 'إعادة المحاولة لفتح قاعدة البيانات'}</span>
              </button>
            </div>
          )}

          {/* AUTHORIZED RECOVERY REQUIRED (INITIALIZED DB WITH NO ACTIVE ADMIN) */}
          {mode === 'RECOVERY_REQUIRED' && (
            <div className="space-y-4" data-testid="auth-recovery-required-state">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F1D3A]">يلزم استرداد موثّق للنظام</h2>
                  <p className="text-xs text-slate-600">
                    تم اكتشاف قاعدة بيانات مهيأة مسبقاً بدون حساب مدير نظام نشط. الإعداد الأولي غير متاح حمايةً للسجلات القائمة.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleRestoreBackupDuringRecovery} className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-[#0F1D3A] flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#C6A45B]" />
                  <span>استعادة نسخة احتياطية مشفرة موثّقة (.irmbak)</span>
                </div>
                <input
                  type="file"
                  accept=".irmbak"
                  onChange={(e) => setRecoveryBackupFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-600 file:ml-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0F1D3A] file:text-white"
                />
                <input
                  type="password"
                  required
                  value={recoveryBackupPassphrase}
                  onChange={(e) => setRecoveryBackupPassphrase(e.target.value)}
                  placeholder="كلمة مرور تشفير النسخة الاحتياطية (AES-256-GCM — مطلوبة) *"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={recoveryBackupKey}
                  onChange={(e) => setRecoveryBackupKey(e.target.value)}
                  placeholder="مفتاح الاسترداد لمدير النظام (IRM-XXXX-...) إذا لم تكن النسخة مسجّلة"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-mono text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={recoveryUseGoogleAuth}
                    onChange={(e) => setRecoveryUseGoogleAuth(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F1D3A] focus:ring-[#C6A45B]"
                  />
                  <span>التفويض بحساب Google المالك المرتبط بالتثبيت (بدلاً من مفتاح الاسترداد)</span>
                </label>
                <button
                  type="submit"
                  disabled={isVerifying || !recoveryBackupFile || !recoveryBackupPassphrase.trim()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-xs disabled:opacity-50"
                >
                  {isVerifying ? 'جارٍ التحقق المشفر والتفويض واستعادة النسخة...' : 'التحقق واستعادة قاعدة البيانات'}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  data-testid="recovery-go-to-login-btn"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('LOGIN');
                  }}
                  className="py-2 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-[#0F1D3A]"
                >
                  الانتقال إلى تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('RECOVERY');
                  }}
                  className="text-xs font-semibold text-[#0F1D3A] hover:text-[#9A7A32] flex items-center gap-1"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>استرداد الرقم السري لحساب قائم</span>
                </button>
              </div>
            </div>
          )}

          {/* FIRST-RUN ADMINISTRATOR SETUP */}
          {mode === 'FIRST_RUN_SETUP' && bootstrapStatus.state === 'SETUP_REQUIRED' && (
            <form onSubmit={handleFirstRunSetup} className="space-y-4" data-testid="first-run-admin-form">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#0F1D3A] text-[#C6A45B] flex items-center justify-center">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F1D3A]">الإعداد الأولي لمدير النظام</h2>
                  <p className="text-xs text-slate-600">
                    لا يوجد حساب مدير نظام بعد. أنشئ حساب المدير الرئيسي برقم سري شخصي قوي للبدء.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={setupFullName}
                    onChange={(e) => setSetupFullName(e.target.value)}
                    placeholder="مثال: يوسف بن فرحات"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اسم المستخدم *</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-[#0F1D3A] font-mono focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">المسمى الوظيفي</label>
                <input
                  type="text"
                  value={setupJobTitle}
                  onChange={(e) => setSetupJobTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    كلمة المرور أو رمز PIN (4–32 خانة) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={setupPin}
                    onChange={(e) => setSetupPin(e.target.value)}
                    placeholder="أدخل كلمة مرور أو رمزاً سرياً غير افتراضي"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تأكيد كلمة المرور / PIN *</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={setupConfirmPin}
                    onChange={(e) => setSetupConfirmPin(e.target.value)}
                    placeholder="أعد إدخال كلمة المرور أو الرمز السري"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {isVerifying ? 'جارٍ التشفير وإنشاء حساب المدير...' : 'إنشاء حساب مدير النظام والدخول'}
              </button>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  data-testid="first-run-go-to-login-btn"
                  onClick={handleNavigateToLoginFromSetup}
                  className="text-[#0F1D3A] hover:text-[#9A7A32] font-semibold"
                >
                  الانتقال إلى تسجيل الدخول
                </button>
                <span className="text-[11px] text-slate-500">في حال وجود حساب مدير مسجّل مسبقاً</span>
              </div>
            </form>
          )}

          {/* MANDATORY PIN CHANGE */}
          {mode === 'MANDATORY_PIN_CHANGE' && (
            <form
              onSubmit={handleCompleteMandatoryPinChange}
              className="space-y-4"
              data-testid="mandatory-pin-change-form"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F1D3A]">تعيين رقم سري جديد إلزامي</h2>
                  <p className="text-xs text-slate-600">{rotationReasonText}</p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  كلمة المرور أو رمز PIN الجديد (4–32 خانة، غير افتراضي) *
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  maxLength={32}
                  value={newRotatedPin}
                  onChange={(e) => setNewRotatedPin(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">تأكيد كلمة المرور / الرمز الجديد *</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  maxLength={32}
                  value={confirmRotatedPin}
                  onChange={(e) => setConfirmRotatedPin(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-sm transition-colors disabled:opacity-60"
                >
                  {isVerifying ? 'جارٍ حفظ الرقم السري الجديد...' : 'حفظ الرقم السري والمتابعة'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await irmRepository.logout('إلغاء تغيير الرقم السري الإلزامي');
                    setMode('LOGIN');
                  }}
                  className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-sm font-medium"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {/* UNIFIED AUTHENTICATION INTERFACE */}
          {mode === 'LOGIN' && (bootstrapStatus.state === 'LOGIN_REQUIRED' || bootstrapStatus.state === 'RECOVERY_REQUIRED') && (
            <form onSubmit={handleSubmitLogin} className="space-y-5" data-testid="pin-login-form">
              <div>
                <h2 className="text-lg font-bold text-[#0F1D3A]">تسجيل الدخول للنظام</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  أدخل اسم المستخدم وكلمة المرور أو رمز PIN للوصول إلى مساحة العمل الآمنة.
                </p>
              </div>

              {successMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  data-testid="pin-login-error"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Username Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">اسم المستخدم (Username)</label>
                <input
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  data-testid="login-username-input"
                  value={usernameInput}
                  onChange={(e) => {
                    setUsernameInput(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="أدخل اسم المستخدم"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                />
              </div>

              {lockoutSeconds > 0 && (
                <div
                  data-testid="pin-lockout-banner"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    الحساب مقفل مؤقتاً. يمكنك إعادة المحاولة بعد
                  </span>
                  <span className="font-mono font-bold" dir="ltr">{formatCountdown(lockoutSeconds)}</span>
                </div>
              )}

              {/* Unified Password / PIN Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  كلمة المرور أو رمز PIN
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    data-testid="pin-password-input"
                    value={pin}
                    disabled={isVerifying || lockoutSeconds > 0}
                    onChange={(e) => {
                      setPin(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="أدخل كلمة المرور أو رمز PIN"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-base text-[#0F1D3A] focus:outline-none focus:ring-2 focus:ring-[#C6A45B] disabled:bg-slate-100 pr-16"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 text-xs font-medium px-2 py-1 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                  >
                    {showPassword ? 'إخفاء' : 'إظهار'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                data-testid="pin-login-submit"
                disabled={isVerifying || lockoutSeconds > 0 || !pin.trim()}
                className="w-full py-3 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Lock className="w-4 h-4 text-[#C6A45B]" />
                <span>{isVerifying ? 'جارٍ التحقق المشفر (PBKDF2-600K)...' : 'تسجيل الدخول وفتح الجلسة'}</span>
              </button>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  data-testid="open-recovery-button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setRecoveryMethod(
                      preAuthStatus?.hasRecoveryKey
                        ? 'KEY'
                        : preAuthStatus?.hasBoundGoogleEmail
                        ? 'BOUND_GOOGLE'
                        : 'KEY'
                    );
                    setMode('RECOVERY');
                  }}
                  className="text-[#0F1D3A] hover:text-[#9A7A32] font-semibold flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>نسيت الرقم السري؟ استرداد موثق</span>
                </button>
                <span className="text-[11px] text-slate-500">لا يوجد دخول ضيف أو تجاوز للمصادقة</span>
              </div>

            </form>
          )}

          {/* HARDENED PIN RECOVERY */}
          {mode === 'RECOVERY' && (
            <form onSubmit={handleRecoverySubmit} className="space-y-4" data-testid="pin-recovery-form">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#0F1D3A]">استرداد الرقم السري الموثّق</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    الحساب المستهدف: <span className="font-semibold text-[#0F1D3A]" dir="ltr">{usernameInput.trim() || 'غير محدد'}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('LOGIN');
                    setErrorMsg(null);
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-[#0F1D3A] flex items-center gap-1"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>العودة للدخول</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Recovery Method Selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryMethod('KEY');
                    setErrorMsg(null);
                  }}
                  className={`p-3 rounded-xl border text-right text-xs transition-colors ${
                    recoveryMethod === 'KEY'
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#C6A45B]" />
                    <span>مفتاح الاسترداد لمرة واحدة</span>
                  </div>
                  <div className={`text-[10px] mt-1 ${recoveryMethod === 'KEY' ? 'text-slate-300' : 'text-slate-500'}`}>
                    {preAuthStatus?.hasRecoveryKey ? 'مفعّل لهذا الحساب' : 'يتطلب إدخال اسم المستخدم للتحقق'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!preAuthStatus?.hasBoundGoogleEmail}
                  onClick={() => {
                    setRecoveryMethod('BOUND_GOOGLE');
                    setErrorMsg(null);
                  }}
                  className={`p-3 rounded-xl border text-right text-xs transition-colors disabled:opacity-50 ${
                    recoveryMethod === 'BOUND_GOOGLE'
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#C6A45B]" />
                    <span>حساب Google المرتبط</span>
                  </div>
                  <div className={`text-[10px] mt-1 ${recoveryMethod === 'BOUND_GOOGLE' ? 'text-slate-300' : 'text-slate-500'}`}>
                    {preAuthStatus?.maskedBoundGoogleEmail || 'غير مرتبط بحساب Google'}
                  </div>
                </button>
              </div>

              {recoveryMethod === 'KEY' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    مفتاح الاسترداد الفريد (يُبطل فور استخدامه) *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="IRM-XXXX-XXXX-XXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">كلمة المرور أو رمز PIN الجديد *</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={recoveryNewPin}
                    onChange={(e) => setRecoveryNewPin(e.target.value)}
                    placeholder="4–32 خانة"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">تأكيد كلمة المرور / الرمز الجديد *</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={recoveryConfirmPin}
                    onChange={(e) => setRecoveryConfirmPin(e.target.value)}
                    placeholder="تأكيد كلمة المرور"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#C6A45B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F1D3A] hover:bg-[#192D56] text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {isVerifying
                  ? 'جارٍ التحقق وإعادة التعيين...'
                  : recoveryMethod === 'KEY'
                  ? 'التحقق من المفتاح وتعيين الرقم السري الجديد'
                  : 'المصادقة بحساب Google المرتبط وإعادة التعيين'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
