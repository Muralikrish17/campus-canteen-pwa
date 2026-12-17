// ---------- Configuration ----------
const USE_MOCK_API = true;          // set to false when a real backend exists
const API_ORDERS = '/api/orders';   // real backend endpoint

// ---------- State ----------
const state = {
  menu: [],
  cart: JSON.parse(localStorage.getItem('cart') || '{}'),     // { itemId: qty }
  orders: JSON.parse(localStorage.getItem('orders') || '[]')
};

const $ = sel => document.querySelector(sel);
const fmt = n => `$${Number(n).toFixed(2)}`;
const delay = ms => new Promise(r => setTimeout(r, ms));

function save() {
  localStorage.setItem('cart', JSON.stringify(state.cart));
  localStorage.setItem('orders', JSON.stringify(state.orders));
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2000);
}

// ---------- Menu ----------
async function loadMenu() {
  try {
    const res = await fetch('data/menu.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.menu = await res.json();
    localStorage.setItem('menuCache', JSON.stringify(state.menu));
  } catch {
    // Offline fallback: use the last successfully fetched menu
    const cached = localStorage.getItem('menuCache');
    state.menu = cached ? JSON.parse(cached) : [];
    if (!cached) toast('Menu unavailable offline');
  }
  renderMenu();
  renderCart();
}

function renderMenu() {
  const categories = [...new Set(state.menu.map(i => i.category))];
  $('#menu-list').innerHTML = categories.map(cat => `
    <h2 class="category">${cat}</h2>
    <div class="grid">
      ${state.menu.filter(i => i.category === cat).map(item => `
        <article class="card ${item.available ? '' : 'unavailable'}">
          <div class="emoji">${item.emoji}</div>
          <h3>${item.name}</h3>
          <p>${item.description}</p>
          <div class="row">
            <strong>${fmt(item.price)}</strong>
            ${item.available
              ? `<button data-add="${item.id}">Add</button>`
              : `<span>Sold out</span>`}
          </div>
        </article>`).join('')}
    </div>`).join('');
}

// ---------- Cart ----------
function addToCart(id) {
  state.cart[id] = (state.cart[id] || 0) + 1;
  save();
  renderCart();
  toast('Added to cart');
}

function changeQty(id, delta) {
  state.cart[id] = (state.cart[id] || 0) + delta;
  if (state.cart[id] <= 0) delete state.cart[id];
  save();
  renderCart();
}

function cartLines() {
  return Object.entries(state.cart)
    .map(([id, qty]) => {
      const item = state.menu.find(m => m.id === id);
      return item && { id, name: item.name, price: item.price, qty, subtotal: item.price * qty };
    })
    .filter(Boolean);
}

function renderCart() {
  const lines = cartLines();
  const total = lines.reduce((s, l) => s + l.subtotal, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);

  $('#cart-list').innerHTML = lines.length
    ? lines.map(l => `
        <li class="line">
          <span>${l.name}</span>
          <span class="qty">
            <button data-dec="${l.id}">−</button>
            ${l.qty}
            <button data-inc="${l.id}">+</button>
          </span>
          <span>${fmt(l.subtotal)}</span>
        </li>`).join('')
    : '<li>Your cart is empty.</li>';

  $('#cart-total').textContent = fmt(total);
  $('#cart-count').textContent = count;
  $('#place-order').disabled = lines.length === 0;
}

// ---------- Orders ----------
async function placeOrder() {
  const lines = cartLines();
  if (!lines.length) return;

  // Ask for notification permission on a user gesture
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }

  const order = {
    id: 'ORD-' + Date.now().toString(36).toUpperCase(),
    items: lines.map(({ id, name, price, qty }) => ({ id, name, price, qty })),
    total: lines.reduce((s, l) => s + l.subtotal, 0),
    status: navigator.onLine ? 'SENDING' : 'QUEUED',
    createdAt: new Date().toISOString()
  };

  state.orders.unshift(order);
  state.cart = {};
  save();
  renderCart();
  renderOrders();

  if (order.status === 'SENDING') await sendOrder(order);
  else toast('Offline: order queued and will be sent automatically');
}

async function sendOrder(order) {
  try {
    if (USE_MOCK_API) {
      await delay(1200);
      if (!navigator.onLine) throw new Error('offline');
    } else {
      const res = await fetch(API_ORDERS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    }
    order.status = 'RECEIVED';
    save();
    renderOrders();
    if (USE_MOCK_API) simulateKitchen(order);
  } catch {
    order.status = 'QUEUED';
    save();
    renderOrders();
  }
}

// Mock kitchen workflow for demonstration
function simulateKitchen(order) {
  setTimeout(() => {
    order.status = 'PREPARING';
    save(); renderOrders();
  }, 3000);

  setTimeout(() => {
    order.status = 'READY';
    save(); renderOrders();
    notify(`Order ${order.id} is ready for pickup!`);
  }, 8000);
}

function flushQueue() {
  state.orders
    .filter(o => o.status === 'QUEUED')
    .forEach(o => { o.status = 'SENDING'; sendOrder(o); });
}

function notify(message) {
  if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then(reg =>
      reg.showNotification('Campus Canteen', { body: message, icon: 'icons/icon-192.png' })
    );
  } else {
    toast(message);
  }
}

function renderOrders() {
  $('#order-list').innerHTML = state.orders.length
    ? state.orders.map(o => `
        <li>
          <div><strong>${o.id}</strong> · ${new Date(o.createdAt).toLocaleTimeString()}</div>
          <div>${o.items.map(i => `${i.qty}× ${i.name}`).join(', ')}</div>
          <div>${fmt(o.total)} <span class="status ${o.status}">${o.status}</span></div>
        </li>`).join('')
    : '<li>No orders yet.</li>';
}

// ---------- Network status ----------
function updateNetwork() {
  const badge = $('#net-status');
  badge.textContent = navigator.onLine ? 'Online' : 'Offline';
  badge.classList.toggle('offline', !navigator.onLine);
}

window.addEventListener('online', () => {
  updateNetwork();
  toast('Back online. Sending queued orders...');
  flushQueue();
});
window.addEventListener('offline', updateNetwork);

// ---------- Install prompt ----------
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  $('#install-btn').hidden = false;
});

$('#install-btn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('#install-btn').hidden = true;
});

window.addEventListener('appinstalled', () => toast('App installed!'));

// ---------- Event wiring ----------
$('#menu-list').addEventListener('click', e => {
  const id = e.target.dataset.add;
  if (id) addToCart(id);
});

$('#cart-list').addEventListener('click', e => {
  const { inc, dec } = e.target.dataset;
  if (inc) changeQty(inc, 1);
  if (dec) changeQty(dec, -1);
});

$('#place-order').addEventListener('click', placeOrder);

document.querySelectorAll('nav button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab').forEach(s =>
      s.classList.toggle('active', s.id === `tab-${btn.dataset.tab}`));
  });
});

// ---------- Startup ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js')
      .then(() => console.log('Service worker registered'))
      .catch(err => console.error('SW registration failed:', err));
  });
}

updateNetwork();
renderOrders();
loadMenu();
if (flushQueue) window.addEventListener('load', flushQueue, { once: true });