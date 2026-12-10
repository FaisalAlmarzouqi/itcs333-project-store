
'use strict';

function setOrdersMessage(message) {
  const el = document.getElementById('orders-message');
  if (el) el.textContent = message || '';
}

function setOrdersStatus(message) {
  const el = document.getElementById('orders-status');
  if (el) el.textContent = message || '';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

async function loadOrders() {
  setOrdersMessage('');
  setOrdersStatus('Loading orders...');

  const container = document.getElementById('orders-list');
  if (!container) return;

  const res = await apiFetch('/api/orders');
  if (!res) return;

  const body = await res.json();

  if (res.status === 401) {
    container.innerHTML = '';
    setOrdersStatus('Please log in to view your orders.');
    return;
  }

  if (!res.ok) {
    setOrdersStatus('');
    setOrdersMessage(body.error || 'Could not load orders.');
    return;
  }

  const orders = Array.isArray(body.data) ? body.data : [];

  if (orders.length === 0) {
    container.innerHTML = '';
    setOrdersStatus('You have not placed any orders yet.');
    return;
  }

  setOrdersStatus('');

  container.innerHTML = orders.map(order => `
    <div class="order">
      <h3>Order #${Number(order.id)}</h3>
      <p>Total: $${Number(order.total).toFixed(2)}</p>
      <p>Date: ${escapeHtml(order.created_at)}</p>
      <button type="button" onclick="viewOrder(${Number(order.id)})">
        View Details
      </button>
    </div>
  `).join('');
}

async function checkout() {
  setOrdersMessage('');

  const status = document.getElementById('checkout-status');
  const button = document.getElementById('checkout-btn');

  if (status) status.textContent = 'Processing checkout...';
  if (button) button.disabled = true;

  try {
    const res = await apiFetch('/api/orders', {
      method: 'POST'
    });

    if (!res) return;

    const body = await res.json();

    if (res.status === 401) {
      setOrdersMessage('Please log in before checking out.');
      if (status) status.textContent = '';
      return;
    }

    if (res.status === 400 && body.error === 'CART_EMPTY') {
      setOrdersMessage('Your cart is empty.');
      if (status) status.textContent = '';
      return;
    }

    if (res.status === 409) {
      setOrdersMessage(
        'Insufficient stock for product ID: ' + body.product_id
      );
      if (status) status.textContent = '';
      return;
    }

    if (!res.ok) {
      setOrdersMessage(body.error || 'Checkout failed.');
      if (status) status.textContent = '';
      return;
    }

    if (status) {
      status.textContent = 'Order #' + body.id + ' placed successfully!';
    }

    await loadOrders();
    await viewOrder(body.id);

  } finally {
    if (button) button.disabled = false;
  }
}

async function viewOrder(id) {
  setOrdersMessage('');

  const section = document.getElementById('order-details');
  const container = document.getElementById('order-details-content');

  const res = await apiFetch('/api/orders/' + Number(id));
  if (!res) return;

  const body = await res.json();

  if (!res.ok) {
    setOrdersMessage(body.error || 'Could not load order details.');
    return;
  }

  const items = Array.isArray(body.items) ? body.items : [];

  container.innerHTML = `
    <p><strong>Order ID:</strong> ${Number(body.id)}</p>
    <p><strong>Date:</strong> ${escapeHtml(body.created_at)}</p>
    <p><strong>Total:</strong> $${Number(body.total).toFixed(2)}</p>

    <table>
      <thead>
        <tr>
          <th>Product ID</th>
          <th>Quantity</th>
          <th>Unit Price</th>
          <th>Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td>${Number(item.product_id)}</td>
            <td>${Number(item.qty)}</td>
            <td>$${Number(item.unit_price).toFixed(2)}</td>
            <td>$${(Number(item.qty) * Number(item.unit_price)).toFixed(2)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  section.classList.remove('hidden');
  section.scrollIntoView({ behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', () => {
  const checkoutButton = document.getElementById('checkout-btn');
  const closeButton = document.getElementById('close-details-btn');

  if (checkoutButton) {
    checkoutButton.addEventListener('click', checkout);
  }

  if (closeButton) {
    closeButton.addEventListener('click', () => {
      document.getElementById('order-details').classList.add('hidden');
    });
  }

  loadOrders();
});
