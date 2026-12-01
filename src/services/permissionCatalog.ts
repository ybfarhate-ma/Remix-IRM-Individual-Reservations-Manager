import { NavigationModuleId, Permission, PermissionActionCategory, Role } from '../types/irm';

export type PermissionCatalogModuleKey =
  | 'RESERVATIONS_AND_SUPPLIER_REQUESTS'
  | 'CONTRACTS_AND_INVENTORY'
  | 'FINANCE_AND_INVOICES'
  | 'CASH_BANKS_AND_EXPENSES'
  | 'COMMISSIONS'
  | 'TAXES_AND_LIABILITIES'
  | 'CUSTOMERS_SUPPLIERS_AND_HOTELS'
  | 'DOCUMENTS_REPORTS_AND_EXPORTS'
  | 'ARCHIVE'
  | 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT';

export interface PermissionCatalogModuleMeta {
  key: PermissionCatalogModuleKey;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
}

export const PERMISSION_ACTION_CATEGORY_LABELS_AR: Record<PermissionActionCategory, string> = {
  VIEW: 'عرض وقراءة',
  CREATE: 'إنشاء وإضافة',
  EDIT: 'تعديل وتحديث',
  APPROVE: 'اعتماد وموافقة',
  CANCEL: 'إلغاء وإيقاف',
  PAYMENT: 'تحصيل وصرف مالي',
  REVERSE: 'عكس محاسبي وتسوية',
  EXPORT: 'تصدير وطباعة',
  ADMIN: 'إدارة وحوكمة نظام',
};

export const PERMISSION_CATALOG_MODULES: PermissionCatalogModuleMeta[] = [
  {
    key: 'RESERVATIONS_AND_SUPPLIER_REQUESTS',
    labelAr: 'الحجوزات وطلبات الموردين وعروض الأسعار',
    labelEn: 'Reservations & Supplier Requests',
    descriptionAr: 'إدارة دورة حياة الحجوزات، الإقامات، التعديلات، الإلغاء، وطلبات التوفر للموردين وعروض الأسعار.',
  },
  {
    key: 'CONTRACTS_AND_INVENTORY',
    labelAr: 'العقود والمخزون والغرف',
    labelEn: 'Contracts & Inventory',
    descriptionAr: 'إدارة عقود التوريد الفندقية، مصفوفات المخزون، الأسعار الموسمية، وتعديلات حصص الغرف.',
  },
  {
    key: 'FINANCE_AND_INVOICES',
    labelAr: 'المالية والفواتير والائتمان',
    labelEn: 'Finance & Invoices',
    descriptionAr: 'إدارة فواتير العملاء والموردين، تخصيص المدفوعات، أعمار الديون، وتجاوزات السقف الائتماني.',
  },
  {
    key: 'CASH_BANKS_AND_EXPENSES',
    labelAr: 'الصناديق والبنوك والمصروفات',
    labelEn: 'Cash, Banks & Expenses',
    descriptionAr: 'إدارة الخزينة والحسابات البنكية، التحويلات الداخلية، المصروفات التشغيلية، وعكس القيود.',
  },
  {
    key: 'COMMISSIONS',
    labelAr: 'العمولات والشركاء والوسطاء',
    labelEn: 'Commissions & Partners',
    descriptionAr: 'إدارة شركاء العمولات، قواعد الاحتساب، اعتماد العمولات، صرف الدفعات، والاسترداد (Clawback).',
  },
  {
    key: 'TAXES_AND_LIABILITIES',
    labelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    labelEn: 'Taxes & Liabilities',
    descriptionAr: 'إدارة قواعد الضرائب، دفتر الالتزامات، التوريدات الضريبية، الاستقطاع، المقاصة، وإقفال الفترات.',
  },
  {
    key: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    labelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    labelEn: 'Customers, Suppliers & Hotels',
    descriptionAr: 'إدارة سجلات الفنادق والغرف، الموردين، العملاء، والربط التجاري بين الأطراف.',
  },
  {
    key: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    labelAr: 'المستندات والتقارير والتصدير',
    labelEn: 'Documents, Reports & Exports',
    descriptionAr: 'عرض التقارير التشغيلية والمالية، إصدار المستندات الرسمية، وتصدير أو طباعة الكشوف المالية.',
  },
  {
    key: 'ARCHIVE',
    labelAr: 'الأرشيف والاسترجاع',
    labelEn: 'Archive & Recovery',
    descriptionAr: 'أرشفة السجلات التشغيلية والمالية غير النشطة واستعادتها وفق ضوابط الاحتفاظ.',
  },
  {
    key: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    labelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    labelEn: 'System Settings, Users, Roles & Audit',
    descriptionAr: 'إدارة حسابات المستخدمين، مجموعات الصلاحيات، الجلسات، النسخ الاحتياطي، وسجل التدقيق.',
  },
];

/**
 * Explicit financial/tax approval permissions that MUST NEVER be implicitly granted
 * by administrative permissions (`MANAGE_SETTINGS`, `USERS_MANAGE`, `ROLES_MANAGE`)
 * or wildcard (`ALL_MODULES`). A role must explicitly hold the permission code itself
 * (or `APPROVE_FINANCE` where explicitly paired in business rules).
 */
export const EXPLICIT_FINANCIAL_APPROVAL_PERMISSIONS = new Set<string>([
  'APPROVE_FINANCE',
  'APPROVE_CREDIT_OVERRIDE',
  'COMMISSION_APPROVE',
  'COMMISSION_REJECT',
  'COMMISSION_PAYOUT',
  'COMMISSION_REVERSE',
  'INVOICE_VOID',
  'INVOICE_ALLOCATION_REVERSE',
  'TAX_LIABILITY_REVERSE',
  'TAX_REMITTANCE_CREATE',
  'TAX_REMITTANCE_REVERSE',
  'DEBT_WRITEOFF_APPROVE',
  'PARTY_OFFSET_APPROVE',
  'TAX_PERIOD_LOCK',
  'TAX_PERIOD_REOPEN',
  'TAX_PERIOD_OVERRIDE_POST',
]);

/**
 * COMMAND 44: Explicit maintenance, simulation, diagnostic and demo-environment
 * permissions that MUST NEVER be implicitly granted through operational permissions
 * or MANAGE_SETTINGS alone. A role must hold the permission code explicitly.
 */
export const EXPLICIT_MAINTENANCE_PERMISSIONS = new Set<string>([
  'SIMULATION_CENTER_VIEW',
  'SIMULATION_RUN',
  'DIAGNOSTICS_RUN',
  'DIAGNOSTICS_RESULTS_VIEW',
  'DIAGNOSTICS_EXPORT',
  'DIAGNOSTICS_HISTORY_MANAGE',
  'DEMO_ENVIRONMENT_MANAGE',
]);

/**
 * Centralized Permission Catalog covering every module and action category in IRM Pro.
 */
