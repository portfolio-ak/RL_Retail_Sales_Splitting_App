/**
 * client/js/reports.js: REPORTS PAGE
 * ----------------------------------------------------------------------------
 * PSEUDOCODE
 *   set date boxes to the 1st of this month → today
 *   run():
 *     fetch commission report + helper report for the range (in parallel)
 *     IF server says 403 → hide tables, show "manager code required"
 *     fill each table (all values escaped) or show "No sales in this range"
 *   run() on page load and whenever the form is submitted
 * ----------------------------------------------------------------------------
 */
(function () {
  'use strict';
  const { money, esc, wireSignOut } = window.Utils;
  const $ = (id) => document.getElementById(id);

  wireSignOut();

  // Local date as YYYY-MM-DD (toISOString alone would use UTC and can be off by a day).
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const now = new Date();
  $('from').value = iso(new Date(now.getFullYear(), now.getMonth(), 1));
  $('to').value = iso(now);

  const empty = (cols) => `<tr><td colspan="${cols}" class="text-body-secondary">No sales in this range</td></tr>`;

  async function run(e) {
    if (e) e.preventDefault();
    $('errBox').classList.add('d-none');
    try {
      const [comm, help] = await Promise.all([
        window.Api.commissionReport($('from').value, $('to').value),
        window.Api.helperReport($('from').value, $('to').value),
      ]);

      $('commRows').innerHTML = comm.length ? comm.map((r) => `<tr>
          <td>${esc(r.associateName)}</td>
          <td class="text-end">${Number(r.itemCount)}</td>
          <td class="text-end">${money(Number(r.salesCents))}</td>
          <td class="text-end fw-semibold">${money(Number(r.commissionCents))}</td></tr>`).join('') : empty(4);

      $('helpRows').innerHTML = help.length ? help.map((r) => `<tr>
          <td>${esc(r.associateName)}</td>
          <td class="text-end">${Number(r.assists)}</td>
          <td class="text-end">${money(Number(r.assistedSalesCents))}</td></tr>`).join('') : empty(3);
    } catch (err) {
      if (err.status === 403) {
        $('reportBody').classList.add('d-none');
        $('needManager').classList.remove('d-none');
        return;
      }
      $('errBox').textContent = err.message;
      $('errBox').classList.remove('d-none');
    }
  }

  $('rangeForm').addEventListener('submit', run);
  run();
})();
