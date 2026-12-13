// saves everything locally using localStorage.setItem(storageKey, JSON.stringify(next))
// storageKey is 'trialgrave.v1.personal'
//localStorage stores strings
//Whenever an entry is added, edited, canceled, charged, or deleted in app.js, it passes
// the updated entries array through save(next), which stringifies the whole array as JSON
//and stores it in localStorage under trialgrave.v1.personal
'use strict';
const byId = id => document.getElementById(id);
const money = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const prettyDate = value => new Date(value + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const cycleName = value => value === 'monthly' ? 'Monthly' : 'Annual';

const storageKey = 'trialgrave.v1.personal';
let entries = [];
let editId = null;
let noticeTimer;
let pendingAction;
let storageOK = true;

function load() {
  try {
    const raw = localStorage.getItem(storageKey);
    entries = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(entries)) throw new Error('Invalid ledger');
    storageOK = true;
    byId('problem').hidden = true;
  } catch {
    entries = [];
    storageOK = false;
    problem('This diary could not be opened. Check browser storage permissions and reload. Changes are paused to protect saved entries.');
  }
}
function problem(message) { byId('problem').textContent = message; byId('problem').hidden = false; }
function save(next) {
  if (!storageOK) return false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    entries = next;
    byId('problem').hidden = true;
    return true;
  } catch {
    problem('Saving failed. Try again. Your last saved diary is still in place.');
    return false;
  }
}
function update(entry) { return save(entries.map(old => old.id === entry.id ? entry : old)); }
function announce(message) {
  byId('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 3500);
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function statusOf(e) {
  if (e.canceled) return ['Canceled', ''];
  const days = Ledger.daysUntil(e.due);
  if (days < 0) return ['Past due · review', 'late'];
  if (days === 0) return [e.kind === 'trial' ? 'Trial ends today' : 'Due today', 'late'];
  if (days <= 7) {
    const when = days === 1 ? 'tomorrow' : 'in ' + days + ' days';
    return [(e.kind === 'trial' ? 'Trial ends ' : 'Renews ') + when, 'warn'];
  }
  return [e.kind === 'trial' ? 'Free trial' : 'Active paid', ''];
}

function actionButton(label, handler) {
  const button = element('button', label);
  button.type = 'button';
  button.onclick = handler;
  return button;
}
function ask(title, message, label, handler) {
  pendingAction = handler;
  byId('dialogHeading').textContent = title;
  byId('dialogBody').textContent = message;
  byId('confirmAction').textContent = label;
  byId('confirmDialog').returnValue = '';
  byId('confirmDialog').showModal();
}
byId('confirmDialog').addEventListener('close', () => {
  if (byId('confirmDialog').returnValue === 'confirm' && pendingAction) pendingAction();
  pendingAction = null;
});
function cancelPlan(e) {
  const today = Ledger.dateKey();
  const avoided = e.due > today ? e.cents : 0;
  const detail = avoided ? 'The next charge avoided is ' + money(avoided) + '.' :
    'The listed charge is due today or has passed, so this entry will record $0.00 avoided.';
  ask('Mark ' + e.name + ' as canceled?', 'Confirm you already canceled with the provider. ' + detail, 'Log cancellation', () => {
    if (update({ ...e, canceled: today, avoided })) { render(); announce('Cancellation saved in the Archive.'); }
  });
}
function recordCharge(e) {
  const due = Ledger.nextDate(e);
  ask('Record a charge?', 'Confirm the provider charged ' + money(e.cents) + ' for ' + e.name +
    '. This marks it as paid and moves the next renewal to ' + prettyDate(due) + '.', 'Record charge', () => {
    if (update({ ...e, kind: 'paid', due })) { render(); announce('Next renewal updated.'); }
  });
}
function removePlan(e) {
  ask('Delete ' + e.name + '?', 'This permanently removes the entry and any savings recorded for it.', 'Delete entry', () => {
    if (save(entries.filter(item => item.id !== e.id))) { route(); announce('Entry deleted.'); }
  });
}

function row(e) {
    const container = element('article', undefined, 'row');
  
    const name = element('div', e.name, 'service');
    const meta = e.canceled
      ? 'Canceled ' + prettyDate(e.canceled)
      : cycleName(e.cycle) + ' · ' + prettyDate(e.due);
    name.append(element('span', meta, 'sub'));
  
    const state = element('div');
    const [label, tone] = statusOf(e);
    state.append(element('span', label, 'pill ' + tone));
  
    const price = element('div', money(e.canceled ? e.avoided : e.cents), 'service');
    if (e.canceled) price.append(element('small', 'Saved', 'sub'));
  
    const actions = element('div', undefined, 'actions');
    if (!e.canceled) {
      const link = element('a', 'Edit');
      link.href = '#edit/' + e.id;
      actions.append(link, actionButton('Cancel', () => cancelPlan(e)));
    }
    actions.append(actionButton('Delete', () => removePlan(e)));
  
    container.append(name, state, price, actions);
    return container;
  }
function currentSubscriptionItem(entry) {
  const item = element('li');
  const price = money(entry.cents);
  const cycle = entry.cycle === 'annual' ? 'year' : 'month';
  const detail = entry.kind === 'trial'
    ? 'Free trial · First charge ' + price + ' on ' + prettyDate(entry.due)
    : price + ' per ' + cycle + ' · Renewal ' + prettyDate(entry.due);
  item.append(element('strong', entry.name), element('small', detail, 'sub'));
  return item;
}
function empty(message, button) {
  const box = element('div', undefined, 'empty');
  box.append(element('p', message));
  if (button) box.append(button);
  return box;
}
function resetFilters() { byId('search').value = ''; byId('status').value = 'open'; byId('frequency').value = 'all'; }
function render() {
  const today = Ledger.dateKey();
  const sorted = [...entries].sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  const current = sorted.filter(entry => !entry.canceled);
  byId('currentSubscriptions').replaceChildren(...current.map(currentSubscriptionItem));
  byId('currentEmpty').hidden = current.length > 0;
  const next = current.find(entry => entry.due >= today);
  const totals = Ledger.totals(entries);
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  for (const label of document.querySelectorAll('.dateline')) label.textContent = dateLabel;
  byId('nextName').textContent = next ? next.name : 'Nothing scheduled';
  byId('nextDetail').textContent = next ? [prettyDate(next.due), money(next.cents), statusOf(next)[0]].join(' · ') : 'No upcoming charges on your list.';
  byId('monthly').textContent = money(totals.monthly);
  byId('annual').textContent = money(totals.annual);
  byId('saved').textContent = money(totals.saved);
  const visible = sorted.filter(e => Ledger.matches(e, byId('search').value, byId('status').value, byId('frequency').value, today));
  byId('count').textContent = visible.length + (visible.length === 1 ? ' entry' : ' entries');
  const records = byId('records');
  records.replaceChildren(...visible.map(row));
  if (entries.length && !visible.length) {
    records.append(empty('No matching subscriptions.', actionButton('Show all entries', () => {
      resetFilters(); byId('status').value = 'all'; render();
    })));
  }
  const canceled = sorted.filter(e => e.canceled).sort((a, b) => b.canceled.localeCompare(a.canceled));
  byId('archiveCount').textContent = canceled.length + ' canceled';
  byId('log').replaceChildren(...canceled.map(row));
  if (!canceled.length) byId('log').append(empty('If a plan is canceled, its cancellation date and savings will appear here.'));
}
function formLabels() {
  const trial = byId('kind').value === 'trial';
  byId('dueLabel').textContent = trial ? 'Trial end / first charge date' : 'Next renewal date';
  byId('amountLabel').textContent = trial ? 'First charge after trial (USD)' : 'Charge per cycle (USD)';
}
function route() {
  let path = location.hash.slice(1) || 'dashboard';
  if (path === 'graveyard') path = 'archive';
  if (path === 'main') path = 'dashboard';
  const [view, id] = path.split('/');
  const editing = view === 'edit' && entries.find(e => e.id === id && !e.canceled);
  if ((!['dashboard', 'archive', 'add'].includes(view) && !editing)) {
    location.replace('#dashboard'); return;
  }
  editId = editing ? id : null;
  const firstEntry = view === 'dashboard' && entries.length === 0 && storageOK;
  const screen = firstEntry || view === 'add' || editing ? 'editor' : view;
  for (const name of ['dashboard', 'editor', 'archive']) byId(name).hidden = name !== screen;
  for (const [link, target] of [['dashLink','dashboard'], ['archiveLink','archive']]) {
    if (target === (screen === 'editor' ? 'dashboard' : screen)) byId(link).setAttribute('aria-current','page'); else byId(link).removeAttribute('aria-current');
  }
  if (screen === 'editor') {
    byId('entryForm').reset(); byId('service').setCustomValidity('');
    byId('discard').hidden = firstEntry;
    byId('formHeading').textContent = firstEntry ? 'My first entry' : editing ? 'Edit entry' : 'New entry';
    byId('due').value = editing ? editing.due : Ledger.dateKey();
    if (editing) {
      byId('service').value = editing.name; byId('kind').value = editing.kind;
      byId('cycle').value = editing.cycle; byId('cost').value = (editing.cents / 100).toFixed(2);
    }
    formLabels();
  }
  document.title = 'Subscription Diaries · ' + (screen === 'editor' ? byId('formHeading').textContent : screen === 'dashboard' ? 'My Diary' : 'Archive');
  render();
  byId('main').focus({preventScroll:true});
}
byId('entryForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = byId('service').value.trim();
  if (!name) { byId('service').setCustomValidity('Enter a service name.'); byId('service').reportValidity(); return; }
  const old = entries.find(e => e.id === editId);
  const due = byId('due').value;
  const entry = { id: editId || Ledger.newId(), name, kind: byId('kind').value, cycle: byId('cycle').value,
    cents: Math.round(byId('cost').valueAsNumber * 100), due,
    anchor: old && old.due === due ? old.anchor : Number(due.slice(-2)) };
  if (old ? update(entry) : save([...entries, entry])) {
    resetFilters();
    if (location.hash === '#dashboard') route();
    else location.hash = 'dashboard';
    announce('Subscription saved.');
  }
});
byId('service').oninput = () => byId('service').setCustomValidity('');
byId('kind').onchange = formLabels;
for (const id of ['status', 'frequency', 'search']) byId(id).addEventListener('input', render);
window.addEventListener('hashchange', route);
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  if (byId('confirmDialog').open) byId('confirmDialog').close('back');
  load();
  if (editId) { route(); announce('Diary updated in another tab. The form has been refreshed.'); }
  else if (location.hash === '#add') render();
  else route();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
load(); route();