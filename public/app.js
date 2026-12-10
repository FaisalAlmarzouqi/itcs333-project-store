// PROVIDED — shared frontend shell with graceful-degradation helper.
// Each module's page lives under public/<module>/.

'use strict';

// Show an error banner without crashing the page.
function showBanner(message) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;

  banner.textContent = message;
  banner.style.display = 'block';
}

function hideBanner() {
  const banner = document.getElementById('error-banner');
  if (banner) banner.style.display = 'none';
}

// Fetch wrapper with graceful handling of unavailable services.
async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(path, options);

    if (res.status === 503) {
      showBanner(
        'A service is temporarily unavailable (503). Some features may not work.'
      );
      return null;
    }

    return res;
  } catch (e) {
    showBanner(
      'A service is unreachable. Some features may not work.'
    );
    return null;
  }
}

// Escape HTML to prevent HTML injection.
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// Display navigation depending on authentication status.

function renderNavigation(user = null) {
  const nav = document.getElementById('nav');
  if (!nav) return;

  nav.replaceChildren();

  function addLink(text, href) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = text;
    link.className = 'auth-nav-link';
    link.style.marginRight = '10px';
    nav.appendChild(link);
  }

  if (!user) {
    addLink('Login / Register', '/auth/');
    return;
  }

  const welcome = document.createElement('span');
  welcome.textContent = `Welcome, ${user.username}`;
  welcome.style.marginRight = '15px';
  nav.appendChild(welcome);

  addLink('My Cart', '/cart/');
  addLink('My Orders / Checkout', '/orders/');
if (Number(user.is_admin) === 1) {
  addLink('Admin Dashboard', '/admin/');
}
  const logoutButton = document.createElement('button');
  logoutButton.type = 'button';
  logoutButton.className = 'auth-nav-link';
  logoutButton.textContent = 'Log Out';
  logoutButton.addEventListener('click', logout);

  nav.appendChild(logoutButton);
}


// Check whether the current visitor is logged in.
async function checkAuth() {
  const res = await apiFetch('/api/auth/me');

  if (!res) return;

  if (res.status === 401) {
    renderNavigation();
    return;
  }

  if (!res.ok) {
    showBanner('Unable to retrieve your account information.');
    renderNavigation();
    return;
  }

  const user = await res.json();

  renderNavigation(user);
}

// Log out the current user.
async function logout() {
  const res = await apiFetch('/api/auth/logout', {
    method: 'POST'
  });

  if (!res) return;

  if (!res.ok) {
    showBanner('Unable to sign out. Please try again.');
    return;
  }

  window.location.href = '/';
}

// Load products from the catalog API.
async function loadProducts() {
  const res = await apiFetch('/api/catalog/products');

  if (!res) return;

  if (!res.ok) {
    showBanner('Unable to load products.');
    return;
  }

  const body = await res.json();
  const list = document.getElementById('product-list');

  if (!list || !body.data) return;

  list.innerHTML = body.data.map((p) => `
    <div class="card">
      <h3>${escapeHtml(p.name)}</h3>
      <p>$${Number(p.price).toFixed(2)}</p>
    </div>
  `).join('');
}

// Initialize the homepage.
document.addEventListener('DOMContentLoaded', async () => {
  await checkAuth();
  await loadProducts();
});
