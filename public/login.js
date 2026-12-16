'use strict';
const form = document.querySelector('#login-form');
const email = document.querySelector('#email');
const password = document.querySelector('#password');
const button = form.querySelector('button');
const alertBox = document.querySelector('#login-error');

function fieldError(field, message = '') {
  document.querySelector('#' + field.id + '-error').textContent = message;
  field.setAttribute('aria-invalid', String(Boolean(message)));
}
function showAlert(message = '') {
  alertBox.textContent = message;
  alertBox.hidden = !message;
}
function locked() {
  showAlert('Account locked after 5 failed login attempts.');
  button.disabled = true;
}
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  fieldError(email);
  fieldError(password);
  showAlert();
  button.disabled = true;
  let keepDisabled = false;
  try {
    const response = await fetch('/api/login', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({email: email.value, password: password.value})
    });
    const result = await response.json();
    if (response.ok) {
      keepDisabled = true;
      window.location.assign('/dashboard');
    } else if (result.errors) {
      fieldError(email, result.errors.email);
      fieldError(password, result.errors.password);
      (result.errors.email ? email : password).focus();
    } else if (result.locked) {
      keepDisabled = true;
      locked();
    } else showAlert(result.message || 'Unable to sign in.');
  } catch {
    showAlert('Unable to connect. Please try again.');
  } finally {
    if (!keepDisabled) button.disabled = false;
  }
});
fetch('/api/session').then(r => r.json()).then(state => {
  if (state.locked) locked();
}).catch(() => {});
