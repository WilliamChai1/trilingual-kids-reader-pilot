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

  const state = {
    activeTab: 'claims',
    adminEmail: '',
    vouchers: [],
    pendingClaims: [],
    sales: [],
    profiles: [],
    teachers: [],
    tuitionClasses: [],
    enrollments: [],
    teachingSessions: [],
    selectedMonth: currentMytMonth(),
    payrollMonth: currentMytMonth(),
    userQuery: '',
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
      users: document.getElementById('tab-users'),
      tuition: document.getElementById('tab-tuition'),
      payroll: document.getElementById('tab-payroll'),
    },
    badgeClaimsCount: document.getElementById('badge-claims-count'),
    badgeVouchersCount: document.getElementById('badge-vouchers-count'),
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
    kpiTakehome: document.getElementById('kpi-takehome'),
    kpiTax: document.getElementById('kpi-tax'),

    invCompany: document.getElementById('inv-company'),
    invBank: document.getElementById('inv-bank'),
    btnPrintInvoice: document.getElementById('btn-print-invoice'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnWhatsappInvoice: document.getElementById('btn-whatsapp-invoice'),
    btnMarkInvoiced: document.getElementById('btn-mark-invoiced'),
    btnMarkPaid: document.getElementById('btn-mark-paid'),

    recordSaleForm: document.getElementById('record-sale-form'),
    sfEmail: document.getElementById('sf-email'),
    sfChild: document.getElementById('sf-child'),
    sfPlan: document.getElementById('sf-plan'),
    sfVoucher: document.getElementById('sf-voucher'),
    sfChannel: document.getElementById('sf-channel'),
    sfCommPct: document.getElementById('sf-comm-pct'),
    sfNotes: document.getElementById('sf-notes'),
    sfApplyCredit: document.getElementById('sf-apply-credit'),
    btnSfPreviewCredit: document.getElementById('btn-sf-preview-credit'),
    sfCreditPreview: document.getElementById('sf-credit-preview'),
    salesTbody: document.getElementById('sales-tbody'),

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
      state.profiles = Array.isArray(data.profiles) ? data.profiles : [];
      state.teachers = Array.isArray(data.teachers) ? data.teachers : [];
      state.tuitionClasses = Array.isArray(data.tuitionClasses) ? data.tuitionClasses : [];
      state.enrollments = Array.isArray(data.enrollments) ? data.enrollments : [];
      state.teachingSessions = Array.isArray(data.teachingSessions) ? data.teachingSessions : [];

      if (dom.adminEmailBadge) dom.adminEmailBadge.textContent = state.adminEmail;
      if (dom.badgeClaimsCount) dom.badgeClaimsCount.textContent = String(state.pendingClaims.length);
      if (dom.badgeVouchersCount) dom.badgeVouchersCount.textContent = String(state.vouchers.length);
      if (dom.badgeUsersCount) dom.badgeUsersCount.textContent = String(state.profiles.length);
      if (dom.badgeEnrollmentsCount) {
        dom.badgeEnrollmentsCount.textContent = String(state.enrollments.filter((e) => e.status === 'active').length);
      }
      if (dom.badgePendingSessions) {
        dom.badgePendingSessions.textContent = String(
          state.teachingSessions.filter((s) => s.wage_status === 'pending').length
        );
      }

      renderClaims();
      renderVouchers();
      renderMonthOptions();
      renderSalesAndKpis();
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

  function computeSummary(rows, sessionRows = []) {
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

    sum.netProfitPreTax = sum.totalCreatorIncome - sum.approvedWages;
    sum.tax24 = Math.max(0, sum.netProfitPreTax) * 0.24;
    sum.takeHome = sum.netProfitPreTax - sum.tax24;
    return sum;
  }

  function renderSalesAndKpis() {
    const rows = getFilteredSales();
    const sessRows = getSessionsForMonth(state.selectedMonth);
    const s = computeSummary(rows, sessRows);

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
    dom.kpiTakehome.textContent = fmtRm(s.takeHome);
    dom.kpiTax.textContent = `Pre-tax: ${fmtRm(s.netProfitPreTax)} • Tax: ${fmtRm(s.tax24)}`;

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
            <td><strong>${escapeHtml(r.customer_email)}</strong></td>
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
            <td>${escapeHtml(r.customer_email)}</td>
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
    if (!rows.length && !sessRows.length) {
      showToast('No sales or payroll rows to export for this month.', true);
      return;
    }

    const lines = [
      'SECTION,Month,DateMYT,Party,Item,GrossOrBaseRM,DiscountOrCreditRM,NetPaidOrBonusRM,ChannelOrMins,GatewayOrStudents,CommissionRM,NetToCreatorOrWageRM,Status,Notes',
    ];
    rows.forEach((r) => {
      const cols = [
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
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(cols.join(','));
    });

    sessRows.forEach((s) => {
      const cols = [
        'TEACHER_WAGE',
        s.pay_month,
        fmtDateMyt(s.session_date),
        s.teacher_name || s.teacher_email || '',
        s.class_name || s.book_title || 'Tuition Class',
        Number(s.base_rate_snapshot_rm || 0).toFixed(2),
        '0.00',
        Number(s.bonus_rm || 0).toFixed(2),
        `${s.duration_minutes} mins`,
        `${s.student_count} students`,
        '0.00',
        (-Number(s.computed_wage_rm || 0)).toFixed(2),
        s.wage_status,
        s.lesson_notes || '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(cols.join(','));
    });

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
    const list = state.profiles.filter(
      (p) =>
        !q ||
        String(p.email || '').toLowerCase().includes(q) ||
        String(p.child_name || '').toLowerCase().includes(q)
    );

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

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(u.email)}</span>
            ${u.child_name ? `<span class="pill pill-blue">${escapeHtml(u.child_name)}</span>` : ''}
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
            <span>${escapeHtml(e.student_name)}</span>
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
          });
          const credNote = Number(saved.credit_applied_rm || 0) > 0 ? ` (Credit applied: −${fmtRm(saved.credit_applied_rm)})` : '';
          showToast(`Recorded ${saved.plan_label} (${fmtRm(saved.net_paid_rm)})${credNote} & activated ${dom.sfEmail.value.trim()}!`);
          dom.recordSaleForm.reset();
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
  }

  async function init() {
    if (CONFIG.appVersion) {
      dom.versionBadges.forEach((el) => { el.textContent = CONFIG.appVersion; });
    }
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