export const CENTRALIZED_PERMISSION_CATALOG: Permission[] = [
  // 1. RESERVATIONS_AND_SUPPLIER_REQUESTS
  {
    id: 'PERM-RES-VIEW',
    code: 'VIEW_RESERVATIONS',
    nameAr: 'عرض الحجوزات والتشغيل اليومي وطلبات الموردين',
    descriptionAr: 'الاطلاع على جدول الحجوزات، حالات الوصول والمغادرة، وطلبات الموردين.',
    module: 'RESERVATIONS_AND_SUPPLIER_REQUESTS',
    moduleLabelAr: 'الحجوزات وطلبات الموردين وعروض الأسعار',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-RES-MANAGE',
    code: 'MANAGE_RESERVATIONS',
    nameAr: 'إنشاء وتعديل وتأكيد الحجوزات وعروض الأسعار',
    descriptionAr: 'إنشاء الحجوزات، تحديث بيانات النزلاء، إصدار عروض الأسعار، وتأكيد الحجوزات.',
    module: 'RESERVATIONS_AND_SUPPLIER_REQUESTS',
    moduleLabelAr: 'الحجوزات وطلبات الموردين وعروض الأسعار',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-RES-CANCEL',
    code: 'CANCEL_RESERVATIONS',
    nameAr: 'إلغاء الحجوزات وتسجيل عدم الحضور (No-Show)',
    descriptionAr: 'تنفيذ عمليات إلغاء الحجوزات أو تسجيل عدم الحضور واحتساب الغرامات التعاقدية.',
    module: 'RESERVATIONS_AND_SUPPLIER_REQUESTS',
    moduleLabelAr: 'الحجوزات وطلبات الموردين وعروض الأسعار',
    actionCategory: 'CANCEL',
  },
  {
    id: 'PERM-SUP-REQ-MANAGE',
    code: 'MANAGE_SUPPLIER_REQUESTS',
    nameAr: 'إدارة طلبات التوفر وعروض الموردين (On-Request)',
    descriptionAr: 'إرسال طلبات التوفر للموردين، تسجيل الردود، ومقارنة واعتماد عروض التوريد.',
    module: 'RESERVATIONS_AND_SUPPLIER_REQUESTS',
    moduleLabelAr: 'الحجوزات وطلبات الموردين وعروض الأسعار',
    actionCategory: 'CREATE',
  },

  // 2. CONTRACTS_AND_INVENTORY
  {
    id: 'PERM-CNT-VIEW',
    code: 'VIEW_CONTRACTS_INVENTORY',
    nameAr: 'عرض العقود ومصفوفات المخزون',
    descriptionAr: 'الاطلاع على عقود الموردين وحصص الغرف المتاحة والليالي المحجوزة.',
    module: 'CONTRACTS_AND_INVENTORY',
    moduleLabelAr: 'العقود والمخزون والغرف',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-CNT-MANAGE',
    code: 'MANAGE_CONTRACTS',
    nameAr: 'إنشاء وتعديل واعتماد العقود الفندقية والأسعار الموسمية',
    descriptionAr: 'إضافة وتحديث عقود التوريد، فترات المواسم، سياسات الإلغاء، وحالة العقد.',
    module: 'CONTRACTS_AND_INVENTORY',
    moduleLabelAr: 'العقود والمخزون والغرف',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-INV-ADJUST',
    code: 'ADJUST_INVENTORY',
    nameAr: 'تعديل المخزون وحصص الغرف وإيقاف البيع (Stop-Sell)',
    descriptionAr: 'تنفيذ التعديلات الفردية أو الجماعية على حصص الغرف وسجل حركات المخزون.',
    module: 'CONTRACTS_AND_INVENTORY',
    moduleLabelAr: 'العقود والمخزون والغرف',
    actionCategory: 'EDIT',
  },

  // 3. FINANCE_AND_INVOICES
  {
    id: 'PERM-FIN-VIEW',
    code: 'VIEW_FINANCE',
    nameAr: 'عرض السجلات المالية وكشوف الحسابات',
    descriptionAr: 'الاطلاع على الفواتير والمدفوعات وكشوف حسابات العملاء والموردين.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-FIN-MANAGE',
    code: 'MANAGE_FINANCE',
    nameAr: 'إدارة العمليات المالية وتسجيل التحصيلات والمدفوعات',
    descriptionAr: 'تسجيل مقبوضات العملاء ومدفوعات الموردين وإصدار سندات القبض والصرف.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'PAYMENT',
  },
  {
    id: 'PERM-FIN-APPROVE',
    code: 'APPROVE_FINANCE',
    nameAr: 'الاعتماد المالي والمحاسبي الأعلى (إلزامي للعمليات الحساسة)',
    descriptionAr: 'اعتماد استرداد الأموال، تعديل تكلفة التوريد، عكس القيود، وإدارة الحسابات المالية.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-FIN-CREDIT-OVERRIDE',
    code: 'APPROVE_CREDIT_OVERRIDE',
    nameAr: 'اعتماد تجاوز السقف الائتماني وتعديل حدود الائتمان',
    descriptionAr: 'الموافقة الصريحة على طلبات تجاوز الحد الائتماني للعملاء أو الإعفاء من غرامات الإلغاء.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-INV-CREATE',
    code: 'INVOICE_CREATE',
    nameAr: 'إنشاء مسودات فواتير العملاء والموردين',
    descriptionAr: 'إنشاء فواتير المبيعات وفواتير التوريد كمسودات قابلة للمراجعة.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-INV-EDIT-DRAFT',
    code: 'INVOICE_EDIT_DRAFT',
    nameAr: 'تعديل مسودات الفواتير وتواريخ الاستحقاق',
    descriptionAr: 'تحديث بنود الفواتير المسودة أو تعديل تاريخ الاستحقاق قبل الإقفال.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-INV-ISSUE',
    code: 'INVOICE_ISSUE',
    nameAr: 'إصدار واعتماد الفواتير وإشعارات الدائن والمدين',
    descriptionAr: 'تحويل الفواتير من مسودة إلى فاتورة مصدرة نهائية وتطبيق الإشعارات الدائنة.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'APPROVE',
  },
  {
    id: 'PERM-INV-VOID',
    code: 'INVOICE_VOID',
    nameAr: 'إلغاء الفواتير (Void) بعد المراجعة المحاسبية',
    descriptionAr: 'إبطال الفواتير غير المخصصة بمدفوعات مع توثيق السبب في سجل التدقيق.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'CANCEL',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-PAY-ALLOCATE',
    code: 'PAYMENT_ALLOCATE',
    nameAr: 'تخصيص الدفعات على الفواتير (Payment Allocation)',
    descriptionAr: 'ربط دفعات العملاء والموردين بالفواتير المستحقة جزئياً أو كلياً.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'PAYMENT',
  },
  {
    id: 'PERM-PAY-ALLOC-REV',
    code: 'INVOICE_ALLOCATION_REVERSE',
    nameAr: 'عكس وفك تخصيص الدفعات من الفواتير',
    descriptionAr: 'إلغاء ربط دفعة بفاتورة وإعادة الرصيد لحالة غير مخصص بقيد عكسي.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'REVERSE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-AGING-CUST',
    code: 'AGING_VIEW_CUSTOMER',
    nameAr: 'عرض تقارير أعمار ديون العملاء (AR Aging)',
    descriptionAr: 'تحليل الذمم المدينة للعملاء حسب فترات الاستحقاق والتأخير.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-AGING-SUP',
    code: 'AGING_VIEW_SUPPLIER',
    nameAr: 'عرض تقارير أعمار مستحقات الموردين (AP Aging)',
    descriptionAr: 'تحليل الذمم الدائنة للموردين وجدولة الالتزامات المستحقة.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-INV-SETTINGS',
    code: 'INVOICE_SETTINGS_MANAGE',
    nameAr: 'إدارة إعدادات الترقيم والسياسات المحاسبية للفواتير',
    descriptionAr: 'ضبط بادئات ترقيم الفواتير وشروط السداد الافتراضية.',
    module: 'FINANCE_AND_INVOICES',
    moduleLabelAr: 'المالية والفواتير والائتمان',
    actionCategory: 'ADMIN',
  },

  // 4. CASH_BANKS_AND_EXPENSES
  {
    id: 'PERM-CASH-VIEW',
    code: 'VIEW_CASH_BANKS',
    nameAr: 'عرض الصناديق والحسابات البنكية وحركات السيولة',
    descriptionAr: 'الاطلاع على أرصدة الخزينة والبنوك وحركات الإيداع والسحب والمصروفات.',
    module: 'CASH_BANKS_AND_EXPENSES',
    moduleLabelAr: 'الصناديق والبنوك والمصروفات',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-CASH-MANAGE',
    code: 'MANAGE_CASH_BANKS',
    nameAr: 'تسجيل التحويلات بين الصناديق والمصروفات التشغيلية',
    descriptionAr: 'تنفيذ التحويلات المالية الداخلية وتسجيل المصروفات التشغيلية ومصروفات الحجوزات.',
    module: 'CASH_BANKS_AND_EXPENSES',
    moduleLabelAr: 'الصناديق والبنوك والمصروفات',
    actionCategory: 'PAYMENT',
  },
  {
    id: 'PERM-EXP-REVERSE',
    code: 'REVERSE_EXPENSES',
    nameAr: 'عكس وتصحيح المصروفات وحركات الصناديق',
    descriptionAr: 'إنشاء قيود عكسية للمصروفات المسجلة وتصحيحها دون حذف السجل التاريخي.',
    module: 'CASH_BANKS_AND_EXPENSES',
    moduleLabelAr: 'الصناديق والبنوك والمصروفات',
    actionCategory: 'REVERSE',
  },

  // 5. COMMISSIONS
  {
    id: 'PERM-COM-VIEW',
    code: 'COMMISSION_REPORTS_VIEW',
    nameAr: 'عرض مركز العمولات وتقارير الوسطاء والشركاء',
    descriptionAr: 'الاطلاع على سجلات العمولات المستحقة والمدفوعة وتقارير أداء الشركاء.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-COM-PARTNERS',
    code: 'COMMISSION_PARTNERS_MANAGE',
    nameAr: 'إدارة ملفات شركاء العمولات والوسطاء',
    descriptionAr: 'إنشاء وتعديل بيانات الوسطاء والوكالات ومندوبي المبيعات.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-COM-RULES',
    code: 'COMMISSION_RULES_MANAGE',
    nameAr: 'إدارة قواعد وشرائح احتساب العمولات',
    descriptionAr: 'تعريف وتحديث نسب وشروط استحقاق العمولات حسب الفندق أو الموسم أو الشريك.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-COM-CREATE',
    code: 'COMMISSION_RECORD_CREATE',
    nameAr: 'إنشاء وتعديل سجلات استحقاق العمولات',
    descriptionAr: 'احتساب وتسجيل قيود العمولات المرتبطة بالحجوزات المؤكدة.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-COM-APPROVE',
    code: 'COMMISSION_APPROVE',
    nameAr: 'اعتماد العمولات للصرف',
    descriptionAr: 'مراجعة واعتماد سجلات العمولات لتصبح جاهزة للتسوية المالية.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-COM-REJECT',
    code: 'COMMISSION_REJECT',
    nameAr: 'رفض أو إلغاء سجلات العمولات قبل الصرف',
    descriptionAr: 'رفض مطالبات العمولات غير المطابقة للشروط مع توثيق السبب.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'CANCEL',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-COM-PAYOUT',
    code: 'COMMISSION_PAYOUT',
    nameAr: 'تنفيذ دفعات صرف العمولات المعتمدة',
    descriptionAr: 'صرف مبالغ العمولات المعتمدة من الصناديق أو البنوك وإصدار سندات التسوية.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'PAYMENT',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-COM-REVERSE',
    code: 'COMMISSION_REVERSE',
    nameAr: 'عكس دفعات العمولات المسددة',
    descriptionAr: 'إنشاء قيد عكسي لدفعة عمولة مسددة وإعادة الالتزام لحالة المراجعة.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'REVERSE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-COM-CLAWBACK',
    code: 'COMMISSION_CLAWBACK_MANAGE',
    nameAr: 'إدارة مطالبات استرداد العمولات (Clawback)',
    descriptionAr: 'متابعة وتحصيل مبالغ العمولات المستردة نتيجة إلغاء أو تعديل الحجوزات.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'PAYMENT',
  },
  {
    id: 'PERM-COM-OFFSET',
    code: 'COMMISSION_CLAWBACK_OFFSET',
    nameAr: 'تسوية ومقاصة استرداد العمولات من مستحقات الشريك',
    descriptionAr: 'خصم مبالغ Clawback من عمولات الشريك الجديدة المعتمدة.',
    module: 'COMMISSIONS',
    moduleLabelAr: 'العمولات والشركاء والوسطاء',
    actionCategory: 'REVERSE',
  },

  // 6. TAXES_AND_LIABILITIES
  {
    id: 'PERM-TAX-VIEW',
    code: 'TAX_ANALYTICS_VIEW',
    nameAr: 'عرض مركز الضرائب ودفتر الالتزامات والتقارير الضريبية',
    descriptionAr: 'الاطلاع على قواعد الضرائب، الالتزامات الضريبية، والتسويات حسب العملة والفترة.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-TAX-RULES',
    code: 'MANAGE_TAX_RULES',
    nameAr: 'إدارة قواعد الضرائب والرسوم البلدية والفندقية',
    descriptionAr: 'إضافة وتعديل وتفعيل قواعد الضرائب والرسوم دون المساس باللقطات التاريخية.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-TAX-LIAB-REC',
    code: 'TAX_LIABILITY_RECORD',
    nameAr: 'تسجيل قيود الالتزامات الضريبية',
    descriptionAr: 'إثبات الالتزامات الضريبية في دفتر الأستاذ الضريبي.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-TAX-LIAB-REV',
    code: 'TAX_LIABILITY_REVERSE',
    nameAr: 'عكس قيود الالتزامات الضريبية',
    descriptionAr: 'تنفيذ قيد عكسي لالتزام ضريبي مع توثيق السبب.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'REVERSE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-REM-CREATE',
    code: 'TAX_REMITTANCE_CREATE',
    nameAr: 'إنشاء وتنفيذ التوريدات الضريبية للجهات المختصة',
    descriptionAr: 'سداد وتسوية الالتزامات الضريبية المفتوحة من الحسابات المالية.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'PAYMENT',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-REM-REV',
    code: 'TAX_REMITTANCE_REVERSE',
    nameAr: 'عكس التوريدات الضريبية المسجلة',
    descriptionAr: 'إلغاء تسوية توريد ضريبي بقيد عكسي وإعادة فتح الالتزامات المرتبطة.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'REVERSE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-WHT',
    code: 'WITHHOLDING_TAX_MANAGE',
    nameAr: 'إدارة وتسجيل ضريبة الاستقطاع (Withholding Tax)',
    descriptionAr: 'ضبط إعدادات الاستقطاع الضريبي وتسجيل استقطاعات الموردين.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-TAX-WRITEOFF',
    code: 'DEBT_WRITEOFF_APPROVE',
    nameAr: 'اعتماد إعدام الديون والتسويات التجارية مع الأثر الضريبي',
    descriptionAr: 'الموافقة النهائية على شطب الديون المعدومة أو التسويات التجارية.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-PARTY-REL',
    code: 'PARTY_RELATIONSHIP_MANAGE',
    nameAr: 'إدارة روابط الأطراف المزدوجة (عميل/مورد)',
    descriptionAr: 'تعريف العلاقة القانونية بين سجل عميل وسجل مورد لتمكين المقاصة.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-TAX-OFFSET',
    code: 'PARTY_OFFSET_APPROVE',
    nameAr: 'اعتماد وعكس مقاصة الذمم بين العميل والمورد',
    descriptionAr: 'الموافقة المحاسبية على مقاصة الأرصدة بين العميل والمورد المرتبط.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-LOCK',
    code: 'TAX_PERIOD_LOCK',
    nameAr: 'إنشاء وإقفال الفترات الضريبية',
    descriptionAr: 'إقفال الفترة الضريبية لمنع الترحيل أو التعديل غير المصرح به.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-REOPEN',
    code: 'TAX_PERIOD_REOPEN',
    nameAr: 'إعادة فتح فترة ضريبية مقفلة',
    descriptionAr: 'صلاحية استثنائية لإعادة فتح فترة ضريبية مقفلة مع توثيق السبب.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },
  {
    id: 'PERM-TAX-OVERRIDE',
    code: 'TAX_PERIOD_OVERRIDE_POST',
    nameAr: 'الترحيل الاستثنائي داخل فترة ضريبية مقفلة',
    descriptionAr: 'السماح بترحيل قيد تسوية استثنائي في فترة ضريبية مقفلة.',
    module: 'TAXES_AND_LIABILITIES',
    moduleLabelAr: 'الضرائب والالتزامات والتسويات الضريبية',
    actionCategory: 'APPROVE',
    isExplicitApprovalOnly: true,
  },

  // 7. CUSTOMERS_SUPPLIERS_AND_HOTELS
  {
    id: 'PERM-MASTER-VIEW',
    code: 'VIEW_MASTER_DATA',
    nameAr: 'عرض الفنادق والموردين والعملاء',
    descriptionAr: 'الاطلاع على دليل الفنادق وأنواع الغرف وبيانات الموردين والعملاء.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-MASTER-MANAGE',
    code: 'MANAGE_MASTER_DATA',
    nameAr: 'إضافة وتعديل الفنادق والموردين والعملاء',
    descriptionAr: 'إنشاء وتحديث سجلات الفنادق والغرف والموردين والعملاء وربط الفنادق بالموردين.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-CUST-VIEW',
    code: 'CUSTOMERS_VIEW',
    nameAr: 'عرض العملاء ووكالات السفر',
    descriptionAr: 'الاطلاع على ملفات العملاء ووكالات السفر دون كشف بيانات الموردين المقيدة.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-CUST-CREATE',
    code: 'CUSTOMERS_CREATE',
    nameAr: 'إنشاء عملاء ووكالات سفر جدد',
    descriptionAr: 'إضافة سجلات العملاء الجدد في الدليل أو عبر نوافذ الإنشاء السريع.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-CUST-EDIT',
    code: 'CUSTOMERS_EDIT',
    nameAr: 'تعديل بيانات العملاء ووكالات السفر',
    descriptionAr: 'تحديث بيانات ملفات العملاء غير المرتبطة أو الحقول الخاصة بدور العميل.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-SUP-VIEW',
    code: 'SUPPLIERS_VIEW',
    nameAr: 'عرض الموردين وشركاء التوريد',
    descriptionAr: 'الاطلاع على ملفات الموردين وشروط التوريد وبياناتهم التشغيلية.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-SUP-CREATE',
    code: 'SUPPLIERS_CREATE',
    nameAr: 'إنشاء موردين جدد',
    descriptionAr: 'إضافة موردين جدد أو تفعيل دور المورد لوكالة سفر.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-SUP-EDIT',
    code: 'SUPPLIERS_EDIT',
    nameAr: 'تعديل بيانات الموردين',
    descriptionAr: 'تحديث بيانات ملفات الموردين وشروط التوريد وربط الفنادق.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-PARTNER-REL-VIEW',
    code: 'PARTNER_RELATIONSHIPS_VIEW',
    nameAr: 'عرض روابط الشركاء مزدوجي الدور (عميل ومورد)',
    descriptionAr: 'معاينة حالة الارتباط بين ملف العميل وملف المورد لوكالات السفر.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-PARTNER-REL-MANAGE',
    code: 'PARTNER_RELATIONSHIPS_MANAGE',
    nameAr: 'ربط وتفعيل الدور المزدوج لوكالات السفر (عميل ومورد)',
    descriptionAr: 'تفعيل دور المورد لوكالة سفر أو ربط وكالة بمورد قائم وتعديل بيانات الهوية المشتركة.',
    module: 'CUSTOMERS_SUPPLIERS_AND_HOTELS',
    moduleLabelAr: 'العملاء والموردون والفنادق (البيانات الأساسية)',
    actionCategory: 'EDIT',
  },

  // 8. DOCUMENTS_REPORTS_AND_EXPORTS
  {
    id: 'PERM-DASH-VIEW',
    code: 'VIEW_DASHBOARD',
    nameAr: 'عرض لوحة التحكم والمؤشرات الرئيسية',
    descriptionAr: 'الاطلاع على لوحة القيادة التشغيلية والتنبيهات والمؤشرات المصرح بها.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-REP-VIEW',
    code: 'VIEW_REPORTS',
    nameAr: 'عرض التقارير التحليلية وكشوف الأرباح والمستندات',
    descriptionAr: 'الاطلاع على التقارير التحليلية، مؤشرات الربحية، ومركز المستندات.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-STMT-VIEW',
    code: 'VIEW_STATEMENTS',
    nameAr: 'عرض كشوف حسابات العملاء والموردين',
    descriptionAr: 'الاطلاع على تفاصيل كشوف الحسابات والأرصدة الدائنة والمدينة.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-DOC-EXPORT',
    code: 'EXPORT_REPORTS',
    nameAr: 'تصدير وطباعة المستندات والتقارير والكشوف المالية',
    descriptionAr: 'تصدير التقارير إلى CSV/Excel وطباعة الفواتير وكشوف الحسابات الرسمية.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'EXPORT',
  },
  {
    id: 'PERM-ATT-VIEW',
    code: 'ATTACHMENTS_VIEW',
    nameAr: 'عرض المرفقات والوثائق المؤرشفة في السجلات',
    descriptionAr: 'معاينة المرفقات المرتبطة بالحجوزات والعقود والفواتير والعملاء.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-ATT-IMPORT',
    code: 'ATTACHMENTS_IMPORT',
    nameAr: 'استيراد ورفع مرفقات جديدة وربطها بالسجلات',
    descriptionAr: 'إرفاق ملفات PDF والصور والمستندات وربطها بالكيانات التجارية.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'CREATE',
  },
  {
    id: 'PERM-ATT-DOWNLOAD',
    code: 'ATTACHMENTS_DOWNLOAD',
    nameAr: 'تنزيل وتصدير المرفقات والملفات المخزنة محلياً',
    descriptionAr: 'تنزيل النسخ الأصلية للمرفقات والوثائق الثبوتية.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'EXPORT',
  },
  {
    id: 'PERM-ATT-EDIT',
    code: 'ATTACHMENTS_EDIT_METADATA',
    nameAr: 'تعديل عناوين ووصف وتصنيف المرفقات وفك ارتباطها',
    descriptionAr: 'تحديث البيانات الوصفية للمرفقات أو فك ربطها بكيان معين.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-ATT-DELETE',
    code: 'ATTACHMENTS_DELETE',
    nameAr: 'حذف المرفقات غير المحمية بالاحتفاظ القانوني',
    descriptionAr: 'حذف المرفقات غير المرتبطة بوثائق محاسبية محمية.',
    module: 'DOCUMENTS_REPORTS_AND_EXPORTS',
    moduleLabelAr: 'المستندات والتقارير والتصدير',
    actionCategory: 'CANCEL',
  },

  // 9. ARCHIVE
  {
    id: 'PERM-ARC-VIEW',
    code: 'ARCHIVE_VIEW',
    nameAr: 'عرض مركز الأرشيف والسجلات المؤرشفة',
    descriptionAr: 'تصفح وبحث السجلات المؤرشفة والتحقق من حالة الاحتفاظ.',
    module: 'ARCHIVE',
    moduleLabelAr: 'الأرشيف والاسترجاع',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-ARC-RECORD',
    code: 'ARCHIVE_RECORD',
    nameAr: 'أرشفة السجلات الفردية غير النشطة',
    descriptionAr: 'أرشفة سجل فردي مع الحفاظ على سلامة السجل التاريخي والمالي.',
    module: 'ARCHIVE',
    moduleLabelAr: 'الأرشيف والاسترجاع',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-ARC-BULK',
    code: 'ARCHIVE_BULK',
    nameAr: 'الأرشفة الجماعية واستعادة السجلات من الأرشيف',
    descriptionAr: 'تنفيذ عمليات الأرشفة الجماعية واسترجاع السجلات المؤرشفة.',
    module: 'ARCHIVE',
    moduleLabelAr: 'الأرشيف والاسترجاع',
    actionCategory: 'EDIT',
  },
  {
    id: 'PERM-ARC-RESTORE',
    code: 'ARCHIVE_RESTORE',
    nameAr: 'استعادة السجلات المؤرشفة إلى الحالة النشطة',
    descriptionAr: 'إعادة تفعيل سجل مؤرشف بعد التحقق من سياسات الأرشفة.',
    module: 'ARCHIVE',
    moduleLabelAr: 'الأرشيف والاسترجاع',
    actionCategory: 'REVERSE',
  },
  {
    id: 'PERM-ARC-RETENTION',
    code: 'ARCHIVE_RETENTION_MANAGE',
    nameAr: 'إدارة سياسات الاحتفاظ القانوني بالأرشيف',
    descriptionAr: 'ضبط مدد الاحتفاظ والحماية القانونية للسجلات المؤرشفة.',
    module: 'ARCHIVE',
    moduleLabelAr: 'الأرشيف والاسترجاع',
    actionCategory: 'ADMIN',
  },

  // 10. SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT
  {
    id: 'PERM-SYS-SETTINGS',
    code: 'MANAGE_SETTINGS',
    nameAr: 'إدارة إعدادات النظام والنسخ الاحتياطي والهوية المؤسسية',
    descriptionAr: 'تعديل إعدادات المنشأة، قوالب الطباعة، أسعار الصرف، والنسخ الاحتياطي (دون منح اعتماد مالي ضمني).',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-USR-VIEW',
    code: 'USERS_VIEW',
    nameAr: 'عرض قائمة المستخدمين ومجموعات الصلاحيات',
    descriptionAr: 'الاطلاع على حسابات المستخدمين والأدوار الوظيفية وحالة الجلسات.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-USR-MANAGE',
    code: 'USERS_MANAGE',
    nameAr: 'إدارة حسابات المستخدمين وتعيين الرموز وفك القفل',
    descriptionAr: 'إنشاء وتعديل حسابات المستخدمين، إيقاف/تفعيل الحسابات، وإعادة ضبط رمز PIN.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-ROL-MANAGE',
    code: 'ROLES_MANAGE',
    nameAr: 'إدارة مجموعات الصلاحيات والأدوار الوظيفية',
    descriptionAr: 'إنشاء ونسخ وتعديل مجموعات الصلاحيات وتخصيص مصفوفة الصلاحيات.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-AUD-VIEW',
    code: 'AUDIT_LOG_VIEW',
    nameAr: 'عرض وتصدير سجل التدقيق الأمني والتشغيلي (Audit Trail)',
    descriptionAr: 'مراجعة سجل العمليات والتعديلات ومحاولات الدخول والجلسات النشطة.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'VIEW',
  },
  // COMMAND 44 — Simulation, Testing, Read-Only Diagnostics & Demo Environment Controls
  {
    id: 'PERM-SIM-CENTER-VIEW',
    code: 'SIMULATION_CENTER_VIEW',
    nameAr: 'عرض مركز المحاكاة والاختبارات والتشخيص',
    descriptionAr: 'الدخول إلى مركز المحاكاة والاختبارات الإداري وعرض لوحة النظرة العامة.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-SIM-RUN',
    code: 'SIMULATION_RUN',
    nameAr: 'تشغيل سيناريوهات المحاكاة المعزولة',
    descriptionAr: 'تنفيذ اختبارات المحاكاة داخل بيئة معزولة بالكامل دون المساس ببيانات الإنتاج.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-DIAG-RUN',
    code: 'DIAGNOSTICS_RUN',
    nameAr: 'تشغيل فحوصات سلامة قاعدة البيانات (للقراءة فقط)',
    descriptionAr: 'فحص التكامل المرجعي والمالي وسلامة الروابط لقاعدة البيانات دون أي تعديل.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-DIAG-RESULTS-VIEW',
    code: 'DIAGNOSTICS_RESULTS_VIEW',
    nameAr: 'عرض نتائج وسجل الاختبارات والتشخيص',
    descriptionAr: 'تصفح وتصفية سجل عمليات المحاكاة وفحوصات السلامة السابقة.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'VIEW',
  },
  {
    id: 'PERM-DIAG-EXPORT',
    code: 'DIAGNOSTICS_EXPORT',
    nameAr: 'تصدير تقارير نتائج التشخيص والاختبارات المنقّاة',
    descriptionAr: 'تصدير ملخصات التشخيص المنقّاة من البيانات الحساسة بصيغة JSON أو CSV.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'EXPORT',
  },
  {
    id: 'PERM-DIAG-HISTORY-MANAGE',
    code: 'DIAGNOSTICS_HISTORY_MANAGE',
    nameAr: 'إدارة ومسح سجل نتائج التشخيص والاختبارات',
    descriptionAr: 'تنظيف سجل نتائج التشخيص المحلي المعزول دون المساس بسجل التدقيق التجاري.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
  {
    id: 'PERM-DEMO-ENV-MANAGE',
    code: 'DEMO_ENVIRONMENT_MANAGE',
    nameAr: 'إدارة ضوابط البيئة التدريبية والبيانات النموذجية',
    descriptionAr: 'التحكم المصرح به في إجراءات البيانات النموذجية الأولية للتدريب.',
    module: 'SYSTEM_SETTINGS_USERS_ROLES_AND_AUDIT',
    moduleLabelAr: 'إعدادات النظام والمستخدمون والصلاحيات وسجل التدقيق',
    actionCategory: 'ADMIN',
  },
];

export const ALL_CATALOG_PERMISSION_CODES: string[] = CENTRALIZED_PERMISSION_CATALOG.map((p) => p.code);

/**
 * Default permission sets for built-in roles.
 * Matches existing built-in role IDs (`ROLE-ADMIN`, `ROLE-BOOKING`, `ROLE-ACCOUNTANT`)
 * plus optional `ROLE-VIEWER`.
 */
export const BUILT_IN_ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  'ROLE-ADMIN': [
    ...ALL_CATALOG_PERMISSION_CODES,
    'ALL_MODULES',
    'VIEW_INVENTORY',
    'ATTACHMENTS_UNLINK',
    'COMMISSION_VIEW',
    'TAX_LIABILITY_VIEW',
    'TAX_RULES_MANAGE',
    'COMMERCIAL_ADJUSTMENT_CREATE',
    'DEBT_WRITEOFF_REQUEST',
    'PARTY_OFFSET_REQUEST',
  ],
  'ROLE-BOOKING': [
    'VIEW_DASHBOARD',
    'VIEW_RESERVATIONS',
    'MANAGE_RESERVATIONS',
    'CANCEL_RESERVATIONS',
    'MANAGE_SUPPLIER_REQUESTS',
    'VIEW_CONTRACTS_INVENTORY',
    'VIEW_INVENTORY',
    'VIEW_MASTER_DATA',
    'MANAGE_MASTER_DATA',
    'CUSTOMERS_VIEW',
    'CUSTOMERS_CREATE',
    'CUSTOMERS_EDIT',
    'SUPPLIERS_VIEW',
    'SUPPLIERS_CREATE',
    'SUPPLIERS_EDIT',
    'PARTNER_RELATIONSHIPS_VIEW',
    'PARTNER_RELATIONSHIPS_MANAGE',
    'VIEW_REPORTS',
    'ATTACHMENTS_VIEW',
    'ATTACHMENTS_IMPORT',
    'ATTACHMENTS_DOWNLOAD',
    'ATTACHMENTS_EDIT_METADATA',
    'ATTACHMENTS_UNLINK',
    'ARCHIVE_VIEW',
    'COMMISSION_VIEW',
    'COMMISSION_REPORTS_VIEW',
    'COMMISSION_RECORD_CREATE',
  ],
  'ROLE-ACCOUNTANT': [
    'VIEW_DASHBOARD',
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'CUSTOMERS_VIEW',
    'SUPPLIERS_VIEW',
    'PARTNER_RELATIONSHIPS_VIEW',
    'VIEW_STATEMENTS',
    'VIEW_REPORTS',
    'EXPORT_REPORTS',
    'VIEW_CASH_BANKS',
    'MANAGE_CASH_BANKS',
    'REVERSE_EXPENSES',
    'INVOICE_CREATE',
    'INVOICE_EDIT_DRAFT',
    'INVOICE_ISSUE',
    'PAYMENT_ALLOCATE',
    'AGING_VIEW_CUSTOMER',
    'AGING_VIEW_SUPPLIER',
    'ATTACHMENTS_VIEW',
    'ATTACHMENTS_IMPORT',
    'ATTACHMENTS_DOWNLOAD',
    'ATTACHMENTS_EDIT_METADATA',
    'ATTACHMENTS_UNLINK',
    'ARCHIVE_VIEW',
    'ARCHIVE_RECORD',
    'COMMISSION_VIEW',
    'COMMISSION_REPORTS_VIEW',
    'COMMISSION_RECORD_CREATE',
    'COMMISSION_PAYOUT',
    'COMMISSION_CLAWBACK_MANAGE',
    'COMMISSION_CLAWBACK_OFFSET',
    'TAX_ANALYTICS_VIEW',
    'TAX_LIABILITY_VIEW',
    'TAX_LIABILITY_RECORD',
    'TAX_REMITTANCE_CREATE',
    'COMMERCIAL_ADJUSTMENT_CREATE',
    'DEBT_WRITEOFF_REQUEST',
    'PARTY_RELATIONSHIP_MANAGE',
    'PARTY_OFFSET_REQUEST',
    'WITHHOLDING_TAX_MANAGE',
    'TAX_PERIOD_LOCK',
  ],
  'ROLE-VIEWER': [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'VIEW_RESERVATIONS',
    'VIEW_CONTRACTS_INVENTORY',
    'VIEW_INVENTORY',
    'VIEW_MASTER_DATA',
    'CUSTOMERS_VIEW',
    'SUPPLIERS_VIEW',
    'PARTNER_RELATIONSHIPS_VIEW',
    'ATTACHMENTS_VIEW',
    'ARCHIVE_VIEW',
  ],
};

/**
 * Navigation module -> list of permission codes where holding ANY one of them
 * authorizes viewing/navigating to that module.
 */
export const MODULE_NAVIGATION_REQUIRED_PERMISSIONS: Record<NavigationModuleId, string[]> = {
  DASHBOARD: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'VIEW_RESERVATIONS',
    'MANAGE_RESERVATIONS',
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'VIEW_CONTRACTS_INVENTORY',
    'MANAGE_CONTRACTS',
    'MANAGE_SETTINGS',
  ],
  HOTELS: ['VIEW_MASTER_DATA', 'MANAGE_MASTER_DATA', 'VIEW_CONTRACTS_INVENTORY', 'VIEW_INVENTORY', 'MANAGE_CONTRACTS', 'MANAGE_RESERVATIONS'],
  SUPPLIERS: [
    'SUPPLIERS_VIEW',
    'SUPPLIERS_CREATE',
    'SUPPLIERS_EDIT',
    'VIEW_MASTER_DATA',
    'MANAGE_MASTER_DATA',
    'VIEW_CONTRACTS_INVENTORY',
    'MANAGE_CONTRACTS',
    'MANAGE_SUPPLIER_REQUESTS',
    'MANAGE_FINANCE',
  ],
  CONTRACTS: ['VIEW_CONTRACTS_INVENTORY', 'VIEW_INVENTORY', 'MANAGE_CONTRACTS', 'ADJUST_INVENTORY'],
  INVENTORY: ['VIEW_CONTRACTS_INVENTORY', 'VIEW_INVENTORY', 'MANAGE_CONTRACTS', 'ADJUST_INVENTORY', 'MANAGE_RESERVATIONS'],
  RESERVATIONS: ['VIEW_RESERVATIONS', 'MANAGE_RESERVATIONS', 'CANCEL_RESERVATIONS'],
  SUPPLIER_REQUESTS: ['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS', 'VIEW_RESERVATIONS'],
  QUOTATIONS: ['MANAGE_RESERVATIONS', 'VIEW_RESERVATIONS'],
  CUSTOMERS: [
    'CUSTOMERS_VIEW',
    'CUSTOMERS_CREATE',
    'CUSTOMERS_EDIT',
    'VIEW_MASTER_DATA',
    'MANAGE_MASTER_DATA',
    'VIEW_RESERVATIONS',
    'MANAGE_RESERVATIONS',
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'VIEW_STATEMENTS',
  ],
  OPERATIONS: ['VIEW_RESERVATIONS', 'MANAGE_RESERVATIONS'],
  FINANCE: [
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'APPROVE_FINANCE',
    'VIEW_STATEMENTS',
    'INVOICE_CREATE',
    'INVOICE_ISSUE',
    'PAYMENT_ALLOCATE',
    'AGING_VIEW_CUSTOMER',
    'AGING_VIEW_SUPPLIER',
  ],
  CASH_BANKS: ['VIEW_CASH_BANKS', 'MANAGE_CASH_BANKS', 'MANAGE_FINANCE', 'APPROVE_FINANCE'],
  COMMISSIONS: [
    'COMMISSION_VIEW',
    'COMMISSION_REPORTS_VIEW',
    'COMMISSION_PARTNERS_MANAGE',
    'COMMISSION_RULES_MANAGE',
    'COMMISSION_RECORD_CREATE',
    'COMMISSION_APPROVE',
    'COMMISSION_PAYOUT',
  ],
  TAX_CENTER: [
    'TAX_ANALYTICS_VIEW',
    'TAX_LIABILITY_VIEW',
    'TAX_RULES_MANAGE',
    'MANAGE_TAX_RULES',
    'TAX_LIABILITY_RECORD',
    'TAX_REMITTANCE_CREATE',
    'WITHHOLDING_TAX_MANAGE',
    'TAX_PERIOD_LOCK',
    'MANAGE_FINANCE',
    'APPROVE_FINANCE',
  ],
  REPORTS: ['VIEW_REPORTS', 'EXPORT_REPORTS', 'VIEW_STATEMENTS', 'MANAGE_FINANCE', 'APPROVE_FINANCE', 'MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS'],
  DOCUMENTS: ['VIEW_REPORTS', 'EXPORT_REPORTS', 'ATTACHMENTS_VIEW', 'MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'INVOICE_CREATE'],
  ARCHIVE: ['ARCHIVE_VIEW', 'ARCHIVE_RECORD', 'ARCHIVE_BULK', 'ARCHIVE_RESTORE', 'ARCHIVE_RETENTION_MANAGE'],
  NOTIFICATIONS: [
    'VIEW_DASHBOARD',
    'VIEW_RESERVATIONS',
    'MANAGE_RESERVATIONS',
    'VIEW_CONTRACTS_INVENTORY',
    'MANAGE_CONTRACTS',
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'VIEW_REPORTS',
  ],
  SETTINGS: ['MANAGE_SETTINGS', 'INVOICE_SETTINGS_MANAGE'],
  AUDIT_USERS: ['USERS_VIEW', 'USERS_MANAGE', 'ROLES_MANAGE', 'AUDIT_LOG_VIEW', 'MANAGE_SETTINGS'],
  SIMULATION_CENTER: [
    'SIMULATION_CENTER_VIEW',
    'SIMULATION_RUN',
    'DIAGNOSTICS_RUN',
    'DIAGNOSTICS_RESULTS_VIEW',
    'DEMO_ENVIRONMENT_MANAGE',
  ],
  HELP_CENTER: [
    'VIEW_DASHBOARD',
    'VIEW_RESERVATIONS',
    'MANAGE_RESERVATIONS',
    'VIEW_FINANCE',
    'MANAGE_FINANCE',
    'VIEW_CONTRACTS_INVENTORY',
    'VIEW_MASTER_DATA',
    'CUSTOMERS_VIEW',
    'SUPPLIERS_VIEW',
    'VIEW_REPORTS',
    'ARCHIVE_VIEW',
    'MANAGE_SETTINGS',
    'USERS_VIEW',
    'SIMULATION_CENTER_VIEW',
  ],
};

/**
 * Evaluates whether a role's permissions satisfy a single required permission code,
 * strictly enforcing separation of duties:
 * - Administrative permissions (`MANAGE_SETTINGS`, `USERS_MANAGE`, `ROLES_MANAGE`) and
 *   wildcard (`ALL_MODULES`) NEVER implicitly satisfy `EXPLICIT_FINANCIAL_APPROVAL_PERMISSIONS`.
 * - Maintenance/simulation/diagnostic permissions (`EXPLICIT_MAINTENANCE_PERMISSIONS`)
 *   NEVER inherit from operational permissions or `MANAGE_SETTINGS` alone.
 * - Coarse legacy permissions imply their corresponding view/sub-permissions so existing roles remain compatible.
 */
export function roleHasSinglePermission(rolePermissions: string[], requiredPermission: string): boolean {
  if (!Array.isArray(rolePermissions) || rolePermissions.length === 0) {
    return false;
  }

  // Direct match always succeeds
  if (rolePermissions.includes(requiredPermission)) {
    return true;
  }

  // Explicit financial/tax approval permissions cannot be satisfied by ALL_MODULES or MANAGE_SETTINGS
  if (EXPLICIT_FINANCIAL_APPROVAL_PERMISSIONS.has(requiredPermission)) {
    return false;
  }

  // Explicit maintenance/simulation/diagnostic permissions cannot be silently inherited
  if (EXPLICIT_MAINTENANCE_PERMISSIONS.has(requiredPermission)) {
    return false;
  }

  // Non-approval permissions can be satisfied by ALL_MODULES
  if (rolePermissions.includes('ALL_MODULES')) {
    return true;
  }

  // Aliases & hierarchical implications for backward compatibility
  switch (requiredPermission) {
    case 'VIEW_DASHBOARD':
      return rolePermissions.includes('VIEW_REPORTS') || rolePermissions.includes('MANAGE_RESERVATIONS') || rolePermissions.includes('MANAGE_FINANCE');
    case 'VIEW_RESERVATIONS':
      return (
        rolePermissions.includes('MANAGE_RESERVATIONS') ||
        rolePermissions.includes('MANAGE_SUPPLIER_REQUESTS') ||
        rolePermissions.includes('CANCEL_RESERVATIONS')
      );
    case 'CANCEL_RESERVATIONS':
      return rolePermissions.includes('MANAGE_RESERVATIONS');
    case 'VIEW_CONTRACTS_INVENTORY':
    case 'VIEW_INVENTORY':
      return (
        rolePermissions.includes('VIEW_CONTRACTS_INVENTORY') ||
        rolePermissions.includes('VIEW_INVENTORY') ||
        rolePermissions.includes('MANAGE_CONTRACTS') ||
        rolePermissions.includes('ADJUST_INVENTORY') ||
        rolePermissions.includes('MANAGE_RESERVATIONS')
      );
    case 'VIEW_MASTER_DATA':
      return (
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_CONTRACTS') ||
        rolePermissions.includes('MANAGE_RESERVATIONS') ||
        rolePermissions.includes('MANAGE_FINANCE')
      );
    case 'MANAGE_MASTER_DATA':
      return rolePermissions.includes('MANAGE_CONTRACTS') || rolePermissions.includes('MANAGE_RESERVATIONS');
    case 'CUSTOMERS_VIEW':
      return (
        rolePermissions.includes('CUSTOMERS_CREATE') ||
        rolePermissions.includes('CUSTOMERS_EDIT') ||
        rolePermissions.includes('VIEW_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('VIEW_RESERVATIONS') ||
        rolePermissions.includes('MANAGE_RESERVATIONS') ||
        rolePermissions.includes('VIEW_FINANCE') ||
        rolePermissions.includes('MANAGE_FINANCE') ||
        rolePermissions.includes('VIEW_STATEMENTS')
      );
    case 'CUSTOMERS_CREATE':
    case 'CUSTOMERS_EDIT':
      return (
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_RESERVATIONS') ||
        rolePermissions.includes('MANAGE_FINANCE')
      );
    case 'SUPPLIERS_VIEW':
      return (
        rolePermissions.includes('SUPPLIERS_CREATE') ||
        rolePermissions.includes('SUPPLIERS_EDIT') ||
        rolePermissions.includes('VIEW_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('VIEW_CONTRACTS_INVENTORY') ||
        rolePermissions.includes('MANAGE_CONTRACTS') ||
        rolePermissions.includes('MANAGE_SUPPLIER_REQUESTS') ||
        rolePermissions.includes('MANAGE_FINANCE')
      );
    case 'SUPPLIERS_CREATE':
    case 'SUPPLIERS_EDIT':
      return (
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_CONTRACTS') ||
        rolePermissions.includes('MANAGE_SUPPLIER_REQUESTS')
      );
    case 'PARTNER_RELATIONSHIPS_VIEW':
      return (
        rolePermissions.includes('PARTNER_RELATIONSHIPS_MANAGE') ||
        rolePermissions.includes('PARTY_RELATIONSHIP_MANAGE') ||
        rolePermissions.includes('VIEW_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_MASTER_DATA') ||
        rolePermissions.includes('MANAGE_FINANCE')
      );
    case 'PARTNER_RELATIONSHIPS_MANAGE':
      return (
        rolePermissions.includes('PARTY_RELATIONSHIP_MANAGE') ||
        rolePermissions.includes('MANAGE_MASTER_DATA')
      );
    case 'VIEW_FINANCE':
      return (
        rolePermissions.includes('MANAGE_FINANCE') ||
        rolePermissions.includes('APPROVE_FINANCE') ||
        rolePermissions.includes('VIEW_STATEMENTS') ||
        rolePermissions.includes('INVOICE_CREATE') ||
        rolePermissions.includes('INVOICE_ISSUE') ||
        rolePermissions.includes('AGING_VIEW_CUSTOMER') ||
        rolePermissions.includes('AGING_VIEW_SUPPLIER')
      );
    case 'VIEW_STATEMENTS':
      return rolePermissions.includes('VIEW_FINANCE') || rolePermissions.includes('MANAGE_FINANCE') || rolePermissions.includes('APPROVE_FINANCE');
    case 'VIEW_CASH_BANKS':
    case 'MANAGE_CASH_BANKS':
    case 'REVERSE_EXPENSES':
      return rolePermissions.includes('MANAGE_FINANCE') || rolePermissions.includes('APPROVE_FINANCE');
    case 'EXPORT_REPORTS':
    case 'EXPORT_FINANCIAL_DOCUMENTS':
      return (
        rolePermissions.includes('EXPORT_REPORTS') ||
        rolePermissions.includes('EXPORT_FINANCIAL_DOCUMENTS') ||
        rolePermissions.includes('MANAGE_FINANCE') ||
        rolePermissions.includes('APPROVE_FINANCE')
      );
    case 'COMMISSION_VIEW':
    case 'COMMISSION_REPORTS_VIEW':
      return rolePermissions.includes('COMMISSION_VIEW') || rolePermissions.includes('COMMISSION_REPORTS_VIEW');
    case 'TAX_ANALYTICS_VIEW':
    case 'TAX_LIABILITY_VIEW':
      return (
        rolePermissions.includes('TAX_ANALYTICS_VIEW') ||
        rolePermissions.includes('TAX_LIABILITY_VIEW') ||
        rolePermissions.includes('TAX_LIABILITY_RECORD') ||
        rolePermissions.includes('MANAGE_FINANCE') ||
        rolePermissions.includes('APPROVE_FINANCE')
      );
    case 'MANAGE_TAX_RULES':
    case 'TAX_RULES_MANAGE':
      return (
        rolePermissions.includes('MANAGE_TAX_RULES') ||
        rolePermissions.includes('TAX_RULES_MANAGE') ||
        rolePermissions.includes('MANAGE_FINANCE') ||
        rolePermissions.includes('APPROVE_FINANCE')
      );
    case 'ATTACHMENTS_UNLINK':
      return rolePermissions.includes('ATTACHMENTS_EDIT_METADATA');
    case 'ARCHIVE_VIEW':
    case 'VIEW_ARCHIVE':
      return (
        rolePermissions.includes('ARCHIVE_VIEW') ||
        rolePermissions.includes('ARCHIVE_RECORD') ||
        rolePermissions.includes('ARCHIVE_BULK') ||
        rolePermissions.includes('ARCHIVE_RESTORE') ||
        rolePermissions.includes('MANAGE_SETTINGS')
      );
    case 'ARCHIVE_RECORD':
    case 'ARCHIVE_BULK':
    case 'ARCHIVE_RESTORE':
    case 'ARCHIVE_RETENTION_MANAGE':
      return rolePermissions.includes('MANAGE_SETTINGS');
    case 'USERS_VIEW':
    case 'USERS_MANAGE':
    case 'ROLES_MANAGE':
    case 'AUDIT_LOG_VIEW':
      return rolePermissions.includes('MANAGE_SETTINGS');
    default:
      return false;
  }
}

export function roleHasAnyPermission(rolePermissions: string[], requiredPermissions: string | string[]): boolean {
  const list = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  return list.some((perm) => roleHasSinglePermission(rolePermissions, perm));
}

export function canRoleAccessNavigationModule(role: Role | undefined | null, moduleId: NavigationModuleId): boolean {
  if (!role || role.isRetired) {
    return false;
  }
  const required = MODULE_NAVIGATION_REQUIRED_PERMISSIONS[moduleId] || ['MANAGE_SETTINGS'];
  return roleHasAnyPermission(role.permissions, required);
}

