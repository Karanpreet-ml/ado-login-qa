'use strict';
document.querySelector('#logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/logout', {method: 'POST'});
    if (!response.ok) throw new Error('Logout failed.');
    window.location.assign('/');
  } catch {
    document.querySelector('#logout-error').textContent = 'Unable to log out. Please retry.';
  }
});
