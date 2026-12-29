/**
 * TigaTales™ Private Founder Admin Console Controller (v2.9.0)
 * ------------------------------------------------------------
 * Security: Every single query & write runs through Supabase Postgres RPCs
 * protected by `public.is_tigatales_admin()` against `public.admin_users`.
 * Non-admin users are locked out at BOTH UI and PostgreSQL server level.
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  const AUTH = window.READER_AUTH;
  if (!CONFIG || !AUTH) return;

  const BUSINESS_CATEGORIES = [
    { value: 'printing', label: 'Printing & Workbooks', driveFolder: 'Printing' },
    { value: 'ai_cloud', label: 'AI Studio / Cloud / Domain', driveFolder: 'AI & Cloud' },
    { value: 'teaching_supplies', label: 'Teaching Supplies & Stationery', driveFolder: 'Teaching Supplies' },
    { value: 'marketing', label: 'Marketing & Ads', driveFolder: 'Marketing' },
    { value: 'equipment', label: 'Hardware / TV / Equipment', driveFolder: 'Equipment' },
    { value: 'venue_ops', label: 'Centre / Event Ops', driveFolder: 'Centre Ops' },
    { value: 'misc_business', label: 'Other Business Expense', driveFolder: 'Other Business' },
  ];

  const RELIEF_CATEGORIES = [
    { value: 'relief_lifestyle', label: 'Lifestyle (Books / Tech / Internet)', driveFolder: 'Lifestyle' },
    { value: 'relief_sports', label: 'Sports Equipment & Gym', driveFolder: 'Sports' },
    { value: 'relief_education', label: 'Education / Upskilling Fees', driveFolder: 'Education' },
    { value: 'relief_medical', label: 'Medical / Dental / Vaccination', driveFolder: 'Medical' },
    { value: 'relief_childcare_sspn', label: 'Childcare / SSPN Savings', driveFolder: 'Childcare & SSPN' },
    { value: 'relief_insurance_epf', label: 'Life / Medical Insurance & EPF', driveFolder: 'Insurance & EPF' },
    { value: 'relief_other', label: 'Other LHDN Relief', driveFolder: 'Other Relief' },
  ];

  const PAYMENT_METHOD_LABELS = {
    duitnow: 'DuitNow / QR',
    card: 'Card',
    cash: 'Cash',
    fpx: 'FPX',
    ewallet: 'eWallet',
    bank_transfer: 'Bank Transfer',
  };

  const state = {
    activeTab: 'claims',
    adminEmail: '',
    vouchers: [],
    pendingClaims: [],
    sales: [],
    expenses: [],
    driveSettings: {
      bridgeUrl: '',
      bridgeSecret: '',
      rootFolder: 'TigaTales Tax & Receipts',
    },
    profiles: [],
    teachers: [],
    tuitionClasses: [],
    enrollments: [],
    teachingSessions: [],
    selectedMonth: currentMytMonth(),
    expensePeriod: currentMytMonth(),
    expenseScopeFilter: 'all',
    payrollMonth: currentMytMonth(),
    userQuery: '',
    uploadedFileKey: '',
  };

  const dom = {
    versionBadges: Array.from(document.querySelectorAll('[data-app-version]')),
    adminGate: document.getElementById('admin-gate'),
    gateStatusText: document.getElementById('gate-status-text'),
    gateSigninBox: document.getElementById('gate-signin-box'),
    btnAdminGoogle: document.getElementById('btn-admin-google'),
    gateDeniedBox: document.getElementById('gate-denied-box'),
    gateDeniedDetail: document.getElementById('gate-denied-detail'),
    btnDeniedSignout: document.getElementById('btn-denied-signout'),

    adminApp: document.getElementById('admin-app'),
    adminEmailBadge: document.getElementById('admin-email-badge'),
    btnRefreshAdmin: document.getElementById('btn-refresh-admin'),
    btnAdminSignout: document.getElementById('btn-admin-signout'),
    adminToast: document.getElementById('admin-toast'),

    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    tabPanels: {
      claims: document.getElementById('tab-claims'),
      vouchers: document.getElementById('tab-vouchers'),
      sales: document.getElementById('tab-sales'),
      expenses: document.getElementById('tab-expenses'),
      users: document.getElementById('tab-users'),
      tuition: document.getElementById('tab-tuition'),
      payroll: document.getElementById('tab-payroll'),
    },
    badgeClaimsCount: document.getElementById('badge-claims-count'),
    badgeVouchersCount: document.getElementById('badge-vouchers-count'),
    badgeExpensesCount: document.getElementById('badge-expenses-count'),
    badgeUsersCount: document.getElementById('badge-users-count'),
    badgeEnrollmentsCount: document.getElementById('badge-enrollments-count'),
    badgePendingSessions: document.getElementById('badge-pending-sessions'),

    claimsList: document.getElementById('claims-list'),

    voucherForm: document.getElementById('voucher-form'),
    vfCode: document.getElementById('vf-code'),
    vfLabel: document.getElementById('vf-label'),
    vfType: document.getElementById('vf-type'),
    vfValue: document.getElementById('vf-value'),
    vfMax: document.getElementById('vf-max'),
    vfMin: document.getElementById('vf-min'),
    vfLimit: document.getElementById('vf-limit'),
    vfExpires: document.getElementById('vf-expires'),
    vfActive: document.getElementById('vf-active'),
    btnResetVoucher: document.getElementById('btn-reset-voucher'),
    voucherMarginPreview: document.getElementById('voucher-margin-preview'),
    vouchersList: document.getElementById('vouchers-list'),

    salesMonthSelect: document.getElementById('sales-month-select'),
    kpiGross: document.getElementById('kpi-gross'),
    kpiCatSplit: document.getElementById('kpi-cat-split'),
    kpiNetpaid: document.getElementById('kpi-netpaid'),
    kpiDiscounts: document.getElementById('kpi-discounts'),
    kpiDeductions: document.getElementById('kpi-deductions'),
    kpiFeeSplit: document.getElementById('kpi-fee-split'),
    kpiCollectible: document.getElementById('kpi-collectible'),
    kpiDirect: document.getElementById('kpi-direct'),
    kpiWages: document.getElementById('kpi-wages'),
    kpiWagesSub: document.getElementById('kpi-wages-sub'),
    kpiExpenses: document.getElementById('kpi-expenses'),
    kpiExpensesSub: document.getElementById('kpi-expenses-sub'),
    kpiPretax: document.getElementById('kpi-pretax'),
    kpiPretaxSub: document.getElementById('kpi-pretax-sub'),
    kpiTakehome: document.getElementById('kpi-takehome'),
    kpiTax: document.getElementById('kpi-tax'),

    invCompany: document.getElementById('inv-company'),
    invBank: document.getElementById('inv-bank'),
    btnPrintInvoice: document.getElementById('btn-print-invoice'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnGotoExpenses: document.getElementById('btn-goto-expenses'),
    btnWhatsappInvoice: document.getElementById('btn-whatsapp-invoice'),
    btnMarkInvoiced: document.getElementById('btn-mark-invoiced'),
    btnMarkPaid: document.getElementById('btn-mark-paid'),

    recordSaleForm: document.getElementById('record-sale-form'),
    sfEmail: document.getElementById('sf-email'),
    sfChild: document.getElementById('sf-child'),
    sfAge: document.getElementById('sf-age'),
    sfPlan: document.getElementById('sf-plan'),
    sfVoucher: document.getElementById('sf-voucher'),
    sfChannel: document.getElementById('sf-channel'),
    sfCommPct: document.getElementById('sf-comm-pct'),
    sfNotes: document.getElementById('sf-notes'),
    sfApplyCredit: document.getElementById('sf-apply-credit'),
    btnSfPreviewCredit: document.getElementById('btn-sf-preview-credit'),
    sfCreditPreview: document.getElementById('sf-credit-preview'),
    salesTbody: document.getElementById('sales-tbody'),

    // Expenses & Tax Relief Tab
    expPeriodSelect: document.getElementById('exp-period-select'),
    btnExportTaxCsv: document.getElementById('btn-export-tax-csv'),
    expKpiBiz: document.getElementById('exp-kpi-biz'),
    expKpiBizSub: document.getElementById('exp-kpi-biz-sub'),
    expKpiBizTax: document.getElementById('exp-kpi-biz-tax'),
    expKpiBizTaxSub: document.getElementById('exp-kpi-biz-tax-sub'),
    expKpiRelief: document.getElementById('exp-kpi-relief'),
    expKpiReliefSub: document.getElementById('exp-kpi-relief-sub'),
    expKpiReliefTax: document.getElementById('exp-kpi-relief-tax'),
    expKpiReliefTaxSub: document.getElementById('exp-kpi-relief-tax-sub'),

    gdStatusPill: document.getElementById('gd-status-pill'),
    gdriveSettingsForm: document.getElementById('gdrive-settings-form'),
    gdBridgeUrl: document.getElementById('gd-bridge-url'),
    gdRootFolder: document.getElementById('gd-root-folder'),
    gdBridgeSecret: document.getElementById('gd-bridge-secret'),
    btnGdGenSecret: document.getElementById('btn-gd-gen-secret'),
    btnCopyGasCode: document.getElementById('btn-copy-gas-code'),
    btnSaveGdSettings: document.getElementById('btn-save-gd-settings'),
    btnTestGdBridge: document.getElementById('btn-test-gd-bridge'),
    gdTestResult: document.getElementById('gd-test-result'),

    expenseForm: document.getElementById('expense-form'),
    exfId: document.getElementById('exf-id'),
    exfDriveId: document.getElementById('exf-drive-id'),
    exfFileName: document.getElementById('exf-file-name'),
    exfFolderPath: document.getElementById('exf-folder-path'),
    exfScope: document.getElementById('exf-scope'),
    exfCategory: document.getElementById('exf-category'),
    exfDate: document.getElementById('exf-date'),
    exfAmount: document.getElementById('exf-amount'),
    exfVendor: document.getElementById('exf-vendor'),
    exfDesc: document.getElementById('exf-desc'),
    exfMethod: document.getElementById('exf-method'),
    exfFile: document.getElementById('exf-file'),
    btnUploadReceiptNow: document.getElementById('btn-upload-receipt-now'),
    exfUploadStatus: document.getElementById('exf-upload-status'),
    exfReceiptUrl: document.getElementById('exf-receipt-url'),
    exfNotes: document.getElementById('exf-notes'),
    exfTaxDeductible: document.getElementById('exf-tax-deductible'),
    exfTaxLabel: document.getElementById('exf-tax-label'),
    btnSaveExpense: document.getElementById('btn-save-expense'),
    btnResetExpense: document.getElementById('btn-reset-expense'),

    expScopeButtons: Array.from(document.querySelectorAll('.exp-scope-btn')),
    expCategorySummary: document.getElementById('exp-category-summary'),
    expensesTbody: document.getElementById('expenses-tbody'),

    usersSearch: document.getElementById('users-search'),
    usersList: document.getElementById('users-list'),

    // Tuition & Teachers Tab
    teacherForm: document.getElementById('teacher-form'),
    tfId: document.getElementById('tf-id'),
    tfName: document.getElementById('tf-name'),
    tfEmail: document.getElementById('tf-email'),
    tfPhone: document.getElementById('tf-phone'),
    tfPayType: document.getElementById('tf-pay-type'),
    tfRate: document.getElementById('tf-rate'),
    tfBonusStudent: document.getElementById('tf-bonus-student'),
    tfActive: document.getElementById('tf-active'),
    tfNotes: document.getElementById('tf-notes'),
    btnResetTeacher: document.getElementById('btn-reset-teacher'),
    teachersList: document.getElementById('teachers-list'),

    classForm: document.getElementById('class-form'),
    cfId: document.getElementById('cf-id'),
    cfName: document.getElementById('cf-name'),
    cfAge: document.getElementById('cf-age'),
    cfProg: document.getElementById('cf-prog'),
    cfSchedule: document.getElementById('cf-schedule'),
    cfTeacher: document.getElementById('cf-teacher'),
    cfRoomCost: document.getElementById('cf-room-cost'),
    btnResetClass: document.getElementById('btn-reset-class'),
    classesList: document.getElementById('classes-list'),

    enrollmentForm: document.getElementById('enrollment-form'),
    efId: document.getElementById('ef-id'),
    efEmail: document.getElementById('ef-email'),
    efStudent: document.getElementById('ef-student'),
    efClass: document.getElementById('ef-class'),
    efProg: document.getElementById('ef-prog'),
    efFee: document.getElementById('ef-fee'),
    efStatus: document.getElementById('ef-status'),
    efNotes: document.getElementById('ef-notes'),
    btnEfCheckCredit: document.getElementById('btn-ef-check-credit'),
    efCreditPreview: document.getElementById('ef-credit-preview'),
    btnResetEnrollment: document.getElementById('btn-reset-enrollment'),
    enrollmentsList: document.getElementById('enrollments-list'),

    // Payroll Tab
    payrollMonthSelect: document.getElementById('payroll-month-select'),
    prKpiHours: document.getElementById('pr-kpi-hours'),
    prKpiSessions: document.getElementById('pr-kpi-sessions'),
    prKpiPending: document.getElementById('pr-kpi-pending'),
    prKpiPendingCnt: document.getElementById('pr-kpi-pending-cnt'),
    prKpiApproved: document.getElementById('pr-kpi-approved'),
    prKpiPaid: document.getElementById('pr-kpi-paid'),
    payrollSummaryTbody: document.getElementById('payroll-summary-tbody'),
    payrollSessionsList: document.getElementById('payroll-sessions-list'),

    adminSessionForm: document.getElementById('admin-session-form'),
    asfTeacher: document.getElementById('asf-teacher'),
    asfClass: document.getElementById('asf-class'),
    asfDate: document.getElementById('asf-date'),
    asfDuration: document.getElementById('asf-duration'),
    asfStudents: document.getElementById('asf-students'),
    asfBonus: document.getElementById('asf-bonus'),
    asfNotes: document.getElementById('asf-notes'),

    printableInvoice: document.getElementById('printable-invoice'),
  };

  function todayMytDate() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function currentMytMonth() {
    return todayMytDate().slice(0, 7);
  }

  function fmtRm(n) {
    return `RM ${Number(n || 0).toFixed(2)}`;
  }

  function fmtDateMyt(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
      if (d.getUTCFullYear() >= 2090) return 'Lifetime';
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(d);
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function formatMonthLabel(ym) {
    if (ym === 'ALL') return 'All Months';
    const [y, m] = String(ym).split('-').map(Number);
    if (!y || !m) return ym;
    return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, isError = false) {
    if (!dom.adminToast) return;
    dom.adminToast.textContent = msg;
    dom.adminToast.classList.toggle('is-error', isError);
    dom.adminToast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => dom.adminToast.classList.add('hidden'), 4800);
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    dom.tabButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === tabName));
    });
    Object.entries(dom.tabPanels).forEach(([key, el]) => {
      if (el) el.classList.toggle('hidden', key !== tabName);
    });
  }

  function formatTeacherRate(t) {
    if (!t) return '—';
    const base = t.pay_type === 'per_session' ? `${fmtRm(t.base_rate_rm)}/session` : `${fmtRm(t.base_rate_rm)}/hr`;
    const bonus = Number(t.per_student_bonus_rm || 0);
    return bonus > 0 ? `${base} + ${fmtRm(bonus)}/kid` : base;
  }

  function programmeBadgeLabel(pt) {
    if (pt === 'tuition_2x') return 'Tuition 2×/wk (90m)';
    if (pt === 'tuition_1x') return 'Tuition 1×/wk (90m)';
    return 'App-Only';
  }

  // -------------------------------------------------------------------------
  // Load Dashboard (Server-Side Protected RPC)
  // -------------------------------------------------------------------------
  async function loadDashboard() {
    try {
      const data = await AUTH.callAdminRpc('admin_get_dashboard');
      state.adminEmail = data.adminEmail || '';
      state.vouchers = Array.isArray(data.vouchers) ? data.vouchers : [];
      state.pendingClaims = Array.isArray(data.pendingClaims) ? data.pendingClaims : [];
      state.sales = Array.isArray(data.sales) ? data.sales : [];
      state.expenses = Array.isArray(data.expenses) ? data.expenses : [];
      if (data.driveSettings && typeof data.driveSettings === 'object') {
        state.driveSettings = {
          bridgeUrl: String(data.driveSettings.bridgeUrl || '').trim(),
          bridgeSecret: String(data.driveSettings.bridgeSecret || '').trim(),
          rootFolder: String(data.driveSettings.rootFolder || 'TigaTales Tax & Receipts').trim() || 'TigaTales Tax & Receipts',
        };
      }
      state.profiles = Array.isArray(data.profiles) ? data.profiles : [];
      state.teachers = Array.isArray(data.teachers) ? data.teachers : [];
      state.tuitionClasses = Array.isArray(data.tuitionClasses) ? data.tuitionClasses : [];
      state.enrollments = Array.isArray(data.enrollments) ? data.enrollments : [];
      state.teachingSessions = Array.isArray(data.teachingSessions) ? data.teachingSessions : [];

      if (dom.adminEmailBadge) dom.adminEmailBadge.textContent = state.adminEmail;
      if (dom.badgeClaimsCount) dom.badgeClaimsCount.textContent = String(state.pendingClaims.length);
      if (dom.badgeVouchersCount) dom.badgeVouchersCount.textContent = String(state.vouchers.length);
      if (dom.badgeExpensesCount) dom.badgeExpensesCount.textContent = String(state.expenses.length);
      if (dom.badgeUsersCount) dom.badgeUsersCount.textContent = String(state.profiles.length);
      if (dom.badgeEnrollmentsCount) {
        dom.badgeEnrollmentsCount.textContent = String(state.enrollments.filter((e) => e.status === 'active').length);
      }
      if (dom.badgePendingSessions) {
        dom.badgePendingSessions.textContent = String(
          state.teachingSessions.filter((s) => s.wage_status === 'pending').length
        );
      }

      syncDriveSettingsUi();
      renderClaims();
      renderVouchers();
      renderMonthOptions();
      renderExpensePeriodOptions();
      renderSalesAndKpis();
      renderExpensesTab();
      renderUsers();
      renderTuitionDropdowns();
      renderTeachers();
      renderClasses();
      renderEnrollments();
      renderPayroll();
    } catch (err) {
      showToast((err && err.message) || 'Failed to load admin dashboard.', true);
    }
  }

  // -------------------------------------------------------------------------
  // Tab 1: Pending 24-Hour Payment Claims
  // -------------------------------------------------------------------------
  function renderClaims() {
    if (!dom.claimsList) return;
    if (!state.pendingClaims.length) {
      dom.claimsList.innerHTML = `<div class="empty-state">No pending payment approvals right now.</div>`;
      return;
    }

    dom.claimsList.innerHTML = '';
    state.pendingClaims.forEach((c) => {
      const remMs = new Date(c.approval_deadline_at).getTime() - Date.now();
      const remHrs = Math.max(0, Math.floor(remMs / 3600000));
      const remMins = Math.max(0, Math.floor((remMs % 3600000) / 60000));
      const isTuition = c.revenue_category === 'tuition' || String(c.plan_id || '').startsWith('tuition_');

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(c.email)}</span>
            <span class="pill ${isTuition ? 'pill-blue' : 'pill-gold'}">${escapeHtml(c.plan_label)} • ${fmtRm(c.final_amount_rm)}</span>
            ${c.voucher_code ? `<span class="pill pill-green">Voucher: ${escapeHtml(c.voucher_code)} (−${fmtRm(c.discount_rm)})</span>` : ''}
            ${Number(c.credit_applied_rm || 0) > 0 ? `<span class="pill pill-green">Credit Offset: −${fmtRm(c.credit_applied_rm)}</span>` : ''}
          </div>
          <div class="item-meta">
            Submitted ${fmtDateMyt(c.submitted_at)} • SLA Left: <strong>${remMs > 0 ? `${remHrs}h ${remMins}m` : 'Overdue'}</strong>
          </div>
        </div>
        <div class="item-actions">
          <select class="claim-channel-select" aria-label="Payment channel">
            <option value="dekaixuan_fpx"${!isTuition ? ' selected' : ''}>Dekaixuan FPX (RM 1.50 fee)</option>
            <option value="dekaixuan_card">Dekaixuan Card / eWallet (2.5% fee)</option>
            <option value="dekaixuan_centre"${isTuition ? ' selected' : ''}>Dekaixuan Centre Cash/DuitNow (RM 0 fee)</option>
          </select>
          <select class="claim-comm-select" aria-label="Dekaixuan commission rate">
            <option value="">Auto (${isTuition ? '30%' : '20%'})</option>
            <option value="20">20%</option>
            <option value="30">30%</option>
          </select>
          <button class="btn btn-sm btn-primary btn-approve-claim" type="button">✓ 1-Click Approve</button>
          <button class="btn btn-sm btn-danger-outline btn-reject-claim" type="button">Reject</button>
        </div>
      `;

      const chSel = card.querySelector('.claim-channel-select');
      const commSel = card.querySelector('.claim-comm-select');
      const approveBtn = card.querySelector('.btn-approve-claim');
      const rejectBtn = card.querySelector('.btn-reject-claim');

      approveBtn.addEventListener('click', async () => {
        approveBtn.disabled = true;
        approveBtn.textContent = 'Approving…';
        try {
          await AUTH.callAdminRpc('admin_approve_claim', {
            p_claim_id: c.id,
            p_payment_channel: chSel.value,
            p_commission_pct: commSel && commSel.value ? Number(commSel.value) : null,
          });
          showToast(`Approved ${c.email} (${c.plan_label}) & recorded sale!`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Approval failed.', true);
          approveBtn.disabled = false;
          approveBtn.textContent = '✓ 1-Click Approve';
        }
      });

      rejectBtn.addEventListener('click', async () => {
        if (!window.confirm(`Reject pending payment claim from ${c.email}?`)) return;
        try {
          await AUTH.callAdminRpc('admin_reject_claim', { p_claim_id: c.id });
          showToast(`Rejected claim from ${c.email}.`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Reject failed.', true);
        }
      });

      dom.claimsList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Tab 2: Voucher Manager + Live Margin Guard Preview (RM 39/109/199/349/240/420)
  // -------------------------------------------------------------------------
  function updateVoucherMarginPreview() {
    if (!dom.voucherMarginPreview) return;
    const type = dom.vfType.value;
    const val = Number(dom.vfValue.value || 0);
    const cap = dom.vfMax.value ? Number(dom.vfMax.value) : null;
    const minSpend = Number(dom.vfMin.value || 0);
    const samplePlan =
      minSpend >= 400 ? 420
        : minSpend >= 300 ? 349
          : minSpend >= 230 ? 240
            : minSpend >= 180 ? 199
              : minSpend >= 100 ? 109
                : 39;

    const isTuitionSample = samplePlan === 240 || samplePlan === 420;
    const commRate = isTuitionSample ? 0.30 : 0.20;
    const channelLabel = isTuitionSample ? 'Dekaixuan Centre' : 'Dekaixuan FPX';

    let disc = type === 'percent' ? (samplePlan * val) / 100 : val;
    if (cap !== null && cap >= 0) disc = Math.min(disc, cap);
    disc = Math.min(disc, samplePlan);

    const netPaid = Math.max(0, samplePlan - disc);
    const txnFee = isTuitionSample ? 0 : (netPaid > 0 ? 1.5 : 0);
    const afterTxn = Math.max(0, netPaid - txnFee);
    const dekaixuan = afterTxn * commRate;
    const preTax = Math.max(0, afterTxn - dekaixuan);
    const tax24 = preTax * 0.24;
    const takeHome = preTax - tax24;
    const netPct = netPaid > 0 ? ((takeHome / netPaid) * 100).toFixed(1) : '0.0';

    dom.voucherMarginPreview.innerHTML =
      `<strong>Margin Check (on RM ${samplePlan} ${isTuitionSample ? 'Tuition' : 'App'} plan, ${channelLabel}):</strong> ` +
      `Customer pays <strong>${fmtRm(netPaid)}</strong> (−${fmtRm(disc)}) → ` +
      `Txn Fee: −${fmtRm(txnFee)} → ` +
      `Dekaixuan ${Math.round(commRate * 100)}%: −${fmtRm(dekaixuan)} → ` +
      `Collectible: <strong>${fmtRm(preTax)}</strong> → ` +
      `After 24% tax: <strong>${fmtRm(takeHome)} (${netPct}% net)</strong>`;
  }

  function resetVoucherForm() {
    dom.voucherForm.reset();
    dom.vfType.value = 'percent';
    dom.vfValue.value = '10';
    dom.vfMin.value = '39';
    dom.vfActive.checked = true;
    updateVoucherMarginPreview();
  }

  function renderVouchers() {
    if (!dom.vouchersList) return;
    if (!state.vouchers.length) {
      dom.vouchersList.innerHTML = `<div class="empty-state">No vouchers yet. Create your first promo code above.</div>`;
      return;
    }

    dom.vouchersList.innerHTML = '';
    state.vouchers.forEach((v) => {
      const desc =
        v.discount_type === 'percent'
          ? `${Number(v.discount_value)}% off${v.max_discount_rm ? ` (cap ${fmtRm(v.max_discount_rm)})` : ''}`
          : `${fmtRm(v.discount_value)} flat off`;
      const uses = v.max_uses ? `${v.used_count} / ${v.max_uses} used` : `${v.used_count} used (∞)`;

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(v.code)}</span>
            <span class="pill ${v.is_active ? 'pill-green' : 'pill-grey'}">${v.is_active ? 'Active' : 'Paused'}</span>
            <span class="pill pill-gold">${desc}</span>
          </div>
          <div class="item-meta">
            ${escapeHtml(v.label)} • Min spend: ${fmtRm(v.min_spend_rm)} • ${uses}${v.expires_at ? ` • Expires ${fmtDateMyt(v.expires_at)}` : ''}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-sm btn-outline btn-edit-voucher" type="button">Edit</button>
          <button class="btn btn-sm btn-outline btn-toggle-voucher" type="button">${v.is_active ? 'Pause' : 'Activate'}</button>
          <button class="btn btn-sm btn-danger-outline btn-del-voucher" type="button">Delete</button>
        </div>
      `;

      card.querySelector('.btn-edit-voucher').addEventListener('click', () => {
        dom.vfCode.value = v.code;
        dom.vfLabel.value = v.label;
        dom.vfType.value = v.discount_type;
        dom.vfValue.value = v.discount_value;
        dom.vfMax.value = v.max_discount_rm ?? '';
        dom.vfMin.value = v.min_spend_rm ?? 0;
        dom.vfLimit.value = v.max_uses ?? '';
        dom.vfExpires.value = v.expires_at ? String(v.expires_at).slice(0, 10) : '';
        dom.vfActive.checked = Boolean(v.is_active);
        updateVoucherMarginPreview();
        dom.voucherForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      card.querySelector('.btn-toggle-voucher').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_upsert_voucher', {
            p_code: v.code,
            p_label: v.label,
            p_discount_type: v.discount_type,
            p_discount_value: Number(v.discount_value),
            p_max_discount_rm: v.max_discount_rm != null ? Number(v.max_discount_rm) : null,
            p_min_spend_rm: Number(v.min_spend_rm || 0),
            p_max_uses: v.max_uses != null ? Number(v.max_uses) : null,
            p_is_active: !v.is_active,
            p_expires_at: v.expires_at || null,
          });
          showToast(`Voucher ${v.code} is now ${!v.is_active ? 'Active' : 'Paused'}.`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Could not toggle voucher.', true);
        }
      });

      card.querySelector('.btn-del-voucher').addEventListener('click', async () => {
        if (!window.confirm(`Permanently delete voucher ${v.code}?`)) return;
        try {
          await AUTH.callAdminRpc('admin_delete_voucher', { p_code: v.code });
          showToast(`Deleted voucher ${v.code}.`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Delete failed.', true);
        }
      });

      dom.vouchersList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Tab 3: Combined Monthly Sales, P&L & 1-Click Dekaixuan PDF Invoice
  // -------------------------------------------------------------------------
  function collectMonths() {
    const set = new Set([currentMytMonth()]);
    state.sales.forEach((s) => { if (s.invoice_month) set.add(s.invoice_month); });
    state.teachingSessions.forEach((s) => { if (s.pay_month) set.add(s.pay_month); });
    state.expenses.forEach((e) => { if (e.expense_month) set.add(e.expense_month); });
    return Array.from(set).sort().reverse();
  }

  function renderMonthOptions() {
    const months = collectMonths();
    if (!months.includes(state.selectedMonth) && state.selectedMonth !== 'ALL') {
      state.selectedMonth = months[0];
    }
    if (!months.includes(state.payrollMonth) && state.payrollMonth !== 'ALL') {
      state.payrollMonth = months[0];
    }

    const html = (cur) =>
      months.map((m) => `<option value="${escapeHtml(m)}"${m === cur ? ' selected' : ''}>${escapeHtml(formatMonthLabel(m))}</option>`).join('') +
      `<option value="ALL"${cur === 'ALL' ? ' selected' : ''}>All Months (Year-to-Date)</option>`;

    if (dom.salesMonthSelect) dom.salesMonthSelect.innerHTML = html(state.selectedMonth);
    if (dom.payrollMonthSelect) dom.payrollMonthSelect.innerHTML = html(state.payrollMonth);
  }

  function getFilteredSales() {
    if (state.selectedMonth === 'ALL') return state.sales;
    return state.sales.filter((s) => s.invoice_month === state.selectedMonth);
  }

  function getSessionsForMonth(month) {
    if (month === 'ALL') return state.teachingSessions;
    return state.teachingSessions.filter((s) => s.pay_month === month);
  }

  function getExpensesForMonth(month) {
    if (month === 'ALL') return state.expenses;
    return state.expenses.filter((e) => e.expense_month === month);
  }

  function computeSummary(rows, sessionRows = [], expenseRows = []) {
    const sum = {
      count: rows.length,
      gross: 0,
      appGross: 0,
      tuitionGross: 0,
      discounts: 0,
      credits: 0,
      netPaid: 0,
      gatewayFees: 0,
      commission: 0,
      dekaixuanCollectible: 0,
      dekaixuanNetPaid: 0,
      dekaixuanCentreNet: 0,
      dekaixuanOnlineNet: 0,
      dekaixuanCount: 0,
      directNet: 0,
      totalCreatorIncome: 0,
      approvedWages: 0,
      pendingWages: 0,
      approvedSessionCount: 0,
      pendingSessionCount: 0,
      businessExpenses: 0,
      businessExpenseCount: 0,
      deductibleBusinessExpenses: 0,
      nonDeductibleBusinessExpenses: 0,
      personalReliefs: 0,
      personalReliefCount: 0,
      taxableBusinessIncome: 0,
      netProfitPreTax: 0,
      tax24: 0,
      takeHome: 0,
    };

    rows.forEach((r) => {
      const gross = Number(r.gross_amount_rm || 0);
      const disc = Number(r.discount_rm || 0);
      const credit = Number(r.credit_applied_rm || 0);
      const paid = Number(r.net_paid_rm || 0);
      const gw = Number(r.gateway_fee_rm || 0);
      const comm = Number(r.commission_rm || 0);
      const netCreator = Number(r.net_payable_to_creator_rm || 0);
      const isTuition = r.revenue_category === 'tuition' || String(r.plan_id || '').startsWith('tuition_');

      sum.gross += gross;
      if (isTuition) sum.tuitionGross += gross;
      else sum.appGross += gross;

      sum.discounts += disc;
      sum.credits += credit;
      sum.netPaid += paid;
      sum.gatewayFees += gw;
      sum.commission += comm;
      sum.totalCreatorIncome += netCreator;

      const ch = String(r.payment_channel || '');
      if (ch.startsWith('dekaixuan_')) {
        sum.dekaixuanCount += 1;
        sum.dekaixuanNetPaid += paid;
        sum.dekaixuanCollectible += netCreator;
        if (ch === 'dekaixuan_centre') sum.dekaixuanCentreNet += netCreator;
        else sum.dekaixuanOnlineNet += netCreator;
      } else {
        sum.directNet += netCreator;
      }
    });

    sessionRows.forEach((s) => {
      if (s.wage_status === 'approved' || s.wage_status === 'paid') {
        sum.approvedWages += Number(s.computed_wage_rm || 0);
        sum.approvedSessionCount += 1;
      } else if (s.wage_status === 'pending') {
        sum.pendingWages += Number(s.computed_wage_rm || 0);
        sum.pendingSessionCount += 1;
      }
    });

    expenseRows.forEach((e) => {
      const amt = Number(e.amount_rm || 0);
      if (e.expense_scope === 'personal_relief') {
        sum.personalReliefs += amt;
        sum.personalReliefCount += 1;
      } else {
        sum.businessExpenses += amt;
        sum.businessExpenseCount += 1;
        if (e.tax_deductible !== false) sum.deductibleBusinessExpenses += amt;
        else sum.nonDeductibleBusinessExpenses += amt;
      }
    });

    sum.netProfitPreTax = sum.totalCreatorIncome - sum.approvedWages - sum.businessExpenses;
    sum.taxableBusinessIncome = Math.max(0, sum.totalCreatorIncome - sum.approvedWages - sum.deductibleBusinessExpenses);
    sum.tax24 = sum.taxableBusinessIncome * 0.24;
    sum.takeHome = sum.netProfitPreTax - sum.tax24;
    return sum;
  }

  function renderSalesAndKpis() {
    const rows = getFilteredSales();
    const sessRows = getSessionsForMonth(state.selectedMonth);
    const expRows = getExpensesForMonth(state.selectedMonth);
    const s = computeSummary(rows, sessRows, expRows);

    dom.kpiGross.textContent = fmtRm(s.gross);
    if (dom.kpiCatSplit) dom.kpiCatSplit.textContent = `App: ${fmtRm(s.appGross)} • Tuition: ${fmtRm(s.tuitionGross)}`;
    dom.kpiNetpaid.textContent = fmtRm(s.netPaid);
    dom.kpiDiscounts.textContent = `Vouchers: −${fmtRm(s.discounts)} • Credits: −${fmtRm(s.credits)}`;
    dom.kpiDeductions.textContent = `−${fmtRm(s.commission + s.gatewayFees)}`;
    dom.kpiFeeSplit.textContent = `Comm: ${fmtRm(s.commission)} • Txn Fees: ${fmtRm(s.gatewayFees)}`;
    dom.kpiCollectible.textContent = fmtRm(s.dekaixuanCollectible);
    dom.kpiDirect.textContent =
      `Centre Cash/DuitNow: ${fmtRm(s.dekaixuanCentreNet)} • Online: ${fmtRm(s.dekaixuanOnlineNet)}` +
      (s.directNet > 0 ? ` • Legacy: ${fmtRm(s.directNet)}` : '');
    if (dom.kpiWages) dom.kpiWages.textContent = `−${fmtRm(s.approvedWages)}`;
    if (dom.kpiWagesSub) dom.kpiWagesSub.textContent = `${s.approvedSessionCount} approved/paid • ${s.pendingSessionCount} pending`;
    if (dom.kpiExpenses) dom.kpiExpenses.textContent = `−${fmtRm(s.businessExpenses)}`;
    if (dom.kpiExpensesSub) {
      dom.kpiExpensesSub.textContent =
        `${s.businessExpenseCount} business receipt(s)` +
        (s.nonDeductibleBusinessExpenses > 0 ? ` • Non-ded: ${fmtRm(s.nonDeductibleBusinessExpenses)}` : '');
    }
    if (dom.kpiPretax) dom.kpiPretax.textContent = fmtRm(s.netProfitPreTax);
    if (dom.kpiPretaxSub) {
      dom.kpiPretaxSub.textContent = `Taxable: ${fmtRm(s.taxableBusinessIncome)}`;
    }
    dom.kpiTakehome.textContent = fmtRm(s.takeHome);
    dom.kpiTax.textContent =
      `Tax (24%): ${fmtRm(s.tax24)}` +
      (s.personalReliefs > 0 ? ` • Reliefs: ${fmtRm(s.personalReliefs)}` : '');

    const periodLabel = formatMonthLabel(state.selectedMonth);
    const company = (dom.invCompany && dom.invCompany.value.trim()) || 'Dekaixuan';
    const invNo = `INV-TT-${state.selectedMonth.replace('-', '')}-001`;
    const waMsg =
      `*TigaTales™ Monthly Settlement Summary (${periodLabel})*\n` +
      `Invoice No: ${invNo}\n` +
      `Billed To: ${company}\n` +
      `• Dekaixuan Transactions: ${s.dekaixuanCount}\n` +
      `• Net Collected: ${fmtRm(s.dekaixuanNetPaid)}\n` +
      `• Less Payment Transaction Fees: −${fmtRm(s.gatewayFees)}\n` +
      `• Less Dekaixuan Commission (20% App / 30% Tuition): −${fmtRm(s.commission)}\n` +
      `*Total Net Payable to Ph. William Chai Yee Sian: ${fmtRm(s.dekaixuanCollectible)}*\n` +
      `Thank you!`;
    if (dom.btnWhatsappInvoice) {
      dom.btnWhatsappInvoice.href = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
    }

    if (!rows.length) {
      dom.salesTbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:#685b52;">No sales recorded for ${escapeHtml(periodLabel)} yet.</td></tr>`;
      return;
    }

    dom.salesTbody.innerHTML = rows
      .map((r) => {
        const stClass =
          r.payout_status === 'paid' ? 'pill-green' : r.payout_status === 'invoiced' ? 'pill-gold' : 'pill-grey';
        const chLabel =
          r.payment_channel === 'dekaixuan_fpx' ? 'Dekaixuan FPX'
            : r.payment_channel === 'dekaixuan_card' ? 'Dekaixuan Card'
              : r.payment_channel === 'dekaixuan_centre' ? 'Dekaixuan Centre'
                : r.payment_channel === 'direct_cash' ? 'Legacy Direct Cash'
                  : 'Legacy Direct DuitNow';
        const isTuition = r.revenue_category === 'tuition' || String(r.plan_id || '').startsWith('tuition_');
        const discParts = [];
        if (r.voucher_code) discParts.push(`${escapeHtml(r.voucher_code)} (−${fmtRm(r.discount_rm)})`);
        if (Number(r.credit_applied_rm || 0) > 0) discParts.push(`Credit (−${fmtRm(r.credit_applied_rm)})`);
        return `
          <tr>
            <td>${fmtDateMyt(r.paid_at)}</td>
            <td><strong>${escapeHtml(r.customer_email)}</strong>${r.child_name ? `<div style="font-size:0.78rem;color:#685b52;">Child: ${escapeHtml(r.child_name)}</div>` : ''}</td>
            <td><span class="pill ${isTuition ? 'pill-blue' : 'pill-grey'}">${escapeHtml(r.plan_label)}</span></td>
            <td>${discParts.length ? discParts.join(' • ') : '—'}</td>
            <td class="num"><strong>${fmtRm(r.net_paid_rm)}</strong></td>
            <td>${chLabel} (−${fmtRm(r.gateway_fee_rm)})</td>
            <td class="num">−${fmtRm(r.commission_rm)} (${Number(r.commission_rate_pct || 0)}%)</td>
            <td class="num"><strong style="color:#215e43">${fmtRm(r.net_payable_to_creator_rm)}</strong></td>
            <td><span class="pill ${stClass}">${escapeHtml(r.payout_status)}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  function buildAndPrintInvoice() {
    const rows = getFilteredSales().filter((r) => String(r.payment_channel || '').startsWith('dekaixuan_'));
    const s = computeSummary(rows);
    const periodLabel = formatMonthLabel(state.selectedMonth);
    const invNo = `INV-TT-${state.selectedMonth.replace('-', '')}-001`;
    const company = (dom.invCompany && dom.invCompany.value.trim()) || 'Dekaixuan';
    const bankInfo = (dom.invBank && dom.invBank.value.trim()) || 'Please remit via DuitNow / Online Bank Transfer to Ph. William Chai Yee Sian';
    const todayStr = fmtDateMyt(new Date().toISOString());

    const rowsHtml = rows.length
      ? rows
          .map(
            (r, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${fmtDateMyt(r.paid_at)}</td>
            <td>${escapeHtml(r.customer_email)}${r.child_name ? `<div style="font-size:0.78rem;color:#685b52;">Child: ${escapeHtml(r.child_name)}</div>` : ''}</td>
            <td>${escapeHtml(r.plan_label)}</td>
            <td>${r.voucher_code ? escapeHtml(r.voucher_code) : '—'}</td>
            <td class="num">${fmtRm(r.net_paid_rm)}</td>
            <td class="num">−${fmtRm(r.gateway_fee_rm)}</td>
            <td class="num">−${fmtRm(r.commission_rm)} (${Number(r.commission_rate_pct || 0)}%)</td>
            <td class="num"><strong>${fmtRm(r.net_payable_to_creator_rm)}</strong></td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="9" style="text-align:center;padding:14px;">No Dekaixuan-channel sales recorded in ${escapeHtml(periodLabel)}.</td></tr>`;

    dom.printableInvoice.innerHTML = `
      <div class="inv-doc">
        <div class="inv-header">
          <div class="inv-brand">
            <img src="./assets/icons/tigatales-logo.svg" alt="" width="44" height="44" />
            <div>
              <h1>TigaTales™</h1>
              <div style="font-size:12px;color:#555;">Trilingual Children's Storybooks &amp; Tuition • Created by ${escapeHtml(CONFIG.creatorName)}</div>
            </div>
          </div>
          <div class="inv-meta">
            <strong style="font-size:16px;">MONTHLY SETTLEMENT INVOICE</strong><br/>
            Invoice No: <strong>${escapeHtml(invNo)}</strong><br/>
            Statement Period: <strong>${escapeHtml(periodLabel)}</strong><br/>
            Issue Date: ${escapeHtml(todayStr)}
          </div>
        </div>
        <div class="inv-parties">
          <div>
            <strong>FROM (Creator / Licensor):</strong><br/>
            ${escapeHtml(CONFIG.creatorName)}<br/>
            TigaTales™ Digital Publishing<br/>
            WhatsApp: ${escapeHtml((CONFIG.support && CONFIG.support.whatsappDisplay) || '+6011-1099 0693')}
          </div>
          <div style="text-align:right;">
            <strong>BILL TO (Collection Partner):</strong><br/>
            ${escapeHtml(company)}<br/>
            Commission: 20% App Subscriptions • 30% Tuition Classes (after transaction fee)
          </div>
        </div>
        <table class="inv-table">
          <thead>
            <tr>
              <th>#</th><th>Date</th><th>Subscriber Email</th><th>Plan</th><th>Voucher</th>
              <th class="num">Net Paid</th><th class="num">Txn Fee</th><th class="num">Dekaixuan Comm</th><th class="num">Net Payable</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <table class="inv-totals">
          <tr><td>Gross List Value</td><td class="num">${fmtRm(s.gross)}</td></tr>
          <tr><td>Less Voucher Discounts</td><td class="num">−${fmtRm(s.discounts)}</td></tr>
          <tr><td>Less Upgrade Credits Applied</td><td class="num">−${fmtRm(s.credits)}</td></tr>
          <tr><td><strong>Net Collected by ${escapeHtml(company)}</strong></td><td class="num">${fmtRm(s.netPaid)}</td></tr>
          <tr><td>Less Payment Transaction Fees</td><td class="num">−${fmtRm(s.gatewayFees)}</td></tr>
          <tr><td>Less ${escapeHtml(company)} Commission (20% App / 30% Tuition)</td><td class="num">−${fmtRm(s.commission)}</td></tr>
          <tr class="grand"><td>TOTAL PAYABLE TO CREATOR</td><td class="num">${fmtRm(s.dekaixuanCollectible)}</td></tr>
        </table>
        <div class="inv-foot">
          <strong>Payment Instructions:</strong> ${escapeHtml(bankInfo)}<br/>
          <em>Tax Reference (Creator Private Note — 24% LHDN Bracket): Est. Tax ${fmtRm(s.tax24)} • Est. Net After-Tax ${fmtRm(s.takeHome)}.</em>
        </div>
      </div>
    `;
    window.print();
  }

  function exportMonthlyCsv() {
    const rows = getFilteredSales();
    const sessRows = getSessionsForMonth(state.selectedMonth).filter(
      (s) => s.wage_status === 'approved' || s.wage_status === 'paid'
    );
    const expRows = getExpensesForMonth(state.selectedMonth);
    if (!rows.length && !sessRows.length && !expRows.length) {
      showToast('No sales, payroll, or expense rows to export for this month.', true);
      return;
    }

    const s = computeSummary(rows, sessRows, expRows);
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const lines = [
      'SECTION,Month,DateMYT,Party,Item,GrossOrBaseRM,DiscountOrCreditRM,NetPaidOrBonusRM,ChannelOrMins,GatewayOrStudents,CommissionRM,NetToCreatorOrWageRM,Status,Notes',
    ];
    rows.forEach((r) => {
      lines.push([
        'SALE',
        r.invoice_month,
        fmtDateMyt(r.paid_at),
        r.customer_email,
        `${r.revenue_category || 'app'}: ${r.plan_label}`,
        Number(r.gross_amount_rm || 0).toFixed(2),
        (Number(r.discount_rm || 0) + Number(r.credit_applied_rm || 0)).toFixed(2),
        Number(r.net_paid_rm || 0).toFixed(2),
        r.payment_channel,
        Number(r.gateway_fee_rm || 0).toFixed(2),
        Number(r.commission_rm || 0).toFixed(2),
        Number(r.net_payable_to_creator_rm || 0).toFixed(2),
        r.payout_status,
        r.notes || '',
      ].map(csvCell).join(','));
    });

    sessRows.forEach((sr) => {
      lines.push([
        'TEACHER_WAGE',
        sr.pay_month,
        fmtDateMyt(sr.session_date),
        sr.teacher_name || sr.teacher_email || '',
        sr.class_name || sr.book_title || 'Tuition Class',
        Number(sr.base_rate_snapshot_rm || 0).toFixed(2),
        '0.00',
        Number(sr.bonus_rm || 0).toFixed(2),
        `${sr.duration_minutes} mins`,
        `${sr.student_count} students`,
        '0.00',
        (-Number(sr.computed_wage_rm || 0)).toFixed(2),
        sr.wage_status,
        sr.lesson_notes || '',
      ].map(csvCell).join(','));
    });

    expRows.forEach((e) => {
      const isRelief = e.expense_scope === 'personal_relief';
      const meta = getCategoryMeta(e.expense_scope, e.category);
      const amt = Number(e.amount_rm || 0);
      lines.push([
        isRelief ? 'PERSONAL_TAX_RELIEF' : 'BUSINESS_EXPENSE',
        e.expense_month,
        fmtDateMyt(e.expense_date),
        e.vendor || '—',
        `${meta.label}: ${e.description}`,
        amt.toFixed(2),
        '0.00',
        amt.toFixed(2),
        PAYMENT_METHOD_LABELS[e.payment_method] || e.payment_method,
        e.tax_deductible !== false ? 'Tax Deductible' : 'Non-Deductible',
        '0.00',
        isRelief ? '0.00' : (-amt).toFixed(2),
        isRelief ? 'lhdn_relief_only' : 'business_pnl',
        [e.notes || '', e.receipt_url || ''].filter(Boolean).join(' | '),
      ].map(csvCell).join(','));
    });

    lines.push([
      'SUMMARY', state.selectedMonth, '', 'PROJECT P&L', 'Net Profit Pre-Tax (After Wages & Business Expenses)',
      s.gross.toFixed(2), (s.discounts + s.credits).toFixed(2), s.netPaid.toFixed(2),
      `BizExp: ${s.businessExpenses.toFixed(2)}`, `Wages: ${s.approvedWages.toFixed(2)}`,
      s.commission.toFixed(2), s.netProfitPreTax.toFixed(2), 'pre_tax',
      `Taxable: ${s.taxableBusinessIncome.toFixed(2)} | ReliefsLogged: ${s.personalReliefs.toFixed(2)}`,
    ].map(csvCell).join(','));

    lines.push([
      'SUMMARY', state.selectedMonth, '', 'PROJECT P&L', 'Est. Take-Home After 24% LHDN Tax',
      s.netProfitPreTax.toFixed(2), '0.00', s.tax24.toFixed(2),
      'Tax 24%', '', '0.00', s.takeHome.toFixed(2), 'after_tax', '',
    ].map(csvCell).join(','));

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TigaTales-PnL-${state.selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported TigaTales-PnL-${state.selectedMonth}.csv`);
  }

  // -------------------------------------------------------------------------
  // Tab 3B: Project Expenses, Personal Tax Relief Vault & Google Drive Upload
  // -------------------------------------------------------------------------
  function getCategoryList(scope) {
    return scope === 'personal_relief' ? RELIEF_CATEGORIES : BUSINESS_CATEGORIES;
  }

  function getCategoryMeta(scope, value) {
    const list = getCategoryList(scope);
    return list.find((c) => c.value === value) || { value, label: value || 'Other', driveFolder: 'Other' };
  }

  function populateExpenseCategories(selectedValue = '') {
    if (!dom.exfCategory || !dom.exfScope) return;
    const scope = dom.exfScope.value;
    const list = getCategoryList(scope);
    dom.exfCategory.innerHTML = list
      .map((c) => `<option value="${escapeHtml(c.value)}"${c.value === selectedValue ? ' selected' : ''}>${escapeHtml(c.label)}</option>`)
      .join('');
    if (dom.exfTaxLabel) {
      dom.exfTaxLabel.textContent =
        scope === 'personal_relief'
          ? 'Eligible Personal Tax Relief (LHDN)'
          : 'Tax-Deductible Business Expense';
    }
  }

  function isDriveBridgeConfigured() {
    return Boolean(
      state.driveSettings &&
      state.driveSettings.bridgeUrl &&
      state.driveSettings.bridgeUrl.startsWith('https://script.google.com/') &&
      state.driveSettings.bridgeSecret
    );
  }

  function syncDriveSettingsUi() {
    if (dom.gdBridgeUrl) dom.gdBridgeUrl.value = state.driveSettings.bridgeUrl || '';
    if (dom.gdBridgeSecret) dom.gdBridgeSecret.value = state.driveSettings.bridgeSecret || '';
    if (dom.gdRootFolder) dom.gdRootFolder.value = state.driveSettings.rootFolder || 'TigaTales Tax & Receipts';
    if (dom.gdStatusPill) {
      const ok = isDriveBridgeConfigured();
      dom.gdStatusPill.textContent = ok ? 'Connected to Google Drive' : 'Not Connected — Manual Links';
      dom.gdStatusPill.className = `pill ${ok ? 'pill-green' : 'pill-grey'}`;
    }
  }

  function safeHttpUrl(url) {
    const s = String(url || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function renderExpensePeriodOptions() {
    if (!dom.expPeriodSelect) return;
    const months = collectMonths();
    const yearsSet = new Set([currentMytMonth().slice(0, 4)]);
    state.expenses.forEach((e) => {
      if (e.tax_year) yearsSet.add(String(e.tax_year));
      else if (e.expense_date) yearsSet.add(String(e.expense_date).slice(0, 4));
    });
    const years = Array.from(yearsSet).sort().reverse();
    const valid = new Set([...months, ...years.map((y) => `YEAR:${y}`), 'ALL']);
    if (!valid.has(state.expensePeriod)) {
      state.expensePeriod = months[0];
    }

    const parts = [];
    parts.push('<optgroup label="By Month">');
    months.forEach((m) => {
      parts.push(`<option value="${escapeHtml(m)}"${m === state.expensePeriod ? ' selected' : ''}>${escapeHtml(formatMonthLabel(m))}</option>`);
    });
    parts.push('</optgroup>');
    parts.push('<optgroup label="By Tax Year (LHDN YA)">');
    years.forEach((y) => {
      const val = `YEAR:${y}`;
      parts.push(`<option value="${val}"${val === state.expensePeriod ? ' selected' : ''}>YA ${escapeHtml(y)} (Full Year)</option>`);
    });
    parts.push('</optgroup>');
    parts.push(`<option value="ALL"${state.expensePeriod === 'ALL' ? ' selected' : ''}>All Records (All Years)</option>`);
    dom.expPeriodSelect.innerHTML = parts.join('');
  }

  function getExpensesForPeriod() {
    const p = state.expensePeriod;
    if (p === 'ALL') return state.expenses;
    if (String(p).startsWith('YEAR:')) {
      const yr = String(p).slice(5);
      return state.expenses.filter((e) => String(e.tax_year || String(e.expense_date || '').slice(0, 4)) === yr);
    }
    return state.expenses.filter((e) => e.expense_month === p);
  }

  function renderExpensesTab() {
    if (!dom.expensesTbody) return;
    const periodRows = getExpensesForPeriod();
    let bizTotal = 0;
    let bizDedTotal = 0;
    let bizCount = 0;
    let relTotal = 0;
    let relDedTotal = 0;
    let relCount = 0;

    periodRows.forEach((e) => {
      const amt = Number(e.amount_rm || 0);
      if (e.expense_scope === 'personal_relief') {
        relTotal += amt;
        relCount += 1;
        if (e.tax_deductible !== false) relDedTotal += amt;
      } else {
        bizTotal += amt;
        bizCount += 1;
        if (e.tax_deductible !== false) bizDedTotal += amt;
      }
    });

    if (dom.expKpiBiz) dom.expKpiBiz.textContent = fmtRm(bizTotal);
    if (dom.expKpiBizSub) dom.expKpiBizSub.textContent = `${bizCount} receipt(s) (in P&L)`;
    if (dom.expKpiBizTax) dom.expKpiBizTax.textContent = fmtRm(bizDedTotal * 0.24);
    if (dom.expKpiBizTaxSub) dom.expKpiBizTaxSub.textContent = `On ${fmtRm(bizDedTotal)} deductible`;
    if (dom.expKpiRelief) dom.expKpiRelief.textContent = fmtRm(relTotal);
    if (dom.expKpiReliefSub) dom.expKpiReliefSub.textContent = `${relCount} receipt(s) (out of P&L)`;
    if (dom.expKpiReliefTax) dom.expKpiReliefTax.textContent = fmtRm(relDedTotal * 0.24);
    if (dom.expKpiReliefTaxSub) dom.expKpiReliefTaxSub.textContent = 'Subject to LHDN yearly caps';

    dom.expScopeButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.expScope === state.expenseScopeFilter));
    });

    const filtered = state.expenseScopeFilter === 'all'
      ? periodRows
      : periodRows.filter((e) => e.expense_scope === state.expenseScopeFilter);

    // Category summary pills
    if (dom.expCategorySummary) {
      const catTotals = new Map();
      filtered.forEach((e) => {
        const meta = getCategoryMeta(e.expense_scope, e.category);
        const key = `${e.expense_scope}:${meta.label}`;
        catTotals.set(key, {
          scope: e.expense_scope,
          label: meta.label,
          total: (catTotals.get(key)?.total || 0) + Number(e.amount_rm || 0),
        });
      });
      const pills = Array.from(catTotals.values())
        .sort((a, b) => b.total - a.total)
        .slice(0, 6)
        .map((item) => `<span class="pill ${item.scope === 'personal_relief' ? 'pill-purple' : 'pill-grey'}">${escapeHtml(item.label)}: ${fmtRm(item.total)}</span>`);
      dom.expCategorySummary.innerHTML = pills.join('');
    }

    if (!filtered.length) {
      dom.expensesTbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:24px;color:#685b52;">No expense or tax relief records for this selection yet.</td></tr>`;
      return;
    }

    dom.expensesTbody.innerHTML = '';
    filtered.forEach((e) => {
      const isRelief = e.expense_scope === 'personal_relief';
      const meta = getCategoryMeta(e.expense_scope, e.category);
      const url = safeHttpUrl(e.receipt_url);
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${fmtDateMyt(e.expense_date)}</td>
        <td>
          <span class="pill ${isRelief ? 'pill-purple' : 'pill-gold'}">${isRelief ? 'Personal Relief' : 'Business P&amp;L'}</span>
          <div class="receipt-folder-note">${escapeHtml(meta.label)}</div>
        </td>
        <td>
          <strong>${escapeHtml(e.vendor || '—')}</strong>
          <div class="receipt-folder-note">${escapeHtml(e.description)}</div>
          ${e.notes ? `<div class="receipt-folder-note">${escapeHtml(e.notes)}</div>` : ''}
        </td>
        <td>${escapeHtml(PAYMENT_METHOD_LABELS[e.payment_method] || e.payment_method)}</td>
        <td class="num">
          <strong>${fmtRm(e.amount_rm)}</strong>
          <div class="receipt-folder-note">${e.tax_deductible !== false ? 'Deductible' : 'Non-ded.'}</div>
        </td>
        <td>
          ${url
            ? `<a class="receipt-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">View Receipt ↗</a>`
            : `<span class="pill pill-amber">No receipt</span>`}
          ${e.receipt_folder_path ? `<span class="receipt-folder-note">${escapeHtml(e.receipt_folder_path)}</span>` : ''}
        </td>
        <td>
          <div class="item-actions">
            <button class="btn btn-sm btn-outline btn-edit-exp" type="button">Edit</button>
            <button class="btn btn-sm btn-danger-outline btn-del-exp" type="button">Delete</button>
          </div>
        </td>
      `;

      tr.querySelector('.btn-edit-exp').addEventListener('click', () => editExpense(e));
      tr.querySelector('.btn-del-exp').addEventListener('click', async () => {
        if (!window.confirm(`Delete expense "${e.description}" (${fmtRm(e.amount_rm)})?`)) return;
        try {
          await AUTH.callAdminRpc('admin_delete_expense', { p_id: e.id });
          showToast('Expense deleted.');
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Could not delete expense.', true);
        }
      });

      dom.expensesTbody.appendChild(tr);
    });
  }

  function setUploadStatus(msg, tone = '') {
    if (!dom.exfUploadStatus) return;
    dom.exfUploadStatus.textContent = msg;
    dom.exfUploadStatus.className = 'receipt-upload-status' + (tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : '');
  }

  function resetExpenseForm() {
    if (!dom.expenseForm) return;
    dom.expenseForm.reset();
    dom.exfId.value = '';
    dom.exfDriveId.value = '';
    dom.exfFileName.value = '';
    dom.exfFolderPath.value = '';
    dom.exfScope.value = 'business';
    dom.exfDate.value = todayMytDate();
    dom.exfMethod.value = 'duitnow';
    dom.exfTaxDeductible.checked = true;
    state.uploadedFileKey = '';
    populateExpenseCategories('printing');
    setUploadStatus('Select a receipt photo or PDF to auto-upload to Google Drive, or paste a private Drive link below.');
  }

  function editExpense(e) {
    if (!dom.expenseForm) return;
    dom.exfId.value = e.id || '';
    dom.exfScope.value = e.expense_scope || 'business';
    populateExpenseCategories(e.category || '');
    dom.exfDate.value = String(e.expense_date || todayMytDate()).slice(0, 10);
    dom.exfAmount.value = Number(e.amount_rm || 0).toFixed(2);
    dom.exfVendor.value = e.vendor || '';
    dom.exfDesc.value = e.description || '';
    dom.exfMethod.value = e.payment_method || 'duitnow';
    dom.exfReceiptUrl.value = e.receipt_url || '';
    dom.exfDriveId.value = e.receipt_drive_id || '';
    dom.exfFileName.value = e.receipt_file_name || '';
    dom.exfFolderPath.value = e.receipt_folder_path || '';
    dom.exfNotes.value = e.notes || '';
    dom.exfTaxDeductible.checked = e.tax_deductible !== false;
    if (dom.exfFile) dom.exfFile.value = '';
    state.uploadedFileKey = '';
    setUploadStatus(
      e.receipt_url
        ? `Linked receipt: ${e.receipt_file_name || 'Google Drive file'}${e.receipt_folder_path ? ` (${e.receipt_folder_path})` : ''}`
        : 'No receipt attached yet — choose a file or paste a Google Drive URL.',
      e.receipt_url ? 'ok' : ''
    );
    dom.expenseForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildReceiptFilename({ expenseDate, scope, category, vendor, amount, ext }) {
    const cleanDate = String(expenseDate || todayMytDate()).slice(0, 10);
    const tag = scope === 'personal_relief' ? 'RELIEF' : 'BIZ';
    const cleanVendor = String(vendor || 'Receipt').replace(/[^a-zA-Z0-9]+/g, '').slice(0, 24) || 'Receipt';
    const cleanCat = String(category || 'other').replace(/[^a-zA-Z0-9_]+/g, '').slice(0, 24);
    const amtStr = Number(amount || 0).toFixed(2);
    return `${cleanDate}_${tag}_${cleanCat}_${cleanVendor}_RM${amtStr}.${ext}`;
  }

  function compressImageToBase64(file, maxWidth = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg', ext: 'jpg' });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const maxBytes = 8 * 1024 * 1024;
      if (file.size > maxBytes) {
        reject(new Error('PDF exceeds 8 MB limit. Please compress the PDF or upload a photo.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read PDF file.'));
      reader.onload = () => {
        const res = String(reader.result || '');
        resolve({ base64: res.split(',')[1] || '', mimeType: 'application/pdf', ext: 'pdf' });
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadReceiptToDrive(file) {
    if (!isDriveBridgeConfigured()) {
      throw new Error('Google Drive Auto-Upload is not configured yet. Open "Google Drive Auto-Upload Setup" above, or paste a Drive URL.');
    }
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    const isImg = String(file.type || '').startsWith('image/');
    if (!isPdf && !isImg) {
      throw new Error('Please choose a photo (JPG/PNG/WebP) or PDF receipt.');
    }

    setUploadStatus(isPdf ? 'Preparing PDF receipt…' : 'Compressing receipt photo…');
    const payload = isPdf ? await readFileAsBase64(file) : await compressImageToBase64(file);
    const scope = dom.exfScope.value;
    const category = dom.exfCategory.value;
    const meta = getCategoryMeta(scope, category);
    const expenseDate = dom.exfDate.value || todayMytDate();
    const filename = buildReceiptFilename({
      expenseDate,
      scope,
      category,
      vendor: dom.exfVendor.value,
      amount: dom.exfAmount.value,
      ext: payload.ext,
    });

    setUploadStatus(`Uploading ${filename} to Google Drive…`);
    const res = await fetch(state.driveSettings.bridgeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({
        action: 'upload',
        token: state.driveSettings.bridgeSecret,
        rootFolderName: state.driveSettings.rootFolder || 'TigaTales Tax & Receipts',
        filename,
        mimeType: payload.mimeType,
        base64: payload.base64,
        scope,
        category,
        categoryFolder: meta.driveFolder,
        expenseDate,
      }),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Unexpected response from Drive Bridge. Make sure Web App access is set to "Anyone".');
    }
    if (!res.ok || !json || !json.ok) {
      throw new Error((json && json.error) || 'Google Drive upload failed.');
    }

    dom.exfReceiptUrl.value = json.webViewLink || '';
    dom.exfDriveId.value = json.fileId || '';
    dom.exfFileName.value = json.fileName || filename;
    dom.exfFolderPath.value = json.folderPath || '';
    state.uploadedFileKey = `${file.name}:${file.size}:${file.lastModified}`;
    setUploadStatus(`Uploaded to Drive: ${json.folderPath} / ${json.fileName}`, 'ok');
    return json;
  }

  function generateSecretToken() {
    const bytes = new Uint8Array(24);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }

  function buildAppsScriptCode(secret, rootFolder) {
    const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const sec = esc(secret || 'PASTE_YOUR_ADMIN_SECRET_HERE');
    const rf = esc(rootFolder || 'TigaTales Tax & Receipts');
    return `const UPLOAD_SECRET = '${sec}';
const DEFAULT_ROOT_FOLDER = '${rf}';

function doGet() {
  return jsonOut({ ok: true, service: 'TigaTales Google Drive Receipt Bridge' });
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    if (!UPLOAD_SECRET || UPLOAD_SECRET === 'PASTE_YOUR_ADMIN_SECRET_HERE' || data.token !== UPLOAD_SECRET) {
      return jsonOut({ ok: false, error: 'Unauthorized: invalid upload secret.' });
    }
    const rootName = sanitizeFolderName(data.rootFolderName || DEFAULT_ROOT_FOLDER);
    const rootFolder = getOrCreateSubfolder(DriveApp.getRootFolder(), rootName);
    const action = String(data.action || 'upload');
    if (action === 'ping') {
      return jsonOut({ ok: true, message: 'Connected to Google Drive!', rootFolderName: rootFolder.getName(), rootFolderUrl: rootFolder.getUrl() });
    }
    if (action !== 'upload') return jsonOut({ ok: false, error: 'Unknown action: ' + action });
    const base64 = String(data.base64 || '');
    if (!base64) return jsonOut({ ok: false, error: 'Missing file payload (base64).' });
    const expenseDate = String(data.expenseDate || '');
    const now = new Date();
    const year = (expenseDate.match(/^(\\d{4})/) || [])[1] || Utilities.formatDate(now, 'Asia/Kuala_Lumpur', 'yyyy');
    const yearMonth = (expenseDate.match(/^(\\d{4}-\\d{2})/) || [])[1] || Utilities.formatDate(now, 'Asia/Kuala_Lumpur', 'yyyy-MM');
    const yearFolder = getOrCreateSubfolder(rootFolder, year);
    let targetFolder, folderPath;
    if (data.scope === 'personal_relief') {
      const reliefRoot = getOrCreateSubfolder(yearFolder, 'Personal Tax Relief');
      const catFolderName = sanitizeFolderName(data.categoryFolder || 'Other Relief');
      targetFolder = getOrCreateSubfolder(reliefRoot, catFolderName);
      folderPath = rootName + ' / ' + year + ' / Personal Tax Relief / ' + catFolderName;
    } else {
      const bizRoot = getOrCreateSubfolder(yearFolder, 'Business Expenses');
      targetFolder = getOrCreateSubfolder(bizRoot, yearMonth);
      folderPath = rootName + ' / ' + year + ' / Business Expenses / ' + yearMonth;
    }
    const blob = Utilities.newBlob(Utilities.base64Decode(base64), String(data.mimeType || 'application/octet-stream'), sanitizeFilename(data.filename || ('receipt_' + Date.now() + '.jpg')));
    const file = targetFolder.createFile(blob);
    return jsonOut({ ok: true, fileId: file.getId(), fileName: file.getName(), webViewLink: file.getUrl(), folderPath: folderPath });
  } catch (err) {
    return jsonOut({ ok: false, error: (err && err.message) ? err.message : String(err) });
  }
}

function getOrCreateSubfolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  return iter.hasNext() ? iter.next() : parent.createFolder(name);
}
function sanitizeFolderName(str) { return String(str || 'Receipts').replace(/[\\\\/:*?"<>|]/g, '-').replace(/\\s+/g, ' ').trim().slice(0, 80) || 'Receipts'; }
function sanitizeFilename(str) { return String(str || 'receipt.jpg').replace(/[\\\\/:*?"<>|]/g, '_').replace(/\\s+/g, '_').trim().slice(0, 140) || 'receipt.jpg'; }
function jsonOut(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }`;
  }

  function exportTaxReceiptsCsv() {
    const rows = getExpensesForPeriod();
    if (!rows.length) {
      showToast('No expense or tax relief records to export for this period.', true);
      return;
    }
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      'Date,TaxYear,Scope,Category,Vendor,Description,PaymentMethod,AmountRM,TaxDeductible,EstTaxSaved24RM,ReceiptFileName,DriveFolderPath,GoogleDriveURL,Notes',
    ];
    rows.forEach((e) => {
      const meta = getCategoryMeta(e.expense_scope, e.category);
      const amt = Number(e.amount_rm || 0);
      const ded = e.tax_deductible !== false;
      lines.push([
        e.expense_date,
        e.tax_year || String(e.expense_date || '').slice(0, 4),
        e.expense_scope === 'personal_relief' ? 'Personal Tax Relief (LHDN)' : 'Project Business Expense',
        meta.label,
        e.vendor || '',
        e.description || '',
        PAYMENT_METHOD_LABELS[e.payment_method] || e.payment_method,
        amt.toFixed(2),
        ded ? 'Yes' : 'No',
        (ded ? amt * 0.24 : 0).toFixed(2),
        e.receipt_file_name || '',
        e.receipt_folder_path || '',
        e.receipt_url || '',
        e.notes || '',
      ].map(csvCell).join(','));
    });

    const slug = String(state.expensePeriod || 'ALL').replace(':', '-');
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TigaTales-Tax-Receipts-${slug}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported TigaTales-Tax-Receipts-${slug}.csv`);
  }

  async function previewCreditIntoEl(email, targetEl) {
    if (!targetEl) return;
    const clean = String(email || '').trim();
    if (!clean) {
      showToast('Enter the parent Gmail address first.', true);
      return;
    }
    targetEl.classList.remove('hidden');
    targetEl.textContent = 'Checking unused App-Only credit…';
    try {
      const info = await AUTH.callAdminRpc('admin_preview_upgrade_credit', { p_email: clean });
      if (!info || !info.found) {
        targetEl.textContent = `No existing subscriber profile found for ${clean}. New students start at full fee minus any voucher.`;
        return;
      }
      if (!info.eligible || Number(info.totalCreditAvailableRm || 0) <= 0) {
        targetEl.textContent = `${clean} (${info.currentPlanName || 'Trial'}) has RM 0.00 pro-rata upgrade credit available.`;
        return;
      }
      targetEl.innerHTML =
        `<strong>Pro-Rata Credit Eligible for ${escapeHtml(clean)}:</strong> ` +
        `${Number(info.remainingDays || 0)} unused day(s) of ${escapeHtml(info.currentPlanName || '')} ` +
        `(RM ${Number(info.unusedAppCreditRm || 0).toFixed(2)})` +
        `${Number(info.existingBalanceRm || 0) > 0 ? ` + Saved Credit Balance ${fmtRm(info.existingBalanceRm)}` : ''}` +
        ` = <strong>${fmtRm(info.totalCreditAvailableRm)} offset</strong> toward Tuition (strictly no cash refunds).`;
    } catch (err) {
      targetEl.textContent = (err && err.message) || 'Credit lookup failed.';
    }
  }

  // -------------------------------------------------------------------------
  // Tab 4: Subscribers Directory
  // -------------------------------------------------------------------------
  function renderUsers() {
    if (!dom.usersList) return;
    const q = state.userQuery.trim().toLowerCase();
    const list = state.profiles.filter((p) => {
      if (!q) return true;
      if (String(p.email || '').toLowerCase().includes(q)) return true;
      if (String(p.child_name || '').toLowerCase().includes(q)) return true;
      return (
        Array.isArray(p.children) &&
        p.children.some((c) => String(c.child_name || '').toLowerCase().includes(q))
      );
    });

    if (!list.length) {
      dom.usersList.innerHTML = `<div class="empty-state">No matching subscribers found.</div>`;
      return;
    }

    dom.usersList.innerHTML = '';
    list.forEach((u) => {
      const isLifetime = u.expires_at && new Date(u.expires_at).getUTCFullYear() >= 2090;
      const pillClass =
        u.subscription_status === 'active' ? 'pill-green'
          : u.subscription_status === 'trial' ? 'pill-gold' : 'pill-coral';
      const creditBal = Number(u.app_credit_balance_rm || 0);
      const childrenHtml =
        Array.isArray(u.children) && u.children.length
          ? u.children
              .map(
                (c) =>
                  `<span class="pill pill-blue">${escapeHtml(c.avatar_emoji || '🦁')} ${escapeHtml(c.child_name)} (${escapeHtml(c.age_group || '4-6')}) • ${Number(c.books_completed || 0)}✓</span>`
              )
              .join('')
          : u.child_name
            ? `<span class="pill pill-blue">${escapeHtml(u.child_name)}</span>`
            : '';

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(u.email)}</span>
            ${childrenHtml}
            <span class="pill ${pillClass}">${escapeHtml(u.subscription_status)}</span>
            <span class="pill pill-grey">${escapeHtml(programmeBadgeLabel(u.programme_type))}</span>
            ${creditBal > 0 ? `<span class="pill pill-green">Credit: ${fmtRm(creditBal)}</span>` : ''}
          </div>
          <div class="item-meta">
            ${escapeHtml(u.plan_name)} • Ends: <strong>${isLifetime ? 'Lifetime' : `${fmtDateMyt(u.expires_at)} 12:00 AM MYT`}</strong> • Devices: ${u.active_devices}/${u.max_devices} • Books Done: ${u.books_completed || 0}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-sm btn-outline btn-ext-30" type="button">+30d</button>
          <button class="btn btn-sm btn-outline btn-ext-365" type="button">+365d</button>
          <button class="btn btn-sm btn-leaf-soft btn-set-lifetime" type="button">★ Lifetime</button>
          <button class="btn btn-sm btn-danger-outline btn-revoke" type="button">Expire</button>
        </div>
      `;

      const computeNextMytMidnightIso = (days) => {
        const base = Math.max(Date.now(), u.expires_at ? new Date(u.expires_at).getTime() : 0);
        const mytStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kuala_Lumpur',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(base + (days + 1) * 86400000));
        return `${mytStr}T00:00:00+08:00`;
      };

      card.querySelector('.btn-ext-30').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id, p_status: 'active', p_plan_name: '1 Month Family Pass',
            p_max_devices: u.max_devices || 2, p_expires_at: computeNextMytMidnightIso(30),
          });
          showToast(`Extended ${u.email} by 30 days.`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });

      card.querySelector('.btn-ext-365').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id, p_status: 'active', p_plan_name: '12 Months Family Pass',
            p_max_devices: u.max_devices || 2, p_expires_at: computeNextMytMidnightIso(365),
          });
          showToast(`Extended ${u.email} by 12 months.`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });

      card.querySelector('.btn-set-lifetime').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id, p_status: 'active', p_plan_name: 'Lifetime Pass',
            p_max_devices: 5, p_expires_at: '2099-12-31T23:59:59+08:00',
          });
          showToast(`Granted Lifetime Pass to ${u.email}!`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });

      card.querySelector('.btn-revoke').addEventListener('click', async () => {
        if (!window.confirm(`Mark ${u.email} as expired?`)) return;
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id, p_status: 'expired', p_plan_name: u.plan_name || 'Expired',
            p_max_devices: u.max_devices || 2, p_expires_at: new Date().toISOString(),
          });
          showToast(`Set ${u.email} to expired.`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });

      dom.usersList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Tab 5: Tuition Classes, Teacher Roster & Student Enrolments
  // -------------------------------------------------------------------------
  function renderTuitionDropdowns() {
    const teacherOpts =
      `<option value="">— Unassigned —</option>` +
      state.teachers.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.full_name)} (${escapeHtml(formatTeacherRate(t))})</option>`).join('');

    if (dom.cfTeacher) dom.cfTeacher.innerHTML = teacherOpts;
    if (dom.asfTeacher) {
      dom.asfTeacher.innerHTML = state.teachers.length
        ? state.teachers.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.full_name)} (${escapeHtml(formatTeacherRate(t))})</option>`).join('')
        : `<option value="">Add a teacher first</option>`;
    }

    const classOpts =
      `<option value="">— Unassigned —</option>` +
      state.tuitionClasses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.class_name)} (${escapeHtml(c.schedule_label)})</option>`).join('');

    if (dom.efClass) dom.efClass.innerHTML = classOpts;
    if (dom.asfClass) dom.asfClass.innerHTML = classOpts;
    if (dom.asfDate && !dom.asfDate.value) dom.asfDate.value = todayMytDate();
  }

  function renderTeachers() {
    if (!dom.teachersList) return;
    if (!state.teachers.length) {
      dom.teachersList.innerHTML = `<div class="empty-state">No teachers registered yet. Add your first teacher above to unlock their Teacher Portal login.</div>`;
      return;
    }

    dom.teachersList.innerHTML = '';
    state.teachers.forEach((t) => {
      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(t.full_name)}</span>
            <span class="pill ${t.is_active ? 'pill-green' : 'pill-grey'}">${t.is_active ? 'Active' : 'Paused'}</span>
            <span class="pill pill-blue">${escapeHtml(formatTeacherRate(t))}</span>
          </div>
          <div class="item-meta">
            ${escapeHtml(t.email)}${t.phone ? ` • ${escapeHtml(t.phone)}` : ''}${t.notes ? ` • ${escapeHtml(t.notes)}` : ''}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-sm btn-outline btn-edit-teacher" type="button">Edit</button>
        </div>
      `;
      card.querySelector('.btn-edit-teacher').addEventListener('click', () => {
        dom.tfId.value = t.id;
        dom.tfName.value = t.full_name;
        dom.tfEmail.value = t.email;
        dom.tfPhone.value = t.phone || '';
        dom.tfPayType.value = t.pay_type;
        dom.tfRate.value = t.base_rate_rm;
        dom.tfBonusStudent.value = t.per_student_bonus_rm || 0;
        dom.tfActive.checked = Boolean(t.is_active);
        dom.tfNotes.value = t.notes || '';
        dom.teacherForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      dom.teachersList.appendChild(card);
    });
  }

  function renderClasses() {
    if (!dom.classesList) return;
    if (!state.tuitionClasses.length) {
      dom.classesList.innerHTML = `<div class="empty-state">No tuition classes created yet.</div>`;
      return;
    }

    dom.classesList.innerHTML = '';
    state.tuitionClasses.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(c.class_name)}</span>
            <span class="pill pill-blue">${c.programme_type === 'tuition_2x' ? '2×/wk 90m' : '1×/wk 90m'}</span>
            <span class="pill pill-grey">Ages ${escapeHtml(c.age_group)}</span>
            <span class="pill pill-green">${c.enrolled_count || 0} student(s)</span>
          </div>
          <div class="item-meta">
            ${escapeHtml(c.schedule_label)} • Teacher: <strong>${escapeHtml(c.teacher_name || 'Unassigned')}</strong> • Room Cost: ${fmtRm(c.room_cost_per_session_rm)}/class
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-sm btn-outline btn-edit-class" type="button">Edit</button>
        </div>
      `;
      card.querySelector('.btn-edit-class').addEventListener('click', () => {
        dom.cfId.value = c.id;
        dom.cfName.value = c.class_name;
        dom.cfAge.value = c.age_group;
        dom.cfProg.value = c.programme_type;
        dom.cfSchedule.value = c.schedule_label;
        dom.cfTeacher.value = c.teacher_id || '';
        dom.cfRoomCost.value = c.room_cost_per_session_rm || 0;
        dom.classForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      dom.classesList.appendChild(card);
    });
  }

  function renderEnrollments() {
    if (!dom.enrollmentsList) return;
    if (!state.enrollments.length) {
      dom.enrollmentsList.innerHTML = `<div class="empty-state">No tuition students enrolled yet. Add a student above to sync their App reading progress to their teacher.</div>`;
      return;
    }

    dom.enrollmentsList.innerHTML = '';
    state.enrollments.forEach((e) => {
      const stCls = e.status === 'active' ? 'pill-green' : e.status === 'paused' ? 'pill-gold' : 'pill-grey';
      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(e.avatar_emoji || '🦁')} ${escapeHtml(e.student_name)}</span>
            <span class="pill pill-grey">Ages ${escapeHtml(e.age_group || '4-6')}</span>
            <span class="pill ${stCls}">${escapeHtml(e.status)}</span>
            <span class="pill pill-blue">${e.programme_type === 'tuition_2x' ? '2×/wk 90m' : '1×/wk 90m'} • ${fmtRm(e.monthly_fee_rm)}/mo</span>
            <span class="pill pill-grey">${e.books_completed || 0} book(s) read</span>
          </div>
          <div class="item-meta">
            Parent: ${escapeHtml(e.parent_email)} • Class: <strong>${escapeHtml(e.class_name || 'Unassigned')}</strong> • Teacher: ${escapeHtml(e.teacher_name || 'Unassigned')}
            ${e.student_user_id ? ' • App Synced ✓' : ' • Pending parent app login'}
          </div>
        </div>
        <div class="item-actions">
          <button class="btn btn-sm btn-outline btn-edit-enr" type="button">Edit</button>
        </div>
      `;
      card.querySelector('.btn-edit-enr').addEventListener('click', () => {
        dom.efId.value = e.id;
        dom.efEmail.value = e.parent_email;
        dom.efStudent.value = e.student_name;
        dom.efClass.value = e.class_id || '';
        dom.efProg.value = e.programme_type;
        dom.efFee.value = e.monthly_fee_rm;
        dom.efStatus.value = e.status;
        dom.efNotes.value = e.notes || '';
        dom.enrollmentForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      dom.enrollmentsList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Tab 6: Teacher Payroll Summary, Session Verification & A4 PDF Payslips
  // -------------------------------------------------------------------------
  function renderPayroll() {
    const rows = getSessionsForMonth(state.payrollMonth);
    let totalMins = 0;
    let pendingRm = 0;
    let pendingCnt = 0;
    let approvedRm = 0;
    let paidRm = 0;

    const byTeacher = new Map();
    rows.forEach((s) => {
      if (s.wage_status !== 'rejected') totalMins += Number(s.duration_minutes || 0);
      if (s.wage_status === 'pending') { pendingRm += Number(s.computed_wage_rm || 0); pendingCnt += 1; }
      if (s.wage_status === 'approved') approvedRm += Number(s.computed_wage_rm || 0);
      if (s.wage_status === 'paid') paidRm += Number(s.computed_wage_rm || 0);

      const tid = s.teacher_id;
      if (!byTeacher.has(tid)) {
        const meta = state.teachers.find((t) => t.id === tid);
        byTeacher.set(tid, {
          teacherId: tid,
          name: s.teacher_name || (meta && meta.full_name) || 'Teacher',
          email: s.teacher_email || (meta && meta.email) || '',
          payModel: meta ? formatTeacherRate(meta) : (s.pay_type_snapshot === 'per_session' ? `${fmtRm(s.base_rate_snapshot_rm)}/session` : `${fmtRm(s.base_rate_snapshot_rm)}/hr`),
          sessions: [],
          mins: 0,
          pendingRm: 0,
          approvedRm: 0,
          paidRm: 0,
        });
      }
      const g = byTeacher.get(tid);
      g.sessions.push(s);
      if (s.wage_status !== 'rejected') g.mins += Number(s.duration_minutes || 0);
      if (s.wage_status === 'pending') g.pendingRm += Number(s.computed_wage_rm || 0);
      if (s.wage_status === 'approved') g.approvedRm += Number(s.computed_wage_rm || 0);
      if (s.wage_status === 'paid') g.paidRm += Number(s.computed_wage_rm || 0);
    });

    if (dom.prKpiHours) dom.prKpiHours.textContent = `${(totalMins / 60).toFixed(1)} hrs`;
    if (dom.prKpiSessions) dom.prKpiSessions.textContent = `${rows.length} session${rows.length === 1 ? '' : 's'} logged`;
    if (dom.prKpiPending) dom.prKpiPending.textContent = fmtRm(pendingRm);
    if (dom.prKpiPendingCnt) dom.prKpiPendingCnt.textContent = `${pendingCnt} waiting review`;
    if (dom.prKpiApproved) dom.prKpiApproved.textContent = fmtRm(approvedRm);
    if (dom.prKpiPaid) dom.prKpiPaid.textContent = fmtRm(paidRm);

    // Summary Table
    if (dom.payrollSummaryTbody) {
      const groups = Array.from(byTeacher.values());
      if (!groups.length) {
        dom.payrollSummaryTbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;color:#685b52;">No teaching sessions recorded for ${escapeHtml(formatMonthLabel(state.payrollMonth))}.</td></tr>`;
      } else {
        dom.payrollSummaryTbody.innerHTML = '';
        groups.forEach((g) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${escapeHtml(g.name)}</strong><br/><small style="color:#685b52">${escapeHtml(g.email)}</small></td>
            <td>${escapeHtml(g.payModel)}</td>
            <td class="num">${g.sessions.length}</td>
            <td class="num">${(g.mins / 60).toFixed(1)}</td>
            <td class="num">${fmtRm(g.pendingRm)}</td>
            <td class="num"><strong style="color:#215e43">${fmtRm(g.approvedRm)}</strong></td>
            <td class="num">${fmtRm(g.paidRm)}</td>
            <td>
              <div class="action-buttons-row">
                ${g.approvedRm > 0 && state.payrollMonth !== 'ALL' ? `<button class="btn btn-sm btn-leaf-soft btn-pay-teacher" type="button">Mark Paid</button>` : ''}
                <button class="btn btn-sm btn-outline btn-print-payslip" type="button">Payslip PDF</button>
              </div>
            </td>
          `;
          const payBtn = tr.querySelector('.btn-pay-teacher');
          if (payBtn) {
            payBtn.addEventListener('click', async () => {
              if (!window.confirm(`Mark ${fmtRm(g.approvedRm)} approved wages for ${g.name} (${formatMonthLabel(state.payrollMonth)}) as PAID?`)) return;
              try {
                const cnt = await AUTH.callAdminRpc('admin_mark_teacher_month_paid', {
                  p_teacher_id: g.teacherId,
                  p_pay_month: state.payrollMonth,
                });
                showToast(`Marked ${cnt} session(s) for ${g.name} as Paid!`);
                await loadDashboard();
              } catch (err) { showToast((err && err.message) || 'Payroll update failed.', true); }
            });
          }
          tr.querySelector('.btn-print-payslip').addEventListener('click', () => buildAndPrintPayslip(g));
          dom.payrollSummaryTbody.appendChild(tr);
        });
      }
    }

    // Verification Queue
    if (!dom.payrollSessionsList) return;
    if (!rows.length) {
      dom.payrollSessionsList.innerHTML = `<div class="empty-state">No class sessions logged for this period yet.</div>`;
      return;
    }

    dom.payrollSessionsList.innerHTML = '';
    rows.forEach((s) => {
      const cls =
        s.wage_status === 'paid' ? 'pill-green'
          : s.wage_status === 'approved' ? 'pill-blue'
            : s.wage_status === 'rejected' ? 'pill-coral' : 'pill-gold';
      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(s.teacher_name || 'Teacher')}</span>
            <span class="pill ${cls}">${escapeHtml(s.wage_status)}</span>
            <span class="pill pill-grey">${escapeHtml(fmtDateMyt(s.session_date))}</span>
            <span class="pill pill-blue">${fmtRm(s.computed_wage_rm)}</span>
          </div>
          <div class="item-meta">
            Class: <strong>${escapeHtml(s.class_name || '—')}</strong> • ${Number(s.duration_minutes)} mins • ${Number(s.student_count || 0)} student(s)
            ${s.book_title ? ` • Book: ${escapeHtml(s.book_title)}` : ''}
            ${s.lesson_notes ? ` • “${escapeHtml(s.lesson_notes)}”` : ''}
          </div>
        </div>
        <div class="item-actions">
          <label class="inline-label-sm">Min <input class="session-mini-input s-dur" type="number" min="15" step="15" value="${Number(s.duration_minutes || 90)}" /></label>
          <label class="inline-label-sm">Bonus <input class="session-mini-input s-bonus" type="number" min="0" step="1" value="${Number(s.bonus_rm || 0)}" /></label>
          ${s.wage_status !== 'paid' ? `<button class="btn btn-sm btn-primary btn-s-approve" type="button">Approve</button>` : ''}
          ${s.wage_status === 'pending' ? `<button class="btn btn-sm btn-danger-outline btn-s-reject" type="button">Reject</button>` : ''}
        </div>
      `;

      const approveBtn = card.querySelector('.btn-s-approve');
      if (approveBtn) {
        approveBtn.addEventListener('click', async () => {
          try {
            await AUTH.callAdminRpc('admin_review_session', {
              p_session_id: s.id,
              p_wage_status: 'approved',
              p_duration_minutes: Number(card.querySelector('.s-dur').value || s.duration_minutes),
              p_bonus_rm: Number(card.querySelector('.s-bonus').value || 0),
            });
            showToast(`Approved session for ${s.teacher_name || 'teacher'}.`);
            await loadDashboard();
          } catch (err) { showToast((err && err.message) || 'Approval failed.', true); }
        });
      }
      const rejectBtn = card.querySelector('.btn-s-reject');
      if (rejectBtn) {
        rejectBtn.addEventListener('click', async () => {
          if (!window.confirm('Reject this teaching session?')) return;
          try {
            await AUTH.callAdminRpc('admin_review_session', {
              p_session_id: s.id,
              p_wage_status: 'rejected',
            });
            showToast('Marked session rejected.');
            await loadDashboard();
          } catch (err) { showToast((err && err.message) || 'Reject failed.', true); }
        });
      }
      dom.payrollSessionsList.appendChild(card);
    });
  }

  function buildAndPrintPayslip(group) {
    const periodLabel = formatMonthLabel(state.payrollMonth);
    const slipNo = `PAY-TT-${state.payrollMonth.replace('-', '')}-${String(group.teacherId || 'X').slice(0, 4).toUpperCase()}`;
    const validSessions = group.sessions.filter((s) => s.wage_status !== 'rejected');
    const grandTotal = group.approvedRm + group.paidRm;

    const rowsHtml = validSessions
      .map(
        (s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${fmtDateMyt(s.session_date)}</td>
        <td>${escapeHtml(s.class_name || '—')}</td>
        <td>${escapeHtml(s.book_title || s.lesson_notes || '—')}</td>
        <td class="num">${Number(s.duration_minutes)}</td>
        <td class="num">${Number(s.student_count || 0)}</td>
        <td class="num">${fmtRm(s.bonus_rm)}</td>
        <td class="num"><strong>${fmtRm(s.computed_wage_rm)}</strong></td>
        <td>${escapeHtml(s.wage_status)}</td>
      </tr>`
      )
      .join('');

    dom.printableInvoice.innerHTML = `
      <div class="inv-doc">
        <div class="inv-header">
          <div class="inv-brand">
            <img src="./assets/icons/tigatales-logo.svg" alt="" width="44" height="44" />
            <div>
              <h1>TigaTales™ Tuition</h1>
              <div style="font-size:12px;color:#555;">Teacher Monthly Payslip • Issued by ${escapeHtml(CONFIG.creatorName)}</div>
            </div>
          </div>
          <div class="inv-meta">
            <strong style="font-size:16px;">PAYMENT VOUCHER / PAYSLIP</strong><br/>
            Ref No: <strong>${escapeHtml(slipNo)}</strong><br/>
            Period: <strong>${escapeHtml(periodLabel)}</strong><br/>
            Printed: ${escapeHtml(fmtDateMyt(new Date().toISOString()))}
          </div>
        </div>
        <div class="inv-parties">
          <div>
            <strong>TEACHER:</strong><br/>
            ${escapeHtml(group.name)}<br/>
            ${escapeHtml(group.email)}<br/>
            Rate Structure: ${escapeHtml(group.payModel)}
          </div>
          <div style="text-align:right;">
            <strong>TOTAL HOURS:</strong> ${(group.mins / 60).toFixed(2)} hrs<br/>
            <strong>SESSIONS:</strong> ${validSessions.length}
          </div>
        </div>
        <table class="inv-table">
          <thead>
            <tr>
              <th>#</th><th>Date</th><th>Class</th><th>Book / Notes</th>
              <th class="num">Mins</th><th class="num">Kids</th><th class="num">Bonus</th><th class="num">Wage</th><th>Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:14px;">No payable sessions recorded.</td></tr>'}</tbody>
        </table>
        <table class="inv-totals">
          <tr><td>Approved Unpaid</td><td class="num">${fmtRm(group.approvedRm)}</td></tr>
          <tr><td>Already Paid</td><td class="num">${fmtRm(group.paidRm)}</td></tr>
          <tr class="grand"><td>TOTAL EARNED (${escapeHtml(periodLabel)})</td><td class="num">${fmtRm(grandTotal)}</td></tr>
        </table>
        <div class="inv-foot">
          Prepared by ${escapeHtml(CONFIG.creatorName)} • TigaTales™ Reading &amp; Writing Tuition Programme.
        </div>
      </div>
    `;
    window.print();
  }

  // -------------------------------------------------------------------------
  // Event Wiring & Secure Boot Sequence
  // -------------------------------------------------------------------------
  function wireEvents() {
    dom.tabButtons.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

    if (dom.btnAdminGoogle) {
      dom.btnAdminGoogle.addEventListener('click', async () => {
        dom.btnAdminGoogle.disabled = true;
        dom.btnAdminGoogle.textContent = 'Opening Google Sign-In…';
        try {
          await AUTH.signInWithGoogle();
        } catch (err) {
          dom.gateStatusText.textContent = (err && err.message) || 'Google Sign-In failed.';
          dom.btnAdminGoogle.disabled = false;
          dom.btnAdminGoogle.textContent = 'Continue with Founder Google Account';
        }
      });
    }

    const doSignOut = async () => {
      await AUTH.signOut();
      window.location.reload();
    };
    if (dom.btnAdminSignout) dom.btnAdminSignout.addEventListener('click', doSignOut);
    if (dom.btnDeniedSignout) dom.btnDeniedSignout.addEventListener('click', doSignOut);
    if (dom.btnRefreshAdmin) dom.btnRefreshAdmin.addEventListener('click', loadDashboard);

    // Vouchers
    ['input', 'change'].forEach((ev) => {
      [dom.vfType, dom.vfValue, dom.vfMax, dom.vfMin].forEach((el) => {
        if (el) el.addEventListener(ev, updateVoucherMarginPreview);
      });
    });
    if (dom.btnResetVoucher) dom.btnResetVoucher.addEventListener('click', resetVoucherForm);
    if (dom.voucherForm) {
      dom.voucherForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const expVal = dom.vfExpires.value ? `${dom.vfExpires.value}T23:59:59+08:00` : null;
          await AUTH.callAdminRpc('admin_upsert_voucher', {
            p_code: dom.vfCode.value.trim().toUpperCase(),
            p_label: dom.vfLabel.value.trim(),
            p_discount_type: dom.vfType.value,
            p_discount_value: Number(dom.vfValue.value),
            p_max_discount_rm: dom.vfMax.value ? Number(dom.vfMax.value) : null,
            p_min_spend_rm: Number(dom.vfMin.value || 0),
            p_max_uses: dom.vfLimit.value ? Number(dom.vfLimit.value) : null,
            p_is_active: dom.vfActive.checked,
            p_expires_at: expVal,
          });
          showToast(`Saved voucher ${dom.vfCode.value.trim().toUpperCase()}!`);
          resetVoucherForm();
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not save voucher.', true); }
      });
    }

    // Sales & Invoice
    if (dom.salesMonthSelect) {
      dom.salesMonthSelect.addEventListener('change', () => {
        state.selectedMonth = dom.salesMonthSelect.value;
        renderSalesAndKpis();
      });
    }
    if (dom.invCompany) dom.invCompany.addEventListener('input', renderSalesAndKpis);
    if (dom.btnPrintInvoice) dom.btnPrintInvoice.addEventListener('click', buildAndPrintInvoice);
    if (dom.btnExportCsv) dom.btnExportCsv.addEventListener('click', exportMonthlyCsv);
    if (dom.btnSfPreviewCredit) {
      dom.btnSfPreviewCredit.addEventListener('click', () =>
        previewCreditIntoEl(dom.sfEmail.value, dom.sfCreditPreview)
      );
    }

    if (dom.btnMarkInvoiced) {
      dom.btnMarkInvoiced.addEventListener('click', async () => {
        if (state.selectedMonth === 'ALL') return showToast('Select a specific month first.', true);
        try {
          const cnt = await AUTH.callAdminRpc('admin_mark_month_payout', {
            p_invoice_month: state.selectedMonth, p_payout_status: 'invoiced',
          });
          showToast(`Marked ${cnt} Dekaixuan sale(s) as Invoiced.`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });
    }

    if (dom.btnMarkPaid) {
      dom.btnMarkPaid.addEventListener('click', async () => {
        if (state.selectedMonth === 'ALL') return showToast('Select a specific month first.', true);
        if (!window.confirm(`Mark all Dekaixuan sales for ${formatMonthLabel(state.selectedMonth)} as PAID?`)) return;
        try {
          const cnt = await AUTH.callAdminRpc('admin_mark_month_payout', {
            p_invoice_month: state.selectedMonth, p_payout_status: 'paid',
          });
          showToast(`Marked ${cnt} Dekaixuan sale(s) as Paid!`);
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Update failed.', true); }
      });
    }

    if (dom.recordSaleForm) {
      dom.recordSaleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const saved = await AUTH.callAdminRpc('admin_record_sale', {
            p_email: dom.sfEmail.value.trim(),
            p_plan_id: dom.sfPlan.value,
            p_voucher_code: dom.sfVoucher.value.trim() || null,
            p_payment_channel: dom.sfChannel.value,
            p_commission_pct: dom.sfCommPct && dom.sfCommPct.value ? Number(dom.sfCommPct.value) : null,
            p_notes: dom.sfNotes.value.trim() || null,
            p_apply_upgrade_credit: Boolean(dom.sfApplyCredit && dom.sfApplyCredit.checked),
            p_child_name: dom.sfChild.value.trim() || null,
            p_age_group: dom.sfAge && dom.sfAge.value ? dom.sfAge.value : null,
          });
          const credNote = Number(saved.credit_applied_rm || 0) > 0 ? ` (Credit applied: −${fmtRm(saved.credit_applied_rm)})` : '';
          showToast(`Recorded ${saved.plan_label} (${fmtRm(saved.net_paid_rm)})${credNote} & activated ${dom.sfEmail.value.trim()}!`);
          dom.recordSaleForm.reset();
          if (dom.sfAge) dom.sfAge.value = '';
          if (dom.sfApplyCredit) dom.sfApplyCredit.checked = true;
          if (dom.sfCreditPreview) dom.sfCreditPreview.classList.add('hidden');
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not record sale.', true); }
      });
    }

    if (dom.usersSearch) {
      dom.usersSearch.addEventListener('input', () => {
        state.userQuery = dom.usersSearch.value;
        renderUsers();
      });
    }

    // Teacher CRUD
    if (dom.btnResetTeacher) {
      dom.btnResetTeacher.addEventListener('click', () => {
        dom.teacherForm.reset();
        dom.tfId.value = '';
        dom.tfActive.checked = true;
      });
    }
    if (dom.teacherForm) {
      dom.teacherForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await AUTH.callAdminRpc('admin_upsert_teacher', {
            p_id: dom.tfId.value || null,
            p_email: dom.tfEmail.value.trim(),
            p_full_name: dom.tfName.value.trim(),
            p_phone: dom.tfPhone.value.trim() || null,
            p_pay_type: dom.tfPayType.value,
            p_base_rate_rm: Number(dom.tfRate.value || 0),
            p_per_student_bonus_rm: Number(dom.tfBonusStudent.value || 0),
            p_is_active: dom.tfActive.checked,
            p_notes: dom.tfNotes.value.trim() || null,
          });
          showToast(`Saved teacher ${dom.tfName.value.trim()}!`);
          dom.teacherForm.reset();
          dom.tfId.value = '';
          dom.tfActive.checked = true;
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not save teacher.', true); }
      });
    }

    // Class CRUD
    if (dom.btnResetClass) {
      dom.btnResetClass.addEventListener('click', () => {
        dom.classForm.reset();
        dom.cfId.value = '';
      });
    }
    if (dom.classForm) {
      dom.classForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await AUTH.callAdminRpc('admin_upsert_class', {
            p_id: dom.cfId.value || null,
            p_class_name: dom.cfName.value.trim(),
            p_age_group: dom.cfAge.value,
            p_programme_type: dom.cfProg.value,
            p_schedule_label: dom.cfSchedule.value.trim(),
            p_teacher_id: dom.cfTeacher.value || null,
            p_room_cost_per_session_rm: Number(dom.cfRoomCost.value || 0),
            p_is_active: true,
          });
          showToast(`Saved class ${dom.cfName.value.trim()}!`);
          dom.classForm.reset();
          dom.cfId.value = '';
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not save class.', true); }
      });
    }

    // Enrollment CRUD
    if (dom.efProg) {
      dom.efProg.addEventListener('change', () => {
        if (dom.efFee) dom.efFee.value = dom.efProg.value === 'tuition_2x' ? '420' : '240';
      });
    }
    if (dom.btnEfCheckCredit) {
      dom.btnEfCheckCredit.addEventListener('click', () =>
        previewCreditIntoEl(dom.efEmail.value, dom.efCreditPreview)
      );
    }
    if (dom.btnResetEnrollment) {
      dom.btnResetEnrollment.addEventListener('click', () => {
        dom.enrollmentForm.reset();
        dom.efId.value = '';
        dom.efFee.value = '240';
        if (dom.efCreditPreview) dom.efCreditPreview.classList.add('hidden');
      });
    }
    if (dom.enrollmentForm) {
      dom.enrollmentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await AUTH.callAdminRpc('admin_upsert_enrollment', {
            p_id: dom.efId.value || null,
            p_parent_email: dom.efEmail.value.trim(),
            p_student_name: dom.efStudent.value.trim(),
            p_class_id: dom.efClass.value || null,
            p_teacher_id: null,
            p_programme_type: dom.efProg.value,
            p_monthly_fee_rm: Number(dom.efFee.value || 240),
            p_status: dom.efStatus.value,
            p_notes: dom.efNotes.value.trim() || null,
          });
          showToast(`Saved enrolment for ${dom.efStudent.value.trim()}!`);
          dom.enrollmentForm.reset();
          dom.efId.value = '';
          dom.efFee.value = '240';
          if (dom.efCreditPreview) dom.efCreditPreview.classList.add('hidden');
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not save student.', true); }
      });
    }

    // Payroll Tab
    if (dom.payrollMonthSelect) {
      dom.payrollMonthSelect.addEventListener('change', () => {
        state.payrollMonth = dom.payrollMonthSelect.value;
        renderPayroll();
      });
    }
    if (dom.adminSessionForm) {
      dom.adminSessionForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const saved = await AUTH.callAdminRpc('admin_log_session', {
            p_teacher_id: dom.asfTeacher.value,
            p_class_id: dom.asfClass.value || null,
            p_session_date: dom.asfDate.value,
            p_duration_minutes: Number(dom.asfDuration.value || 90),
            p_book_id: null,
            p_book_title: dom.asfNotes.value.trim() || null,
            p_student_count: Number(dom.asfStudents.value || 0),
            p_bonus_rm: Number(dom.asfBonus.value || 0),
            p_lesson_notes: dom.asfNotes.value.trim() || null,
            p_wage_status: 'approved',
          });
          showToast(`Logged approved session (${fmtRm(saved.computed_wage_rm)})!`);
          dom.asfNotes.value = '';
          dom.asfBonus.value = '0';
          await loadDashboard();
        } catch (err) { showToast((err && err.message) || 'Could not log session.', true); }
      });
    }

    // Expenses & Tax Relief Tab + Google Drive Receipt Bridge
    if (dom.btnGotoExpenses) {
      dom.btnGotoExpenses.addEventListener('click', () => {
        switchTab('expenses');
        if (dom.expenseForm) dom.expenseForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    if (dom.expPeriodSelect) {
      dom.expPeriodSelect.addEventListener('change', () => {
        state.expensePeriod = dom.expPeriodSelect.value;
        renderExpensesTab();
      });
    }
    if (dom.btnExportTaxCsv) dom.btnExportTaxCsv.addEventListener('click', exportTaxReceiptsCsv);
    dom.expScopeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.expenseScopeFilter = btn.dataset.expScope || 'all';
        renderExpensesTab();
      });
    });
    if (dom.exfScope) {
      dom.exfScope.addEventListener('change', () => {
        populateExpenseCategories();
      });
    }
    if (dom.exfFile) {
      dom.exfFile.addEventListener('change', () => {
        const f = dom.exfFile.files && dom.exfFile.files[0];
        if (!f) return;
        state.uploadedFileKey = '';
        setUploadStatus(
          isDriveBridgeConfigured()
            ? `Ready to upload "${f.name}" — click "Upload Receipt to Drive" or just hit Save Expense.`
            : `Selected "${f.name}". Configure Google Drive Auto-Upload above first, or paste a Drive link below.`
        );
      });
    }
    if (dom.btnUploadReceiptNow) {
      dom.btnUploadReceiptNow.addEventListener('click', async () => {
        const f = dom.exfFile && dom.exfFile.files && dom.exfFile.files[0];
        if (!f) {
          showToast('Choose a receipt photo or PDF first.', true);
          return;
        }
        dom.btnUploadReceiptNow.disabled = true;
        dom.btnUploadReceiptNow.textContent = 'Uploading…';
        try {
          await uploadReceiptToDrive(f);
          showToast('Receipt uploaded privately to Google Drive!');
        } catch (err) {
          const msg = (err && err.message) || 'Upload failed.';
          setUploadStatus(msg, 'err');
          showToast(msg, true);
        } finally {
          dom.btnUploadReceiptNow.disabled = false;
          dom.btnUploadReceiptNow.textContent = 'Upload Receipt to Drive';
        }
      });
    }
    if (dom.btnResetExpense) dom.btnResetExpense.addEventListener('click', resetExpenseForm);
    if (dom.expenseForm) {
      dom.expenseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = dom.btnSaveExpense;
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }
        try {
          const selectedFile = dom.exfFile && dom.exfFile.files && dom.exfFile.files[0];
          if (selectedFile) {
            const fileKey = `${selectedFile.name}:${selectedFile.size}:${selectedFile.lastModified}`;
            if (state.uploadedFileKey !== fileKey) {
              if (isDriveBridgeConfigured()) {
                await uploadReceiptToDrive(selectedFile);
              } else if (!dom.exfReceiptUrl.value.trim()) {
                const msg = 'Google Drive Auto-Upload is not connected yet. Set up Drive Bridge above, or paste a Drive link (or clear the file selector to save without receipt).';
                setUploadStatus(msg, 'err');
                showToast(msg, true);
                return;
              }
            }
          }

          await AUTH.callAdminRpc('admin_upsert_expense', {
            p_id: dom.exfId.value || null,
            p_expense_date: dom.exfDate.value || todayMytDate(),
            p_expense_scope: dom.exfScope.value,
            p_category: dom.exfCategory.value,
            p_vendor: dom.exfVendor.value.trim(),
            p_description: dom.exfDesc.value.trim(),
            p_amount_rm: Number(dom.exfAmount.value || 0),
            p_payment_method: dom.exfMethod.value,
            p_receipt_url: dom.exfReceiptUrl.value.trim() || null,
            p_receipt_drive_id: dom.exfDriveId.value.trim() || null,
            p_receipt_file_name: dom.exfFileName.value.trim() || null,
            p_receipt_folder_path: dom.exfFolderPath.value.trim() || null,
            p_tax_deductible: Boolean(dom.exfTaxDeductible.checked),
            p_notes: dom.exfNotes.value.trim() || null,
          });
          showToast(
            dom.exfScope.value === 'personal_relief'
              ? 'Saved Personal Tax Relief receipt!'
              : 'Saved Project Business Expense into P&L!'
          );
          resetExpenseForm();
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Could not save expense.', true);
        } finally {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save Expense'; }
        }
      });
    }

    if (dom.btnGdGenSecret) {
      dom.btnGdGenSecret.addEventListener('click', () => {
        if (dom.gdBridgeSecret) {
          dom.gdBridgeSecret.value = generateSecretToken();
          showToast('Generated new upload secret! Copy Apps Script & click Save Settings.');
        }
      });
    }
    if (dom.btnCopyGasCode) {
      dom.btnCopyGasCode.addEventListener('click', async () => {
        const secret = (dom.gdBridgeSecret && dom.gdBridgeSecret.value.trim()) || '';
        const folder = (dom.gdRootFolder && dom.gdRootFolder.value.trim()) || 'TigaTales Tax & Receipts';
        const code = buildAppsScriptCode(secret, folder);
        try {
          await navigator.clipboard.writeText(code);
          showToast('Copied Apps Script with your secret! Paste it at script.google.com.');
        } catch {
          window.prompt('Copy this Google Apps Script code:', code);
        }
      });
    }
    if (dom.gdriveSettingsForm) {
      dom.gdriveSettingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const saved = await AUTH.callAdminRpc('admin_save_drive_bridge_settings', {
            p_bridge_url: dom.gdBridgeUrl.value.trim(),
            p_bridge_secret: dom.gdBridgeSecret.value.trim(),
            p_root_folder: dom.gdRootFolder.value.trim() || 'TigaTales Tax & Receipts',
          });
          state.driveSettings = {
            bridgeUrl: String(saved.bridgeUrl || '').trim(),
            bridgeSecret: String(saved.bridgeSecret || '').trim(),
            rootFolder: String(saved.rootFolder || 'TigaTales Tax & Receipts').trim(),
          };
          syncDriveSettingsUi();
          showToast('Saved Google Drive Bridge settings!');
          if (dom.gdTestResult) dom.gdTestResult.textContent = 'Settings saved. Click "Test Connection" to verify your Web App URL.';
        } catch (err) {
          showToast((err && err.message) || 'Could not save Drive settings.', true);
        }
      });
    }
    if (dom.btnTestGdBridge) {
      dom.btnTestGdBridge.addEventListener('click', async () => {
        const url = (dom.gdBridgeUrl && dom.gdBridgeUrl.value.trim()) || '';
        const secret = (dom.gdBridgeSecret && dom.gdBridgeSecret.value.trim()) || '';
        const rootFolder = (dom.gdRootFolder && dom.gdRootFolder.value.trim()) || 'TigaTales Tax & Receipts';
        if (!url.startsWith('https://script.google.com/') || !secret) {
          showToast('Enter both the Apps Script Web App URL and Upload Secret first.', true);
          return;
        }
        dom.btnTestGdBridge.disabled = true;
        if (dom.gdTestResult) {
          dom.gdTestResult.textContent = 'Testing connection to Google Drive…';
          dom.gdTestResult.className = 'receipt-upload-status';
        }
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify({ action: 'ping', token: secret, rootFolderName: rootFolder }),
          });
          const json = JSON.parse(await res.text());
          if (!res.ok || !json || !json.ok) {
            throw new Error((json && json.error) || 'Connection rejected.');
          }
          if (dom.gdTestResult) {
            dom.gdTestResult.textContent = `Connected! Root folder ready: "${json.rootFolderName}". Don't forget to Save Settings if you changed anything.`;
            dom.gdTestResult.className = 'receipt-upload-status is-ok';
          }
          showToast('Google Drive Receipt Bridge connected!');
        } catch (err) {
          const msg = (err && err.message) || 'Could not reach Apps Script Web App.';
          if (dom.gdTestResult) {
            dom.gdTestResult.textContent = `Connection failed: ${msg}`;
            dom.gdTestResult.className = 'receipt-upload-status is-err';
          }
          showToast(msg, true);
        } finally {
          dom.btnTestGdBridge.disabled = false;
        }
      });
    }
  }

  async function init() {
    if (CONFIG.appVersion) {
      dom.versionBadges.forEach((el) => { el.textContent = CONFIG.appVersion; });
    }
    if (dom.exfDate) dom.exfDate.value = todayMytDate();
    populateExpenseCategories('printing');
    wireEvents();
    updateVoucherMarginPreview();

    if (!AUTH.isSupabaseMode()) {
      dom.gateStatusText.textContent = 'Supabase must be configured in config.js to use the Founder Admin Console.';
      return;
    }

    let user = await AUTH.getSessionUser();
    if (!user && AUTH.hasPendingRedirect()) {
      await new Promise((r) => setTimeout(r, 500));
      user = await AUTH.getSessionUser();
    }

    if (!user) {
      dom.gateStatusText.textContent = 'Sign in with your authorised founder Google account to continue.';
      dom.gateSigninBox.classList.remove('hidden');
      return;
    }

    const isAdmin = await AUTH.checkIsAdmin();
    if (!isAdmin) {
      dom.gateStatusText.classList.add('hidden');
      dom.gateDeniedBox.classList.remove('hidden');
      dom.gateDeniedDetail.textContent =
        `Signed in as ${user.email}, which is not listed in Supabase public.admin_users.`;
      return;
    }

    dom.adminGate.classList.add('hidden');
    dom.adminApp.classList.remove('hidden');
    await loadDashboard();
  }

  init();
})();
