/**
 * TigaTales™ Synchronized Teacher Teaching Portal Controller
 * ---------------------------------------------------------
 * Security: Every query & write goes through Supabase Postgres RPCs
 * protected by `public.is_tigatales_teacher()`. Regular teachers see
 * strictly their own assigned classes, students, and sessions.
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  const AUTH = window.READER_AUTH;
  if (!CONFIG || !AUTH) return;

  const state = {
    activeTab: 'students',
    isAdminPreview: false,
    email: '',
    teacher: null,
    teachers: [],
    classes: [],
    students: [],
    sessions: [],
    books: [],
    classFilter: 'ALL',
    studentQuery: '',
    earningsMonth: currentMytMonth(),
  };

  const dom = {
    versionBadges: Array.from(document.querySelectorAll('[data-app-version]')),
    gate: document.getElementById('teacher-gate'),
    gateStatus: document.getElementById('t-gate-status'),
    gateSignin: document.getElementById('t-gate-signin'),
    btnGoogle: document.getElementById('btn-teacher-google'),
    gateDenied: document.getElementById('t-gate-denied'),
    gateDeniedDetail: document.getElementById('t-gate-denied-detail'),
    btnDeniedSignout: document.getElementById('btn-t-denied-signout'),

    app: document.getElementById('teacher-app'),
    identityBadge: document.getElementById('t-identity-badge'),
    btnRefresh: document.getElementById('btn-t-refresh'),
    btnAdminLink: document.getElementById('btn-t-admin-link'),
    btnSignout: document.getElementById('btn-t-signout'),
    toast: document.getElementById('t-toast'),

    tabButtons: Array.from(document.querySelectorAll('.t-tab-btn')),
    tabPanels: {
      students: document.getElementById('tab-students'),
      books: document.getElementById('tab-books'),
      log: document.getElementById('tab-log'),
      earnings: document.getElementById('tab-earnings'),
    },
    badgeStudents: document.getElementById('t-badge-students'),

    classFilter: document.getElementById('t-class-filter'),
    studentSearch: document.getElementById('t-student-search'),
    classesStrip: document.getElementById('t-classes-strip'),
    studentsList: document.getElementById('t-students-list'),

    booksGrid: document.getElementById('t-books-grid'),

    logForm: document.getElementById('t-log-form'),
    tlClass: document.getElementById('tl-class'),
    tlDate: document.getElementById('tl-date'),
    tlDuration: document.getElementById('tl-duration'),
    durChips: Array.from(document.querySelectorAll('.dur-chip')),
    tlBook: document.getElementById('tl-book'),
    tlTeacherWrap: document.getElementById('tl-teacher-wrap'),
    tlTeacher: document.getElementById('tl-teacher'),
    tlLangChecks: Array.from(document.querySelectorAll('.tl-lang-check')),
    tlSyncProgress: document.getElementById('tl-sync-progress'),
    tlPresentCount: document.getElementById('tl-present-count'),
    tlAttendanceList: document.getElementById('tl-attendance-list'),
    tlNotes: document.getElementById('tl-notes'),
    tlWagePreview: document.getElementById('tl-wage-preview'),
    btnTlSubmit: document.getElementById('btn-tl-submit'),

    ratePill: document.getElementById('t-rate-pill'),
    earningsMonth: document.getElementById('t-earnings-month'),
    kpiSessions: document.getElementById('t-kpi-sessions'),
    kpiPending: document.getElementById('t-kpi-pending'),
    kpiHours: document.getElementById('t-kpi-hours'),
    kpiApproved: document.getElementById('t-kpi-approved'),
    kpiPaid: document.getElementById('t-kpi-paid'),
    sessionsTbody: document.getElementById('t-sessions-tbody'),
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

  function fmtMonthLabel(ym) {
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
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.toggle('is-error', isError);
    dom.toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => dom.toast.classList.add('hidden'), 4500);
  }

  function switchTab(name) {
    state.activeTab = name;
    dom.tabButtons.forEach((btn) => btn.setAttribute('aria-selected', String(btn.dataset.tab === name)));
    Object.entries(dom.tabPanels).forEach(([k, el]) => {
      if (el) el.classList.toggle('hidden', k !== name);
    });
  }

  function getBookTitle(bookId) {
    const found = state.books.find((b) => b.id === bookId);
    if (!found) return bookId || '—';
    return (found.title && (found.title['en-GB'] || found.title['ms-MY'] || found.title['zh-CN'])) || bookId;
  }

  function formatTeacherRate(t) {
    if (!t) return 'Not linked to a teacher pay profile';
    const base =
      t.pay_type === 'per_session'
        ? `${fmtRm(t.base_rate_rm)} / session`
        : `${fmtRm(t.base_rate_rm)} / hour`;
    const bonus = Number(t.per_student_bonus_rm || 0);
    return bonus > 0 ? `${base} + ${fmtRm(bonus)}/student` : base;
  }

  async function loadCatalog() {
    try {
      const res = await fetch(CONFIG.catalogUrl || './data/catalog.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const cat = await res.json();
      state.books = Array.isArray(cat.books) ? cat.books.filter((b) => b.status === 'available') : [];
    } catch {
      state.books = [];
    }
  }

  async function loadPortal() {
    try {
      const data = await AUTH.callTeacherRpc('teacher_get_portal');
      state.isAdminPreview = Boolean(data.isAdminPreview);
      state.email = data.email || '';
      state.teacher = data.teacher || null;
      state.teachers = Array.isArray(data.teachers) ? data.teachers : [];
      state.classes = Array.isArray(data.classes) ? data.classes : [];
      state.students = Array.isArray(data.students) ? data.students : [];
      state.sessions = Array.isArray(data.sessions) ? data.sessions : [];

      if (dom.identityBadge) {
        dom.identityBadge.textContent = state.teacher
          ? `${state.teacher.full_name} (${state.email})`
          : `${state.email}${state.isAdminPreview ? ' • Admin View' : ''}`;
      }
      if (dom.btnAdminLink) dom.btnAdminLink.classList.toggle('hidden', !state.isAdminPreview);
      if (dom.badgeStudents) dom.badgeStudents.textContent = String(state.students.length);

      renderClassFilter();
      renderStudentsTab();
      renderBooksDeck();
      renderLogClassForm();
      renderEarningsTab();
    } catch (err) {
      showToast((err && err.message) || 'Could not load teacher portal.', true);
    }
  }

  // -------------------------------------------------------------------------
  // Tab 1: Classes & Synchronized Home Reading Progress
  // -------------------------------------------------------------------------
  function renderClassFilter() {
    if (!dom.classFilter) return;
    const prev = state.classFilter;
    dom.classFilter.innerHTML = `<option value="ALL">All Assigned Classes (${state.classes.length})</option>`;
    state.classes.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.class_name} (${c.schedule_label})`;
      if (c.id === prev) opt.selected = true;
      dom.classFilter.appendChild(opt);
    });
  }

  function renderStudentsTab() {
    if (dom.classesStrip) {
      if (!state.classes.length) {
        dom.classesStrip.innerHTML = `<div class="empty-state">No tuition classes assigned yet. Ask admin to assign classes in Admin → Tuition &amp; Teachers.</div>`;
      } else {
        dom.classesStrip.innerHTML = state.classes
          .map((c) => {
            const count = state.students.filter((s) => s.class_id === c.id).length;
            const prog = c.programme_type === 'tuition_2x' ? '2×/wk • 90m' : '1×/wk • 90m';
            return `
              <div class="class-chip-card">
                <strong>${escapeHtml(c.class_name)}</strong>
                <span>${escapeHtml(prog)} • ${escapeHtml(c.schedule_label)}</span>
                <span>Ages ${escapeHtml(c.age_group)} • ${count} active student${count === 1 ? '' : 's'}</span>
              </div>
            `;
          })
          .join('');
      }
    }

    if (!dom.studentsList) return;
    const q = state.studentQuery.trim().toLowerCase();
    const list = state.students.filter((s) => {
      if (state.classFilter !== 'ALL' && s.class_id !== state.classFilter) return false;
      if (!q) return true;
      return (
        String(s.student_name || '').toLowerCase().includes(q) ||
        String(s.parent_email || '').toLowerCase().includes(q)
      );
    });

    if (!list.length) {
      dom.studentsList.innerHTML = `<div class="empty-state">No students match this filter.</div>`;
      return;
    }

    dom.studentsList.innerHTML = '';
    list.forEach((s) => {
      const progLabel = s.programme_type === 'tuition_2x' ? 'Twice-Weekly (90m)' : 'Once-Weekly (90m)';
      const progressRows = Array.isArray(s.progress) ? s.progress : [];
      const linked = Boolean(s.student_user_id);

      const booksHtml = progressRows.length
        ? progressRows
            .map((p) => {
              const langs = p.completed_langs && typeof p.completed_langs === 'object' ? p.completed_langs : {};
              const en = langs['en-GB'];
              const bm = langs['ms-MY'];
              const zh = langs['zh-CN'];
              const statusChips = [
                `<span class="lang-badge ${en ? 'is-done' : ''}">EN ${en ? `✓ ${escapeHtml(en.slice(5))}` : `p.${p.last_page || 0}`}</span>`,
                `<span class="lang-badge ${bm ? 'is-done' : ''}">BM ${bm ? `✓ ${escapeHtml(bm.slice(5))}` : '—'}</span>`,
                `<span class="lang-badge ${zh ? 'is-done' : ''}">中文 ${zh ? `✓ ${escapeHtml(zh.slice(5))}` : '—'}</span>`,
              ].join('');
              return `
                <div class="sync-book-item">
                  <div class="sync-book-title">${escapeHtml(getBookTitle(p.book_id))}</div>
                  <div class="lang-badges">${statusChips}</div>
                </div>
              `;
            })
            .join('')
        : `<span class="student-meta">${
            linked
              ? 'No home reading recorded yet — launch a book in class to get started!'
              : 'Parent email not yet signed into TigaTales™ app — reading progress will sync automatically once linked.'
          }</span>`;

      // Find most recent non-rejected class session recorded strictly for this enrolment
      let lastClassHtml = '';
      const matchesStudent = (a) =>
        a.enrollment_id
          ? a.enrollment_id === s.id
          : Boolean(s.student_user_id && a.user_id && a.user_id === s.student_user_id);
      const lastSess = state.sessions.find((sess) => {
        if (sess.wage_status === 'rejected' || !Array.isArray(sess.attendance)) return false;
        return sess.attendance.some(matchesStudent);
      });
      if (lastSess) {
        const entry = lastSess.attendance.find(matchesStudent);
        const attText = entry && entry.present ? 'Present' : 'Absent';
        const wbText = entry && entry.workbook_status ? `Workbook: ${entry.workbook_status}` : '';
        const bookText = lastSess.book_title || (lastSess.book_id ? getBookTitle(lastSess.book_id) : '');
        const shortDate = fmtDateMyt(lastSess.session_date).replace(/\s+\d{4}$/, '');
        const parts = [`<strong>Last Class: ${escapeHtml(shortDate)}</strong>`, escapeHtml(attText)];
        if (bookText) parts.push(escapeHtml(bookText));
        if (wbText) parts.push(escapeHtml(wbText));
        if (entry && entry.note) parts.push(`“${escapeHtml(entry.note)}”`);
        lastClassHtml = `<div class="last-class-strip">${parts.join(' • ')}</div>`;
      }

      const card = document.createElement('div');
      card.className = 'student-card';
      card.innerHTML = `
        <div class="student-top">
          <div>
            <div class="student-title">
              <span>${escapeHtml(s.avatar_emoji || '🦁')} ${escapeHtml(s.student_name)}</span>
              <span class="pill pill-grey">Ages ${escapeHtml(s.age_group || '4-6')}</span>
              <span class="pill pill-blue">${escapeHtml(progLabel)}</span>
              ${s.class_name ? `<span class="pill pill-grey">${escapeHtml(s.class_name)}</span>` : ''}
            </div>
            <div class="student-meta">Parent: ${escapeHtml(s.parent_email)}${s.notes ? ` • ${escapeHtml(s.notes)}` : ''}</div>
          </div>
          <span class="pill ${linked ? 'pill-green' : 'pill-gold'}">${linked ? 'App Synced' : 'Pending App Login'}</span>
        </div>
        <div class="sync-books-grid">${booksHtml}</div>
        ${lastClassHtml}
      `;
      dom.studentsList.appendChild(card);
    });
  }

  // -------------------------------------------------------------------------
  // Tab 2: Classroom Books & A4 Printable Workbooks
  // -------------------------------------------------------------------------
  function renderBooksDeck() {
    if (!dom.booksGrid) return;
    if (!state.books.length) {
      dom.booksGrid.innerHTML = `<div class="empty-state">No published books found in catalog.json.</div>`;
      return;
    }

    dom.booksGrid.innerHTML = state.books
      .map((b) => {
        const title = getBookTitle(b.id);
        const subject = (b.subject && b.subject['en-GB']) || 'Storybook';
        const coverSrc = b.coverImage || b.cover ? CONFIG.resolveMediaUrl(b.coverImage || b.cover) : './assets/images/cover.webp';
        const wbBase = CONFIG.resolveWorkbookBasePath(b);
        const v = encodeURIComponent(CONFIG.appVersion || 'v2.9.0');
        const launchUrl = `./?classroom=1&book=${encodeURIComponent(b.id)}`;
        return `
          <article class="deck-card">
            <img class="deck-cover" src="${escapeHtml(coverSrc)}" alt="${escapeHtml(title)}" />
            <div class="deck-body">
              <div class="deck-meta">Ages ${escapeHtml(b.ageGroup)} • ${escapeHtml(subject)}</div>
              <h3 class="deck-title">${escapeHtml(title)}</h3>
              <div class="deck-actions">
                <a class="btn btn-sm btn-primary" href="${launchUrl}">Launch Big-Screen Reader →</a>
                <div class="wb-links-row">
                  <a class="wb-link" href="./${escapeHtml(wbBase)}/workbook-en-GB.pdf?v=${v}" target="_blank" rel="noopener noreferrer">EN Workbook</a>
                  <a class="wb-link" href="./${escapeHtml(wbBase)}/workbook-ms-MY.pdf?v=${v}" target="_blank" rel="noopener noreferrer">BM Workbook</a>
                  <a class="wb-link" href="./${escapeHtml(wbBase)}/workbook-zh-CN.pdf?v=${v}" target="_blank" rel="noopener noreferrer">中文 Workbook</a>
                  <a class="wb-link" href="./${escapeHtml(wbBase)}/workbook-trilingual.pdf?v=${v}" target="_blank" rel="noopener noreferrer">All 3</a>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // -------------------------------------------------------------------------
  // Tab 3: Log Class Session & Attendance (with Live Wage Estimate)
  // -------------------------------------------------------------------------
  function getActivePayTeacher() {
    if (state.isAdminPreview && dom.tlTeacher && dom.tlTeacher.value) {
      return state.teachers.find((t) => t.id === dom.tlTeacher.value) || state.teacher;
    }
    if (state.teacher) return state.teacher;
    const cls = state.classes.find((c) => c.id === (dom.tlClass && dom.tlClass.value));
    if (cls && cls.teacher_id) {
      return state.teachers.find((t) => t.id === cls.teacher_id) || null;
    }
    return null;
  }

  function renderLogClassForm() {
    if (dom.tlDate && !dom.tlDate.value) dom.tlDate.value = todayMytDate();

    if (dom.tlClass) {
      const prev = dom.tlClass.value;
      dom.tlClass.innerHTML = '';
      if (!state.classes.length) {
        dom.tlClass.innerHTML = `<option value="">No assigned classes</option>`;
      } else {
        state.classes.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.class_name} (${c.schedule_label})`;
          if (c.id === prev) opt.selected = true;
          dom.tlClass.appendChild(opt);
        });
      }
    }

    if (dom.tlBook) {
      const prevBook = dom.tlBook.value;
      dom.tlBook.innerHTML = `<option value="">— Optional: Select storybook —</option>`;
      state.books.forEach((b) => {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = `${getBookTitle(b.id)} (Ages ${b.ageGroup})`;
        if (b.id === prevBook) opt.selected = true;
        dom.tlBook.appendChild(opt);
      });
    }

    if (dom.tlTeacherWrap && dom.tlTeacher) {
      const showPicker = state.isAdminPreview && state.teachers.length > 0;
      dom.tlTeacherWrap.classList.toggle('hidden', !showPicker);
      if (showPicker) {
        const prevT = dom.tlTeacher.value;
        dom.tlTeacher.innerHTML = state.teachers
          .map((t) => `<option value="${escapeHtml(t.id)}"${t.id === prevT ? ' selected' : ''}>${escapeHtml(t.full_name)} (${escapeHtml(formatTeacherRate(t))})</option>`)
          .join('');
      }
    }

    renderAttendanceRows();
    updateWagePreview();
  }

  function renderAttendanceRows() {
    if (!dom.tlAttendanceList) return;
    const classId = dom.tlClass ? dom.tlClass.value : '';
    const roster = state.students.filter((s) => !classId || s.class_id === classId);

    if (!roster.length) {
      dom.tlAttendanceList.innerHTML = `<div class="empty-state">No enrolled students in this class yet. You can still submit the class session.</div>`;
      updateWagePreview();
      return;
    }

    dom.tlAttendanceList.innerHTML = '';
    roster.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'att-row';
      row.dataset.enrollmentId = s.id;
      row.dataset.childId = s.child_id || '';
      row.dataset.userId = s.student_user_id || '';
      row.dataset.studentName = s.student_name;
      row.innerHTML = `
        <label class="att-check">
          <input type="checkbox" class="att-present" checked />
          <span>${escapeHtml(s.student_name)}</span>
        </label>
        <select class="att-wb" aria-label="Workbook status for ${escapeHtml(s.student_name)}">
          <option value="Tracing">Tracing</option>
          <option value="Writing">Independent Writing</option>
          <option value="Completed">Completed</option>
          <option value="Needs Help">Needs Follow-Up</option>
        </select>
        <input type="text" class="att-note" placeholder="Optional remark" />
      `;
      row.querySelector('.att-present').addEventListener('change', updateWagePreview);
      dom.tlAttendanceList.appendChild(row);
    });

    updateWagePreview();
  }

  function updateWagePreview() {
    const presentCount = dom.tlAttendanceList
      ? dom.tlAttendanceList.querySelectorAll('.att-present:checked').length
      : 0;
    if (dom.tlPresentCount) {
      dom.tlPresentCount.textContent = `${presentCount} present`;
    }

    const dur = Math.max(15, Number((dom.tlDuration && dom.tlDuration.value) || 90));
    const t = getActivePayTeacher();
    if (!dom.tlWagePreview) return;
    if (!t) {
      dom.tlWagePreview.textContent = 'Register or assign a teacher pay rate in Admin → Tuition & Teachers to preview session wage.';
      return;
    }

    const baseRate = Number(t.base_rate_rm || 0);
    const perStud = Number(t.per_student_bonus_rm || 0);
    const basePay = t.pay_type === 'per_session' ? baseRate : baseRate * (dur / 60);
    const studBonus = perStud * presentCount;
    const total = Math.round((basePay + studBonus) * 100) / 100;

    dom.tlWagePreview.innerHTML =
      `<strong>Estimated Session Wage (${escapeHtml(t.full_name)}): ${fmtRm(total)}</strong> — ` +
      `${t.pay_type === 'per_session' ? `Per session ${fmtRm(baseRate)}` : `${fmtRm(baseRate)}/hr × ${(dur / 60).toFixed(2)} hrs = ${fmtRm(basePay)}`}` +
      `${perStud > 0 ? ` + ${presentCount} student(s) × ${fmtRm(perStud)} = ${fmtRm(studBonus)}` : ''}` +
      ` (finalised upon founder approval).`;
  }

  // -------------------------------------------------------------------------
  // Tab 4: Monthly Sessions & Earnings
  // -------------------------------------------------------------------------
  function renderEarningsTab() {
    if (dom.ratePill) {
      dom.ratePill.textContent = `Pay Rate: ${formatTeacherRate(getActivePayTeacher())}`;
    }

    const monthsSet = new Set([currentMytMonth()]);
    state.sessions.forEach((s) => {
      if (s.pay_month) monthsSet.add(s.pay_month);
    });
    const months = Array.from(monthsSet).sort().reverse();
    if (!months.includes(state.earningsMonth) && state.earningsMonth !== 'ALL') {
      state.earningsMonth = months[0];
    }

    if (dom.earningsMonth) {
      dom.earningsMonth.innerHTML = months
        .map((m) => `<option value="${escapeHtml(m)}"${m === state.earningsMonth ? ' selected' : ''}>${escapeHtml(fmtMonthLabel(m))}</option>`)
        .join('') + `<option value="ALL"${state.earningsMonth === 'ALL' ? ' selected' : ''}>All Months</option>`;
    }

    const rows = state.earningsMonth === 'ALL'
      ? state.sessions
      : state.sessions.filter((s) => s.pay_month === state.earningsMonth);

    let pendingCnt = 0;
    let totalMins = 0;
    let approvedRm = 0;
    let paidRm = 0;

    rows.forEach((r) => {
      if (r.wage_status === 'pending') pendingCnt += 1;
      if (r.wage_status !== 'rejected') totalMins += Number(r.duration_minutes || 0);
      if (r.wage_status === 'approved') approvedRm += Number(r.computed_wage_rm || 0);
      if (r.wage_status === 'paid') paidRm += Number(r.computed_wage_rm || 0);
    });

    if (dom.kpiSessions) dom.kpiSessions.textContent = String(rows.length);
    if (dom.kpiPending) dom.kpiPending.textContent = `${pendingCnt} pending review`;
    if (dom.kpiHours) dom.kpiHours.textContent = `${(totalMins / 60).toFixed(1)} hrs`;
    if (dom.kpiApproved) dom.kpiApproved.textContent = fmtRm(approvedRm);
    if (dom.kpiPaid) dom.kpiPaid.textContent = fmtRm(paidRm);

    if (!dom.sessionsTbody) return;
    if (!rows.length) {
      dom.sessionsTbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px;color:#685b52;">No teaching sessions logged for ${escapeHtml(fmtMonthLabel(state.earningsMonth))} yet.</td></tr>`;
      return;
    }

    dom.sessionsTbody.innerHTML = rows
      .map((r) => {
        const cls =
          r.wage_status === 'paid' ? 'pill-green'
            : r.wage_status === 'approved' ? 'pill-blue'
              : r.wage_status === 'rejected' ? 'pill-coral'
                : 'pill-gold';
        return `
          <tr>
            <td>${escapeHtml(fmtDateMyt(r.session_date))}</td>
            <td><strong>${escapeHtml(r.class_name || '—')}</strong></td>
            <td>${escapeHtml(r.book_title || getBookTitle(r.book_id) || '—')}</td>
            <td class="num">${Number(r.duration_minutes || 0)}</td>
            <td class="num">${Number(r.student_count || 0)}</td>
            <td class="num">${fmtRm(r.bonus_rm)}</td>
            <td class="num"><strong>${fmtRm(r.computed_wage_rm)}</strong></td>
            <td><span class="pill ${cls}">${escapeHtml(r.wage_status)}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  // -------------------------------------------------------------------------
  // Event Wiring & Secure Boot
  // -------------------------------------------------------------------------
  function wireEvents() {
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    if (dom.btnGoogle) {
      dom.btnGoogle.addEventListener('click', async () => {
        dom.btnGoogle.disabled = true;
        dom.btnGoogle.textContent = 'Opening Google Sign-In…';
        try {
          await AUTH.signInWithGoogle();
        } catch (err) {
          dom.gateStatus.textContent = (err && err.message) || 'Google Sign-In failed.';
          dom.btnGoogle.disabled = false;
          dom.btnGoogle.textContent = 'Continue with Google';
        }
      });
    }

    const doSignOut = async () => {
      await AUTH.signOut();
      window.location.reload();
    };
    if (dom.btnSignout) dom.btnSignout.addEventListener('click', doSignOut);
    if (dom.btnDeniedSignout) dom.btnDeniedSignout.addEventListener('click', doSignOut);
    if (dom.btnRefresh) dom.btnRefresh.addEventListener('click', loadPortal);

    if (dom.classFilter) {
      dom.classFilter.addEventListener('change', () => {
        state.classFilter = dom.classFilter.value;
        renderStudentsTab();
      });
    }
    if (dom.studentSearch) {
      dom.studentSearch.addEventListener('input', () => {
        state.studentQuery = dom.studentSearch.value;
        renderStudentsTab();
      });
    }

    if (dom.tlClass) dom.tlClass.addEventListener('change', renderAttendanceRows);
    if (dom.tlTeacher) dom.tlTeacher.addEventListener('change', updateWagePreview);
    if (dom.tlDuration) {
      dom.tlDuration.addEventListener('input', () => {
        const val = String(dom.tlDuration.value);
        dom.durChips.forEach((ch) => ch.classList.toggle('is-active', ch.dataset.dur === val));
        updateWagePreview();
      });
    }
    dom.durChips.forEach((ch) => {
      ch.addEventListener('click', () => {
        if (dom.tlDuration) dom.tlDuration.value = ch.dataset.dur;
        dom.durChips.forEach((x) => x.classList.toggle('is-active', x === ch));
        updateWagePreview();
      });
    });

    if (dom.earningsMonth) {
      dom.earningsMonth.addEventListener('change', () => {
        state.earningsMonth = dom.earningsMonth.value;
        renderEarningsTab();
      });
    }

    if (dom.logForm) {
      dom.logForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const attendance = Array.from(dom.tlAttendanceList.querySelectorAll('.att-row')).map((row) => ({
          enrollment_id: row.dataset.enrollmentId || null,
          child_id: row.dataset.childId || null,
          user_id: row.dataset.userId || null,
          student_name: row.dataset.studentName || '',
          present: Boolean(row.querySelector('.att-present').checked),
          workbook_status: row.querySelector('.att-wb').value,
          note: row.querySelector('.att-note').value.trim(),
        }));
        const bookId = dom.tlBook ? dom.tlBook.value || null : null;
        const bookTitle = bookId ? getBookTitle(bookId) : null;
        const teacherId = state.isAdminPreview && dom.tlTeacher && dom.tlTeacher.value ? dom.tlTeacher.value : null;
        const langsCovered = dom.tlLangChecks.filter((cb) => cb.checked).map((cb) => cb.value);
        const syncProgress = dom.tlSyncProgress ? Boolean(dom.tlSyncProgress.checked) : true;

        dom.btnTlSubmit.disabled = true;
        dom.btnTlSubmit.textContent = 'Saving…';
        try {
          const saved = await AUTH.callTeacherRpc('teacher_log_session', {
            p_class_id: dom.tlClass && dom.tlClass.value ? dom.tlClass.value : null,
            p_session_date: dom.tlDate.value,
            p_duration_minutes: Number(dom.tlDuration.value || 90),
            p_book_id: bookId,
            p_book_title: bookTitle,
            p_attendance: attendance,
            p_lesson_notes: dom.tlNotes.value.trim() || null,
            p_teacher_id: teacherId,
            p_langs_covered: langsCovered.length ? langsCovered : ['en-GB', 'ms-MY', 'zh-CN'],
            p_sync_progress: syncProgress,
          });
          const syncedMsg =
            saved && Number(saved.synced_students || 0) > 0
              ? ` • Synced to ${Number(saved.synced_students)} student account(s)!`
              : '';
          showToast(`Session logged (${fmtRm(saved.computed_wage_rm)} est. wage)${syncedMsg}`);
          dom.tlNotes.value = '';
          await loadPortal();
          switchTab('earnings');
        } catch (err) {
          showToast((err && err.message) || 'Could not log session.', true);
        } finally {
          dom.btnTlSubmit.disabled = false;
          dom.btnTlSubmit.textContent = 'Submit Class & Attendance';
        }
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

    if (!AUTH.isSupabaseMode()) {
      dom.gateStatus.textContent = 'Supabase must be configured in config.js to use the Teacher Portal.';
      return;
    }

    let user = await AUTH.getSessionUser();
    if (!user && AUTH.hasPendingRedirect()) {
      await new Promise((r) => setTimeout(r, 500));
      user = await AUTH.getSessionUser();
    }

    if (!user) {
      dom.gateStatus.textContent = 'Sign in with your registered TigaTales™ teacher Google account.';
      dom.gateSignin.classList.remove('hidden');
      return;
    }

    const ok = await AUTH.checkIsTeacher();
    if (!ok) {
      dom.gateStatus.classList.add('hidden');
      dom.gateDenied.classList.remove('hidden');
      dom.gateDeniedDetail.textContent =
        `Signed in as ${user.email}, which is not registered as an active teacher in TigaTales™. ` +
        `Ask the founder to add your Gmail in Admin → Tuition & Teachers.`;
      return;
    }

    dom.gate.classList.add('hidden');
    dom.app.classList.remove('hidden');
    await loadCatalog();
    await loadPortal();
  }

  init();
})();
