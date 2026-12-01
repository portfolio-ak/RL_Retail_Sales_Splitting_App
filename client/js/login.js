/**
 * client/js/login.js: SIGN-IN PAGE
 * ----------------------------------------------------------------------------
 * PSEUDOCODE
 *   on submit:
 *     code = text in the box
 *     IF empty → show "Enter the access code"
 *     disable button, send code to /api/auth/login
 *     IF accepted → go to ?next= page (only if it's a page on this site) or "/"
 *     ELSE        → show the server's message, clear the box, re-enable button
 * ----------------------------------------------------------------------------
 */
(function () {
  'use strict';
  const { safeNext } = window.Utils;

  const form = document.getElementById('loginForm');
  const input = document.getElementById('code');
  const errBox = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');

  const showError = (msg) => { errBox.textContent = msg; errBox.classList.remove('d-none'); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('d-none');
    const code = input.value.trim();
    if (!code) return showError('Enter the access code.');

    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      await window.Api.login(code);
      const next = new URLSearchParams(window.location.search).get('next');
      window.location.href = safeNext(next);
    } catch (err) {
      showError(err.message);
      input.value = '';
      input.focus();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign in';
    }
  });
})();
