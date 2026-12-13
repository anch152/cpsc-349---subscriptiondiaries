// Calendar dates are stored as YYYY-MM-DD. Use local dates for "today"
//handles ID generation, date formatting/math, spending totals, and filter matching

const Ledger = (() => {
    function newId() {
      if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('');
    }
  
    function dateKey(date = new Date()) {
      const pad = value => String(value).padStart(2, '0');
      return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
    }
  //formats a local Date into a YYYY-MM-DD string
    function daysUntil(due, today = dateKey()) {
      return (Date.parse(due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000;
    }
  
    function nextDate(entry) {
      const date = new Date(entry.due + 'T12:00:00');
      const month = date.getMonth() + (entry.cycle === 'annual' ? 12 : 1);
      const lastDay = new Date(date.getFullYear(), month + 1, 0, 12);
      lastDay.setDate(Math.min(entry.anchor, lastDay.getDate()));
      return dateKey(lastDay);
    }
  
    function totals(entries) {
      const annual = entries.filter(e => !e.canceled && e.kind === 'paid')
        .reduce((sum, e) => sum + e.cents * (e.cycle === 'monthly' ? 12 : 1), 0);
      const saved = entries.reduce((sum, e) => sum + (e.avoided || 0), 0);
      return { annual, monthly: Math.round(annual / 12), saved };
    }
  
    function matches(e, query, status, cycle, today = dateKey()) {
      if (!e.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
      if (cycle !== 'all' && e.cycle !== cycle) return false;
      if (status === 'all') return true;
      if (status === 'canceled') return Boolean(e.canceled);
      if (e.canceled) return false;
      if (status === 'soon') return e.kind === 'trial' && daysUntil(e.due, today) >= 0 && daysUntil(e.due, today) <= 7;
      return status === 'open' || status === e.kind;
    }
  
    return { newId, dateKey, daysUntil, nextDate, totals, matches };
  })();