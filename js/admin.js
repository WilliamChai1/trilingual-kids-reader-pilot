/**
 * TigaTales™ Private Founder Admin Console Controller
 * ---------------------------------------------------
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
    selectedMonth: currentMytMonth(),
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
    },
    badgeClaimsCount: document.getElementById('badge-claims-count'),
    badgeVouchersCount: document.getElementById('badge-vouchers-count'),
    badgeUsersCount: document.getElementById('badge-users-count'),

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
    kpiDiscounts: document.getElementById('kpi-discounts'),
    kpiNetpaid: document.getElementById('kpi-netpaid'),
    kpiTxcount: document.getElementById('kpi-txcount'),
    kpiDeductions: document.getElementById('kpi-deductions'),
    kpiFeeSplit: document.getElementById('kpi-fee-split'),
    kpiCollectible: document.getElementById('kpi-collectible'),
    kpiDirect: document.getElementById('kpi-direct'),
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
    sfPlan: document.getElementById('sf-plan'),
    sfVoucher: document.getElementById('sf-voucher'),
    sfChannel: document.getElementById('sf-channel'),
    sfNotes: document.getElementById('sf-notes'),
    salesTbody: document.getElementById('sales-tbody'),

    usersSearch: document.getElementById('users-search'),
    usersList: document.getElementById('users-list'),

    printableInvoice: document.getElementById('printable-invoice'),
  };

  function currentMytMonth() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(new Date());
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      if (y && m) return `${y}-${m}`;
    } catch {
      // Fallback
    }
    return new Date().toISOString().slice(0, 7);
  }

  function fmtRm(n) {
    return `RM ${Number(n || 0).toFixed(2)}`;
  }

  function fmtDateMyt(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      if (d.getUTCFullYear() >= 2090) return 'Lifetime';
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(d);
    } catch {
      return iso;
    }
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
    showToast._t = setTimeout(() => dom.adminToast.classList.add('hidden'), 4500);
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

      if (dom.adminEmailBadge) dom.adminEmailBadge.textContent = state.adminEmail;
      if (dom.badgeClaimsCount) dom.badgeClaimsCount.textContent = String(state.pendingClaims.length);
      if (dom.badgeVouchersCount) dom.badgeVouchersCount.textContent = String(state.vouchers.length);
      if (dom.badgeUsersCount) dom.badgeUsersCount.textContent = String(state.profiles.length);

      renderClaims();
      renderVouchers();
      renderMonthOptions();
      renderSalesAndKpis();
      renderUsers();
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
      dom.claimsList.innerHTML = `<div class="empty-state">🎉 No pending payment approvals right now.</div>`;
      return;
    }

    dom.claimsList.innerHTML = '';
    state.pendingClaims.forEach((c) => {
      const remMs = new Date(c.approval_deadline_at).getTime() - Date.now();
      const remHrs = Math.max(0, Math.floor(remMs / 3600000));
      const remMins = Math.max(0, Math.floor((remMs % 3600000) / 60000));

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(c.email)}</span>
            <span class="pill pill-gold">${escapeHtml(c.plan_label)} • ${fmtRm(c.final_amount_rm)}</span>
            ${c.voucher_code ? `<span class="pill pill-green">Voucher: ${escapeHtml(c.voucher_code)} (-${fmtRm(c.discount_rm)})</span>` : ''}
          </div>
          <div class="item-meta">
            Submitted ${fmtDateMyt(c.submitted_at)} • SLA Left: <strong>${remMs > 0 ? `${remHrs}h ${remMins}m` : 'Overdue'}</strong>
          </div>
        </div>
        <div class="item-actions">
          <select class="claim-channel-select" aria-label="Payment channel">
            <option value="dekaixuan_fpx">Dekaixuan FPX (RM1.50 + 20%)</option>
            <option value="dekaixuan_card">Dekaixuan Card (2.5% + 20%)</option>
            <option value="direct_duitnow">Direct DuitNow (RM0 + 0%)</option>
          </select>
          <button class="btn btn-sm btn-primary btn-approve-claim" type="button">✓ 1-Click Approve</button>
          <button class="btn btn-sm btn-danger-outline btn-reject-claim" type="button">Reject</button>
        </div>
      `;

      const chSel = card.querySelector('.claim-channel-select');
      const approveBtn = card.querySelector('.btn-approve-claim');
      const rejectBtn = card.querySelector('.btn-reject-claim');

      approveBtn.addEventListener('click', async () => {
        approveBtn.disabled = true;
        approveBtn.textContent = 'Approving…';
        try {
          await AUTH.callAdminRpc('admin_approve_claim', {
            p_claim_id: c.id,
            p_payment_channel: chSel.value,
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
  // Tab 2: Voucher Manager + Live Margin Guard Preview
  // -------------------------------------------------------------------------
  function updateVoucherMarginPreview() {
    if (!dom.voucherMarginPreview) return;
    const type = dom.vfType.value;
    const val = Number(dom.vfValue.value || 0);
    const cap = dom.vfMax.value ? Number(dom.vfMax.value) : null;
    const minSpend = Number(dom.vfMin.value || 0);
    const samplePlan = minSpend >= 280 ? 300 : minSpend >= 150 ? 160 : minSpend >= 80 ? 85 : 30;

    let disc = type === 'percent' ? (samplePlan * val) / 100 : val;
    if (cap !== null && cap >= 0) disc = Math.min(disc, cap);
    disc = Math.min(disc, samplePlan);

    const netPaid = Math.max(0, samplePlan - disc);
    const fpx = 1.5;
    const dekaixuan = netPaid * 0.2;
    const preTax = Math.max(0, netPaid - fpx - dekaixuan);
    const tax24 = preTax * 0.24;
    const takeHome = preTax - tax24;
    const netPct = netPaid > 0 ? ((takeHome / netPaid) * 100).toFixed(1) : '0.0';

    dom.voucherMarginPreview.innerHTML =
      `<strong>Margin Check (on RM ${samplePlan} plan):</strong> ` +
      `Customer pays <strong>${fmtRm(netPaid)}</strong> (−${fmtRm(disc)}) → ` +
      `Dekaixuan 20%: −${fmtRm(dekaixuan)} → FPX: −RM 1.50 → ` +
      `Invoice to Dekaixuan: <strong>${fmtRm(preTax)}</strong> → ` +
      `After 24% tax: <strong>${fmtRm(takeHome)} (${netPct}% net margin)</strong>`;
  }

  function resetVoucherForm() {
    dom.voucherForm.reset();
    dom.vfType.value = 'percent';
    dom.vfValue.value = '10';
    dom.vfMin.value = '30';
    dom.vfActive.checked = true;
    updateVoucherMarginPreview();
  }

  function renderVouchers() {
    if (!dom.vouchersList) return;
    if (!state.vouchers.length) {
      dom.vouchersList.innerHTML = `<div class="empty-state">No vouchers yet. Create your first promo code above!</div>`;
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
  // Tab 3: Monthly Sales Ledger & 1-Click Dekaixuan PDF Invoice / CSV / WhatsApp
  // -------------------------------------------------------------------------
  function renderMonthOptions() {
    if (!dom.salesMonthSelect) return;
    const monthsSet = new Set([currentMytMonth()]);
    state.sales.forEach((s) => {
      if (s.invoice_month) monthsSet.add(s.invoice_month);
    });
    const months = Array.from(monthsSet).sort().reverse();
    if (!months.includes(state.selectedMonth) && state.selectedMonth !== 'ALL') {
      state.selectedMonth = months[0];
    }

    dom.salesMonthSelect.innerHTML = '';
    months.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = formatMonthLabel(m);
      if (m === state.selectedMonth) opt.selected = true;
      dom.salesMonthSelect.appendChild(opt);
    });
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'All Months (Year-to-Date)';
    if (state.selectedMonth === 'ALL') allOpt.selected = true;
    dom.salesMonthSelect.appendChild(allOpt);
  }

  function formatMonthLabel(ym) {
    if (ym === 'ALL') return 'All Months';
    const [y, m] = String(ym).split('-').map(Number);
    if (!y || !m) return ym;
    return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );
  }

  function getFilteredSales() {
    if (state.selectedMonth === 'ALL') return state.sales;
    return state.sales.filter((s) => s.invoice_month === state.selectedMonth);
  }

  function computeSummary(rows) {
    const sum = {
      count: rows.length,
      gross: 0,
      discounts: 0,
      netPaid: 0,
      gatewayFees: 0,
      commission: 0,
      dekaixuanCollectible: 0,
      dekaixuanNetPaid: 0,
      dekaixuanCount: 0,
      directNet: 0,
      totalPreTax: 0,
      tax24: 0,
      takeHome: 0,
    };

    rows.forEach((r) => {
      const gross = Number(r.gross_amount_rm || 0);
      const disc = Number(r.discount_rm || 0);
      const paid = Number(r.net_paid_rm || 0);
      const gw = Number(r.gateway_fee_rm || 0);
      const comm = Number(r.commission_rm || 0);
      const netCreator = Number(r.net_payable_to_creator_rm || 0);

      sum.gross += gross;
      sum.discounts += disc;
      sum.netPaid += paid;
      sum.gatewayFees += gw;
      sum.commission += comm;
      sum.totalPreTax += netCreator;

      if (String(r.payment_channel || '').startsWith('dekaixuan_')) {
        sum.dekaixuanCount += 1;
        sum.dekaixuanNetPaid += paid;
        sum.dekaixuanCollectible += netCreator;
      } else {
        sum.directNet += netCreator;
      }
    });

    sum.tax24 = sum.totalPreTax * 0.24;
    sum.takeHome = sum.totalPreTax - sum.tax24;
    return sum;
  }

  function renderSalesAndKpis() {
    const rows = getFilteredSales();
    const s = computeSummary(rows);

    dom.kpiGross.textContent = fmtRm(s.gross);
    dom.kpiDiscounts.textContent = `Vouchers: −${fmtRm(s.discounts)}`;
    dom.kpiNetpaid.textContent = fmtRm(s.netPaid);
    dom.kpiTxcount.textContent = `${s.count} transaction${s.count === 1 ? '' : 's'}`;
    dom.kpiDeductions.textContent = `−${fmtRm(s.commission + s.gatewayFees)}`;
    dom.kpiFeeSplit.textContent = `Comm: ${fmtRm(s.commission)} • Fees: ${fmtRm(s.gatewayFees)}`;
    dom.kpiCollectible.textContent = fmtRm(s.dekaixuanCollectible);
    dom.kpiDirect.textContent = `Direct sales: ${fmtRm(s.directNet)}`;
    dom.kpiTakehome.textContent = fmtRm(s.takeHome);
    dom.kpiTax.textContent = `Est. 24% LHDN: ${fmtRm(s.tax24)}`;

    // WhatsApp Invoice Summary Link
    const periodLabel = formatMonthLabel(state.selectedMonth);
    const company = (dom.invCompany && dom.invCompany.value.trim()) || 'Dekaixuan';
    const invNo = `INV-TT-${state.selectedMonth.replace('-', '')}-001`;
    const waMsg =
      `*TigaTales™ Monthly Settlement Summary (${periodLabel})*\n` +
      `Invoice No: ${invNo}\n` +
      `Billed To: ${company}\n` +
      `• Dekaixuan Transactions: ${s.dekaixuanCount}\n` +
      `• Net Collected: ${fmtRm(s.dekaixuanNetPaid)}\n` +
      `• Less Gateway Fees: −${fmtRm(s.gatewayFees)}\n` +
      `• Less 20% Commission: −${fmtRm(s.commission)}\n` +
      `*Total Net Payable to Ph. William Chai Yee Sian: ${fmtRm(s.dekaixuanCollectible)}*\n` +
      `Thank you!`;
    if (dom.btnWhatsappInvoice) {
      dom.btnWhatsappInvoice.href = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
    }

    // Table
    if (!rows.length) {
      dom.salesTbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:#685b52;">No sales recorded for ${escapeHtml(periodLabel)} yet.</td></tr>`;
      return;
    }

    dom.salesTbody.innerHTML = rows
      .map((r) => {
        const stClass =
          r.payout_status === 'paid' ? 'pill-green' : r.payout_status === 'invoiced' ? 'pill-gold' : 'pill-grey';
        const chLabel =
          r.payment_channel === 'dekaixuan_fpx'
            ? 'Dekaixuan FPX'
            : r.payment_channel === 'dekaixuan_card'
              ? 'Dekaixuan Card'
              : 'Direct DuitNow';
        return `
          <tr>
            <td>${fmtDateMyt(r.paid_at)}</td>
            <td><strong>${escapeHtml(r.customer_email)}</strong></td>
            <td>${escapeHtml(r.plan_label)}</td>
            <td>${r.voucher_code ? `${escapeHtml(r.voucher_code)} (−${fmtRm(r.discount_rm)})` : '—'}</td>
            <td><strong>${fmtRm(r.net_paid_rm)}</strong></td>
            <td>${chLabel} (−${fmtRm(r.gateway_fee_rm)})</td>
            <td>−${fmtRm(r.commission_rm)} (${Number(r.commission_rate_pct || 0)}%)</td>
            <td><strong style="color:#215e43">${fmtRm(r.net_payable_to_creator_rm)}</strong></td>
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
            <td class="num">−${fmtRm(r.commission_rm)}</td>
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
              <div style="font-size:12px;color:#555;">Trilingual Children's Storybooks • Created by ${escapeHtml(CONFIG.creatorName)}</div>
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
            Commission Rate: 20.0% on Net Subscription Receipts
          </div>
        </div>

        <table class="inv-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Subscriber Email</th>
              <th>Plan</th>
              <th>Voucher</th>
              <th class="num">Net Paid</th>
              <th class="num">Gateway Fee</th>
              <th class="num">20% Comm</th>
              <th class="num">Net Payable</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <table class="inv-totals">
          <tr><td>Gross Subscription List Value</td><td class="num">${fmtRm(s.gross)}</td></tr>
          <tr><td>Less Promotional Voucher Discounts</td><td class="num">−${fmtRm(s.discounts)}</td></tr>
          <tr><td><strong>Net Collected by ${escapeHtml(company)}</strong></td><td class="num">${fmtRm(s.netPaid)}</td></tr>
          <tr><td>Less Payment Gateway Fees</td><td class="num">−${fmtRm(s.gatewayFees)}</td></tr>
          <tr><td>Less ${escapeHtml(company)} Commission (20%)</td><td class="num">−${fmtRm(s.commission)}</td></tr>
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
    if (!rows.length) {
      showToast('No sales rows to export for this month.', true);
      return;
    }
    const headers = [
      'InvoiceMonth', 'PaidAtMYT', 'CustomerEmail', 'Plan', 'GrossRM', 'VoucherCode',
      'DiscountRM', 'NetPaidRM', 'Channel', 'GatewayFeeRM', 'CommissionPct',
      'CommissionRM', 'NetPayableToCreatorRM', 'EstTax24RM', 'EstTakeHomeRM', 'PayoutStatus', 'Notes',
    ];
    const lines = [headers.join(',')];
    rows.forEach((r) => {
      const netC = Number(r.net_payable_to_creator_rm || 0);
      const tax = (netC * 0.24).toFixed(2);
      const take = (netC * 0.76).toFixed(2);
      const cols = [
        r.invoice_month,
        fmtDateMyt(r.paid_at),
        r.customer_email,
        r.plan_label,
        Number(r.gross_amount_rm || 0).toFixed(2),
        r.voucher_code || '',
        Number(r.discount_rm || 0).toFixed(2),
        Number(r.net_paid_rm || 0).toFixed(2),
        r.payment_channel,
        Number(r.gateway_fee_rm || 0).toFixed(2),
        Number(r.commission_rate_pct || 0).toFixed(2),
        Number(r.commission_rm || 0).toFixed(2),
        netC.toFixed(2),
        tax,
        take,
        r.payout_status,
        r.notes || '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(cols.join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TigaTales-Sales-${state.selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported TigaTales-Sales-${state.selectedMonth}.csv`);
  }

  // -------------------------------------------------------------------------
  // Tab 4: Subscribers Directory (Quick Lifetime / Extend / Revoke)
  // -------------------------------------------------------------------------
  function renderUsers() {
    if (!dom.usersList) return;
    const q = state.userQuery.trim().toLowerCase();
    const list = state.profiles.filter((p) => !q || String(p.email || '').toLowerCase().includes(q));

    if (!list.length) {
      dom.usersList.innerHTML = `<div class="empty-state">No matching subscribers found.</div>`;
      return;
    }

    dom.usersList.innerHTML = '';
    list.forEach((u) => {
      const isLifetime = u.expires_at && new Date(u.expires_at).getUTCFullYear() >= 2090;
      const pillClass =
        u.subscription_status === 'active'
          ? 'pill-green'
          : u.subscription_status === 'trial'
            ? 'pill-gold'
            : 'pill-coral';

      const card = document.createElement('div');
      card.className = 'item-row-card';
      card.innerHTML = `
        <div class="item-info">
          <div class="item-title">
            <span>${escapeHtml(u.email)}</span>
            <span class="pill ${pillClass}">${escapeHtml(u.subscription_status)}</span>
            <span class="pill pill-grey">${escapeHtml(u.plan_name)}</span>
          </div>
          <div class="item-meta">
            Joined: ${fmtDateMyt(u.created_at)} • Ends: <strong>${isLifetime ? 'Lifetime (Forever)' : `${fmtDateMyt(u.expires_at)} 12:00 AM MYT`}</strong> • Devices: ${u.active_devices}/${u.max_devices}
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
            p_user_id: u.id,
            p_status: 'active',
            p_plan_name: '1 Month Family Pass',
            p_max_devices: u.max_devices || 2,
            p_expires_at: computeNextMytMidnightIso(30),
          });
          showToast(`Extended ${u.email} by 30 days (12:00 AM MYT).`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });

      card.querySelector('.btn-ext-365').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id,
            p_status: 'active',
            p_plan_name: '12 Months Family Pass',
            p_max_devices: u.max_devices || 2,
            p_expires_at: computeNextMytMidnightIso(365),
          });
          showToast(`Extended ${u.email} by 12 months (12:00 AM MYT).`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });

      card.querySelector('.btn-set-lifetime').addEventListener('click', async () => {
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id,
            p_status: 'active',
            p_plan_name: 'Lifetime Pass',
            p_max_devices: 5,
            p_expires_at: '2099-12-31T23:59:59+08:00',
          });
          showToast(`Granted Lifetime Pass (5 devices) to ${u.email}!`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });

      card.querySelector('.btn-revoke').addEventListener('click', async () => {
        if (!window.confirm(`Mark ${u.email} as expired?`)) return;
        try {
          await AUTH.callAdminRpc('admin_update_profile', {
            p_user_id: u.id,
            p_status: 'expired',
            p_plan_name: u.plan_name || 'Expired',
            p_max_devices: u.max_devices || 2,
            p_expires_at: new Date().toISOString(),
          });
          showToast(`Set ${u.email} to expired.`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });

      dom.usersList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Event Wiring & Secure Boot Sequence
  // -------------------------------------------------------------------------
  function wireEvents() {
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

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

    // Voucher live margin preview & submit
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
        } catch (err) {
          showToast((err && err.message) || 'Could not save voucher.', true);
        }
      });
    }

    // Sales & Invoicing controls
    if (dom.salesMonthSelect) {
      dom.salesMonthSelect.addEventListener('change', () => {
        state.selectedMonth = dom.salesMonthSelect.value;
        renderSalesAndKpis();
      });
    }
    if (dom.invCompany) dom.invCompany.addEventListener('input', renderSalesAndKpis);
    if (dom.btnPrintInvoice) dom.btnPrintInvoice.addEventListener('click', buildAndPrintInvoice);
    if (dom.btnExportCsv) dom.btnExportCsv.addEventListener('click', exportMonthlyCsv);

    if (dom.btnMarkInvoiced) {
      dom.btnMarkInvoiced.addEventListener('click', async () => {
        if (state.selectedMonth === 'ALL') {
          showToast('Please select a specific month before marking invoiced.', true);
          return;
        }
        try {
          const cnt = await AUTH.callAdminRpc('admin_mark_month_payout', {
            p_invoice_month: state.selectedMonth,
            p_payout_status: 'invoiced',
          });
          showToast(`Marked ${cnt} Dekaixuan sale(s) in ${formatMonthLabel(state.selectedMonth)} as Invoiced.`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });
    }

    if (dom.btnMarkPaid) {
      dom.btnMarkPaid.addEventListener('click', async () => {
        if (state.selectedMonth === 'ALL') {
          showToast('Please select a specific month before marking paid.', true);
          return;
        }
        if (!window.confirm(`Mark all Dekaixuan sales for ${formatMonthLabel(state.selectedMonth)} as PAID?`)) return;
        try {
          const cnt = await AUTH.callAdminRpc('admin_mark_month_payout', {
            p_invoice_month: state.selectedMonth,
            p_payout_status: 'paid',
          });
          showToast(`Marked ${cnt} Dekaixuan sale(s) in ${formatMonthLabel(state.selectedMonth)} as Paid!`);
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Update failed.', true);
        }
      });
    }

    if (dom.recordSaleForm) {
      dom.recordSaleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await AUTH.callAdminRpc('admin_record_sale', {
            p_email: dom.sfEmail.value.trim(),
            p_plan_id: dom.sfPlan.value,
            p_voucher_code: dom.sfVoucher.value.trim() || null,
            p_payment_channel: dom.sfChannel.value,
            p_notes: dom.sfNotes.value.trim() || null,
          });
          showToast(`Recorded sale & activated ${dom.sfEmail.value.trim()}!`);
          dom.recordSaleForm.reset();
          await loadDashboard();
        } catch (err) {
          showToast((err && err.message) || 'Could not record sale.', true);
        }
      });
    }

    if (dom.usersSearch) {
      dom.usersSearch.addEventListener('input', () => {
        state.userQuery = dom.usersSearch.value;
        renderUsers();
      });
    }
  }

  async function init() {
    if (CONFIG.appVersion) {
      dom.versionBadges.forEach((el) => {
        el.textContent = CONFIG.appVersion;
      });
    }
    wireEvents();
    updateVoucherMarginPreview();

    if (!AUTH.isSupabaseMode()) {
      dom.gateStatusText.textContent = 'Supabase must be configured in config.js to use the Founder Admin Console.';
      return;
    }

    // Allow OAuth redirect hash to settle if returning from Google Sign-In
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
        `Signed in as ${user.email}, which is not listed in Supabase public.admin_users. ` +
        `If you are the founder, run supabase/admin_v3.sql with your Gmail address first.`;
      return;
    }

    // Verified server-side admin! Unlock console & fetch dashboard
    dom.adminGate.classList.add('hidden');
    dom.adminApp.classList.remove('hidden');
    await loadDashboard();
  }

  init();
})();
