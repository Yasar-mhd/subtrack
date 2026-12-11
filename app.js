(() => {
  'use strict';

  const STORAGE_KEY = 'subtrack.v1';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const currencies = { USD: '$', INR: '₹', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$' };
  const currencyNames = { USD: 'USD', INR: 'INR', EUR: 'EUR', GBP: 'GBP', CAD: 'CAD', AUD: 'AUD' };
  const categoryColors = ['#c5ff55', '#31e7f1', '#9983ff', '#ff91d7', '#ffb764', '#6bd8a3', '#7ea6ff'];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const dateISO = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const parseISO = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
  const addMonthsClamped = (date, count) => { const d = new Date(date); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + count); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d; };
  const addCycle = (date, cycle) => {
    const d = new Date(date);
    if (cycle === 'weekly') { d.setDate(d.getDate() + 7); return d; }
    if (cycle === 'yearly') return addMonthsClamped(d, 12);
    return addMonthsClamped(d, cycle === 'quarterly' ? 3 : 1);
  };
  const nextDate = day => {
    const candidate = new Date(today.getFullYear(), today.getMonth(), Math.min(day, new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()));
    if (candidate >= today) return candidate;
    return new Date(today.getFullYear(), today.getMonth() + 1, Math.min(day, new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate()));
  };
  const seedData = () => {
    const records = [
      ['Figma', 15, 'monthly', 24, 'Design', 'F', 'figma'],
      ['Netflix', 22.99, 'monthly', 27, 'Entertainment', 'N', 'netflix'],
      ['Notion', 10, 'monthly', 1, 'Productivity', 'N', 'notion'],
      ['Spotify', 10.99, 'monthly', 6, 'Entertainment', 'S', 'spotify'],
      ['Adobe Creative Cloud', 59.99, 'monthly', 11, 'Design', 'A', 'adobe'],
      ['iCloud+', 2.99, 'monthly', 16, 'Cloud storage', 'i', 'icloud'],
      ['YouTube Premium', 13.99, 'monthly', 19, 'Entertainment', '▶', 'youtube'],
      ['Claude Pro', 20, 'monthly', 22, 'Productivity', 'C', 'claude']
    ];
    return records.map(([name, price, cycle, day, category, mark, logo], i) => ({ id: `sample-${i + 1}`, name, price, currency: 'USD', cycle, nextDate: dateISO(nextDate(day)), category, notes: '', status: 'active', mark, logo }));
  };
  const initial = { subscriptions: seedData(), preferredCurrency: 'USD', weekStart: 1, isDemo: true };
  let state;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    state = saved && Array.isArray(saved.subscriptions) ? { ...initial, ...saved } : initial;
  } catch { state = initial; }
  let currentRoute = 'overview';
  let calendarCursor = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedCalendarDate = null;
  let lastFocus = null;

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  const fmtMoney = (amount, currency = state.preferredCurrency, compact = false) => {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2, notation: compact ? 'compact' : 'standard' }).format(amount); }
    catch { return `${currencies[currency] || ''}${Number(amount).toFixed(2)}`; }
  };
  const fmtDate = (iso, options = { month: 'short', day: 'numeric' }) => parseISO(iso).toLocaleDateString(undefined, options);
  const fmtCycle = cycle => ({ monthly: '/ mo', yearly: '/ yr', weekly: '/ wk', quarterly: '/ qtr' })[cycle] || '';
  const monthlyEquivalent = sub => sub.price * ({ monthly: 1, yearly: 1 / 12, weekly: 52 / 12, quarterly: 1 / 3 }[sub.cycle] || 1);
  const byCurrency = subs => subs.reduce((acc, sub) => { const c = sub.currency || state.preferredCurrency; acc[c] = (acc[c] || 0) + monthlyEquivalent(sub); return acc; }, {});
  const groupedMoney = groups => {
    const entries = Object.entries(groups);
    if (!entries.length) return fmtMoney(0);
    if (entries.length === 1) return fmtMoney(entries[0][1], entries[0][0]);
    return entries.slice(0, 2).map(([c, amount]) => fmtMoney(amount, c)).join(' · ') + (entries.length > 2 ? ` +${entries.length - 2}` : '');
  };
  const activeSubs = () => state.subscriptions.filter(sub => sub.status === 'active');
  const iconFor = sub => `<span class="service-logo logo-${escapeAttr((sub.logo || 'other').toLowerCase())}" aria-hidden="true">${escapeHTML(sub.mark || sub.name.charAt(0).toUpperCase())}</span>`;
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const escapeAttr = value => escapeHTML(value).replace(/`/g, '&#96;');
  const toast = (message, error = false) => {
    const el = document.createElement('div'); el.className = `toast${error ? ' error' : ''}`; el.textContent = message; $('#toast-region').append(el); setTimeout(() => el.remove(), 3200);
  };
  const dueInDays = iso => Math.round((parseISO(iso) - today) / 86400000);
  const upcomingCharges = (subs, limit = 6) => subs.filter(s => s.status === 'active' && s.nextDate).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, limit);
  const refreshAfterCharge = (sub, from = today) => {
    let date = parseISO(sub.nextDate);
    let safety = 0;
    while (date < from && safety++ < 300) date = addCycle(date, sub.cycle);
    return dateISO(date);
  };
  const pageTitles = {
    overview: ['Recurring, <em>under control.</em>', 'A clearer view of every recurring charge.'],
    subscriptions: ['Your subscriptions.', 'Everything you’re subscribed to, in one place.'],
    calendar: ['Know what’s <em>coming up.</em>', 'A calendar view of your recurring charges.'],
    settings: ['Set your <em>own rhythm.</em>', 'Make Subtrack feel a little more like yours.']
  };
  const setRoute = route => {
    if (!pageTitles[route]) route = 'overview';
    currentRoute = route; location.hash = route;
    $('#page-title').innerHTML = pageTitles[route][0]; $('#page-subtitle').textContent = pageTitles[route][1];
    $('#overview-grid').classList.toggle('hidden', route !== 'overview');
    $('#subscriptions-section').classList.toggle('hidden', route !== 'overview');
    $('#subscriptions-view').classList.toggle('hidden', route !== 'subscriptions');
    $('#calendar-view').classList.toggle('hidden', route !== 'calendar');
    $('#settings-view').classList.toggle('hidden', route !== 'settings');
    $$('.nav-link').forEach(btn => btn.classList.toggle('active', btn.dataset.route === route));
    $('.main-nav').classList.remove('expanded'); $('.menu-toggle').setAttribute('aria-expanded', 'false');
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const stat = () => {
    const active = activeSubs(); const groups = byCurrency(active); const next = upcomingCharges(active, 1)[0];
    $('#monthly-total').textContent = groupedMoney(groups);
    $('#annual-total').textContent = groupedMoney(Object.fromEntries(Object.entries(groups).map(([c, v]) => [c, v * 12])));
    $('#monthly-total').style.fontSize = Object.keys(groups).length > 1 ? 'clamp(17px,2vw,24px)' : '';
    $('#annual-total').style.fontSize = Object.keys(groups).length > 1 ? 'clamp(17px,2vw,24px)' : '';
    $('#active-count').textContent = String(active.length).padStart(2, '0');
    if (next) { $('#next-charge-title').textContent = next.name; const days = dueInDays(next.nextDate); $('#next-charge-note').textContent = `${fmtDate(next.nextDate, { weekday: 'short', month: 'short', day: 'numeric' })} · ${days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `In ${days} days`}`; }
    else { $('#next-charge-title').textContent = 'Nothing due'; $('#next-charge-note').textContent = 'Add a subscription to get started'; }
    const list = upcomingCharges(active, 5);
    $('#upcoming-list').innerHTML = list.length ? list.map((sub, i) => `<div class="upcoming-item">${`<span class="timeline"><i style="background:${categoryColors[i % categoryColors.length]}"></i></span>`}${iconFor(sub)}<div class="upcoming-meta"><div class="upcoming-date">${escapeHTML(fmtDate(sub.nextDate))} · ${dueInDays(sub.nextDate) === 0 ? 'today' : `in ${dueInDays(sub.nextDate)}d`}</div><div class="upcoming-name">${escapeHTML(sub.name)}</div></div><div class="upcoming-amount">${fmtMoney(sub.price, sub.currency)}</div></div>`).join('') : emptyMarkup('No renewals on the horizon', 'Add a subscription and its next charge will appear here.');
    const visible = state.subscriptions.slice().sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5);
    $('#subscription-preview').innerHTML = visible.length ? visible.map((sub, i) => subscriptionRow(sub, i)).join('') : emptyMarkup('Your lineup is clear', 'Add a subscription to see your recurring costs here.', true);
    $('#list-count').textContent = String(state.subscriptions.length).padStart(2, '0');
    $('#demo-notice').classList.toggle('visible', !!state.isDemo);
    $('#footer-total').textContent = `${active.length} ACTIVE ${active.length === 1 ? 'PLAN' : 'PLANS'}`;
    renderChart(); renderFullList(); renderCalendar(); syncSettings();
  };
  const emptyMarkup = (title, detail, add = false) => `<div class="empty-state"><div class="empty-orbit">✳</div><h3>${title}</h3><p>${detail}</p>${add ? '<button class="button button-primary add-trigger">＋ Add your first subscription</button>' : ''}</div>`;
  const subscriptionRow = (sub, index = 0) => `<div class="subscription-row" style="animation-delay:${Math.min(index, 8) * 35}ms" data-id="${escapeAttr(sub.id)}"><div class="service-cell">${iconFor(sub)}<div style="min-width:0"><div class="service-name">${escapeHTML(sub.name)}</div><div class="service-subtitle">${escapeHTML(sub.notes || sub.category)}</div></div></div><div class="row-data row-price">${fmtMoney(sub.price, sub.currency)}<small>${fmtCycle(sub.cycle)}</small></div><div class="row-data row-category">${escapeHTML(sub.category)}</div><div class="row-data row-date">${fmtDate(sub.nextDate, { month: 'short', day: 'numeric', year: 'numeric' })}<small>Next charge</small></div><span class="status-pill ${sub.status === 'paused' ? 'paused' : ''}"><i></i>${sub.status === 'paused' ? 'Paused' : 'Active'}</span><div class="row-actions"><button class="icon-button edit-sub" aria-label="Edit ${escapeAttr(sub.name)}" title="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button class="icon-button toggle-sub" aria-label="${sub.status === 'paused' ? 'Resume' : 'Pause'} ${escapeAttr(sub.name)}" title="${sub.status === 'paused' ? 'Resume' : 'Pause'}">${sub.status === 'paused' ? '▶' : 'Ⅱ'}</button><button class="icon-button delete-sub" aria-label="Delete ${escapeAttr(sub.name)}" title="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></div></div>`;
  const renderFullList = () => {
    const categories = [...new Set(state.subscriptions.map(s => s.category))].sort();
    const categorySelect = $('#category-filter'); const selected = categorySelect.value;
    categorySelect.innerHTML = '<option value="all">All categories</option>' + categories.map(c => `<option value="${escapeAttr(c)}">${escapeHTML(c)}</option>`).join('');
    if (categories.includes(selected)) categorySelect.value = selected;
    const q = ($('#search-input')?.value || '').trim().toLowerCase();
    const status = $('#status-filter')?.value || 'all'; const category = categorySelect.value;
    const subs = state.subscriptions.filter(s => (!q || `${s.name} ${s.category} ${s.notes}`.toLowerCase().includes(q)) && (status === 'all' || status === s.status) && (category === 'all' || category === s.category)).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    $('#all-subscriptions').innerHTML = subs.length ? subs.map(subscriptionRow).join('') : emptyMarkup(state.subscriptions.length ? 'No matches this time' : 'Nothing recurring yet', state.subscriptions.length ? 'Try another search or loosen your filters.' : 'Add a subscription and keep every renewal in view.', !state.subscriptions.length);
  };
  const renderChart = () => {
    const active = activeSubs(); const baseMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const months = Array.from({ length: 6 }, (_, i) => new Date(baseMonth.getFullYear(), baseMonth.getMonth() + i, 1));
    const allGroups = byCurrency(active); const chartCurrency = Object.hasOwn(allGroups, state.preferredCurrency) ? state.preferredCurrency : Object.keys(allGroups)[0] || state.preferredCurrency;
    const values = months.map(month => {
      let total = 0;
      active.filter(s => s.currency === chartCurrency).forEach(sub => {
        let charge = parseISO(refreshAfterCharge(sub)); let safety = 0;
        while ((charge.getFullYear() < month.getFullYear() || (charge.getFullYear() === month.getFullYear() && charge.getMonth() < month.getMonth())) && safety++ < 40) charge = addCycle(charge, sub.cycle);
        const monthStart = new Date(month.getFullYear(), month.getMonth(), 1); const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
        while (charge <= monthEnd && safety++ < 80) { if (charge >= monthStart) total += sub.price; charge = addCycle(charge, sub.cycle); }
      });
      return total;
    });
    const max = Math.max(...values, 1); const min = Math.min(0, ...values); const range = max - min || 1;
    const w = 740, h = 176, left = 47, right = 10, top = 13, bottom = 28;
    const x = i => left + i * (w - left - right) / 5; const y = n => top + (max - n) / range * (h - top - bottom);
    const coords = values.map((v, i) => [x(i), y(v)]);
    const path = coords.map(([px, py], i) => `${i ? 'L' : 'M'} ${px} ${py}`).join(' ');
    const area = `${path} L ${x(5)} ${h - bottom} L ${left} ${h - bottom} Z`;
    const ticks = Array.from({ length: 4 }, (_, i) => max * (1 - i / 3));
    const grid = ticks.map(v => `<line x1="${left}" y1="${y(v)}" x2="${w - right}" y2="${y(v)}" stroke="rgba(166,184,240,.12)"/><text x="0" y="${y(v) + 3}" fill="#8996bb" font-size="9" font-family="DM Mono,monospace">${escapeHTML(fmtMoney(v, chartCurrency, true))}</text>`).join('');
    const labels = months.map((m, i) => `<text x="${x(i)}" y="${h - 7}" text-anchor="middle" fill="#96a4ca" font-size="9" font-family="DM Mono,monospace">${m.toLocaleDateString(undefined, { month: 'short' })}</text>`).join('');
    const dots = coords.map(([px, py], i) => `<circle cx="${px}" cy="${py}" r="${i === 0 ? 4 : 3}" fill="${i === 0 ? '#c5ff55' : '#31e7f1'}" stroke="#11183c" stroke-width="2"><title>${escapeHTML(months[i].toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}: ${escapeHTML(fmtMoney(values[i], chartCurrency))}</title></circle>`).join('');
    $('#spending-chart').innerHTML = active.length ? `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#31e7f1" stop-opacity=".27"/><stop offset="1" stop-color="#31e7f1" stop-opacity="0"/></linearGradient><linearGradient id="chartLine"><stop stop-color="#c5ff55"/><stop offset=".4" stop-color="#31e7f1"/><stop offset="1" stop-color="#9983ff"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#chartFill)"/><path d="${path}" fill="none" stroke="url(#chartLine)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>` : '<div class="chart-empty">Your forecast will appear when you add a subscription.</div>';
    $('#chart-value').textContent = fmtMoney(values[0], chartCurrency);
    $('#chart-change').textContent = `${currencyNames[chartCurrency]} forecast`;
  };
  const renderCalendar = () => {
    if (!$('#calendar-grid')) return;
    const year = calendarCursor.getFullYear(), month = calendarCursor.getMonth();
    $('#calendar-month').textContent = calendarCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const startOffset = (new Date(year, month, 1).getDay() - state.weekStart + 7) % 7;
    const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, state.weekStart + i).toLocaleDateString(undefined, { weekday: 'short' }));
    const start = new Date(year, month, 1 - startOffset); const cells = [];
    names.forEach(name => cells.push(`<div class="weekday">${escapeHTML(name.slice(0, 2).toUpperCase())}</div>`));
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i); const iso = dateISO(d);
      const charges = state.subscriptions.filter(s => s.status === 'active' && dueOnDate(s, d));
      const cls = ['day-cell', d.getMonth() !== month ? 'muted' : '', iso === dateISO(today) ? 'today' : '', selectedCalendarDate === iso ? 'selected' : ''].filter(Boolean).join(' ');
      cells.push(`<button class="${cls}" data-calendar-date="${iso}" aria-label="${escapeAttr(d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}${charges.length ? `, ${charges.length} charges` : ''}"><span class="day-number">${d.getDate()}</span><span class="day-dots">${charges.slice(0, 3).map((_, idx) => `<i style="background:${categoryColors[idx % categoryColors.length]}"></i>`).join('')}</span></button>`);
    }
    $('#calendar-grid').innerHTML = cells.join('');
    const monthSubs = state.subscriptions.filter(s => s.status === 'active' && parseISO(s.nextDate).getMonth() === month && parseISO(s.nextDate).getFullYear() === year).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    $('#calendar-agenda-list').innerHTML = monthSubs.length ? monthSubs.map(s => `<div class="agenda-item"><div><strong>${escapeHTML(s.name)}</strong><small>${fmtDate(s.nextDate, { weekday: 'short', month: 'short', day: 'numeric' })} · ${escapeHTML(s.category)}</small></div><b>${fmtMoney(s.price, s.currency)}</b></div>`).join('') : '<div class="empty-state" style="padding:30px 8px;border:0"><div class="empty-orbit">✳</div><h3>A little breathing room</h3><p>No scheduled charges in this month.</p></div>';
  };
  const dueOnDate = (sub, date) => {
    let charge = parseISO(refreshAfterCharge(sub)); let safety = 0;
    while (charge < date && safety++ < 120) charge = addCycle(charge, sub.cycle);
    return dateISO(charge) === dateISO(date);
  };
  const syncSettings = () => {
    $('#currency-setting').value = state.preferredCurrency;
    $('#week-setting').value = String(state.weekStart);
    $('#service-currency').value = state.preferredCurrency;
    $('#form-currency').textContent = currencies[$('#service-currency').value] || '';
  };
  const render = () => {
    stat();
    $('#today-label').textContent = today.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const openModal = sub => {
    lastFocus = document.activeElement;
    $('#subscription-form').reset(); $('#subscription-id').value = sub?.id || '';
    $('#modal-title').textContent = sub ? 'Edit subscription' : 'New subscription';
    $('.modal-head .section-kicker').textContent = sub ? 'REFINE YOUR LINEUP' : 'ADD TO YOUR LINEUP';
    $('#save-subscription').innerHTML = sub ? 'Save changes <span>↗</span>' : 'Save subscription <span>↗</span>';
    $('#service-date').value = sub?.nextDate || dateISO(nextDate(today.getDate()));
    $('#service-currency').value = sub?.currency || state.preferredCurrency;
    if (sub) { $('#service-name').value = sub.name; $('#service-price').value = sub.price; $('#service-cycle').value = sub.cycle; $('#service-category').value = sub.category; $('#service-notes').value = sub.notes || ''; }
    syncSettings(); $('#service-name').focus();
    const backdrop = $('#modal-backdrop'); backdrop.classList.add('open'); backdrop.setAttribute('aria-hidden', 'false'); requestAnimationFrame(() => backdrop.classList.add('visible'));
  };
  const closeModal = () => { const backdrop = $('#modal-backdrop'); backdrop.classList.remove('visible'); backdrop.setAttribute('aria-hidden', 'true'); setTimeout(() => backdrop.classList.remove('open'), 240); lastFocus?.focus?.(); };
  const logoInfo = name => {
    const n = name.toLowerCase();
    for (const [fragment, mark, logo] of [['netflix','N','netflix'],['figma','F','figma'],['spotify','S','spotify'],['notion','N','notion'],['adobe','A','adobe'],['icloud','i','icloud'],['youtube','▶','youtube'],['claude','C','claude']]) if (n.includes(fragment)) return { mark, logo };
    return { mark: name.slice(0, 1).toUpperCase(), logo: 'other' };
  };
  const submitForm = event => {
    event.preventDefault();
    const id = $('#subscription-id').value; const old = state.subscriptions.find(s => s.id === id);
    const name = $('#service-name').value.trim(); const price = Number($('#service-price').value); const next = $('#service-date').value;
    if (!name || !Number.isFinite(price) || price <= 0 || !next || Number.isNaN(parseISO(next).getTime())) { toast('Check the name, price, and next charge date.', true); return; }
    const logo = old?.logo && old.name.toLowerCase() === name.toLowerCase() ? { mark: old.mark, logo: old.logo } : logoInfo(name);
    const sub = { id: id || crypto.randomUUID(), name, price, currency: $('#service-currency').value, cycle: $('#service-cycle').value, nextDate: next, category: $('#service-category').value, notes: $('#service-notes').value.trim(), status: old?.status || 'active', ...logo };
    if (old) state.subscriptions = state.subscriptions.map(s => s.id === id ? sub : s); else state.subscriptions.push(sub);
    state.isDemo = false; save(); closeModal(); render(); toast(old ? 'Subscription updated.' : `${name} added to your lineup.`);
  };
  const handleRowAction = event => {
    const row = event.target.closest('.subscription-row'); if (!row) return;
    const sub = state.subscriptions.find(s => s.id === row.dataset.id); if (!sub) return;
    if (event.target.closest('.edit-sub')) { openModal(sub); return; }
    if (event.target.closest('.toggle-sub')) { sub.status = sub.status === 'active' ? 'paused' : 'active'; save(); render(); toast(`${sub.name} ${sub.status === 'paused' ? 'paused' : 'resumed'}.`); return; }
    if (event.target.closest('.delete-sub')) { if (confirm(`Delete ${sub.name} from Subtrack? This removes it from your saved list.`)) { state.subscriptions = state.subscriptions.filter(s => s.id !== sub.id); state.isDemo = false; save(); render(); toast(`${sub.name} removed.`); } }
  };
  const clearDemo = () => {
    if (!state.isDemo || !confirm('Clear the sample subscriptions? This leaves your Subtrack list empty.')) return;
    state = { ...state, subscriptions: [], isDemo: false }; save(); render(); toast('Sample data cleared.');
  };
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), subscriptions: state.subscriptions }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'subtrack-subscriptions.json'; a.click(); URL.revokeObjectURL(url); toast('Your data export is ready.');
  };
  const bindEvents = () => {
    document.addEventListener('click', event => {
      const routeBtn = event.target.closest('[data-route]'); if (routeBtn) { setRoute(routeBtn.dataset.route); return; }
      if (event.target.closest('.add-trigger')) { openModal(); return; }
      if (event.target.closest('.modal-close')) { closeModal(); return; }
      if (event.target === $('#modal-backdrop')) { closeModal(); return; }
      if (event.target.closest('#clear-demo')) { clearDemo(); return; }
      if (event.target.closest('#restore-demo')) { if (confirm('Restore the original sample subscriptions? This replaces your current list.')) { state = { ...state, subscriptions: seedData(), isDemo: true }; save(); render(); toast('Sample subscriptions restored.'); } return; }
      if (event.target.closest('#export-data')) { exportData(); return; }
      if (event.target.closest('.menu-toggle')) { const expanded = $('.main-nav').classList.toggle('expanded'); $('.menu-toggle').setAttribute('aria-expanded', String(expanded)); return; }
      if (event.target.closest('#prev-month')) { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1); renderCalendar(); return; }
      if (event.target.closest('#next-month')) { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1); renderCalendar(); return; }
      const dateBtn = event.target.closest('[data-calendar-date]'); if (dateBtn) { selectedCalendarDate = dateBtn.dataset.calendarDate; renderCalendar(); return; }
      if (event.target.closest('#back-to-top')) { window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    document.addEventListener('click', handleRowAction);
    $('#subscription-form').addEventListener('submit', submitForm);
    $('#service-currency').addEventListener('change', () => { $('#form-currency').textContent = currencies[$('#service-currency').value] || ''; });
    $('#search-input').addEventListener('input', renderFullList); $('#status-filter').addEventListener('change', renderFullList); $('#category-filter').addEventListener('change', renderFullList);
    $('#currency-setting').addEventListener('change', event => { state.preferredCurrency = event.target.value; save(); render(); toast(`New subscriptions will default to ${event.target.value}.`); });
    $('#week-setting').addEventListener('change', event => { state.weekStart = Number(event.target.value); save(); renderCalendar(); });
    $('#modal-backdrop').addEventListener('keydown', event => {
      if (event.key === 'Escape') { closeModal(); return; }
      if (event.key !== 'Tab') return;
      const focusables = $$('button:not([disabled]),input:not([disabled]),select:not([disabled])', $('#modal-backdrop')).filter(el => el.offsetParent !== null);
      if (!focusables.length) return; const first = focusables[0], last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    window.addEventListener('hashchange', () => { const route = location.hash.slice(1); if (pageTitles[route] && route !== currentRoute) setRoute(route); });
  };

  bindEvents();
  const hashRoute = location.hash.slice(1);
  if (pageTitles[hashRoute]) currentRoute = hashRoute;
  $$('.nav-link').forEach(btn => btn.classList.toggle('active', btn.dataset.route === currentRoute));
  $('#page-title').innerHTML = pageTitles[currentRoute][0]; $('#page-subtitle').textContent = pageTitles[currentRoute][1];
  if (currentRoute !== 'overview') {
    $('#overview-grid').classList.add('hidden'); $('#subscriptions-section').classList.add('hidden');
    $(`#${currentRoute}-view`).classList.remove('hidden');
  }
  render();
})();
