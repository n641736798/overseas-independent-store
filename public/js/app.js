(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `$${Number(n || 0).toFixed(2)}`;

  let config = { currency: 'USD', freeShippingThreshold: 99, shippingFee: 9.9, categories: [] };
  let filters = { category: '', q: '', sort: 'featured' };
  let products = [];
  let cart = [];
  let customer = null;
  let customerToken = localStorage.getItem('nw_customer_token') || '';
  try { cart = JSON.parse(localStorage.getItem('nw_cart') || '[]'); } catch { cart = []; }

  const toast = (msg) => {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 2800);
  };

  const api = async (url, options = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (customerToken) headers.Authorization = `Bearer ${customerToken}`;
    const res = await fetch(url, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  };

  function saveCart() {
    localStorage.setItem('nw_cart', JSON.stringify(cart));
    const count = cart.reduce((s, i) => s + i.quantity, 0);
    $('#cart-count').textContent = count;
  }

  function cartSubtotal() {
    return cart.reduce((s, i) => s + i.price * i.quantity, 0);
  }

  function shippingFor(subtotal) {
    return subtotal >= config.freeShippingThreshold || subtotal === 0 ? 0 : config.shippingFee;
  }

  function addToCart(product) {
    const existing = cart.find((i) => i.productId === product.id);
    if (existing) {
      if (existing.quantity + 1 > product.stock) return toast('No more stock available.');
      existing.quantity += 1;
    } else {
      cart.push({
        productId: product.id,
        name: product.name,
        price: Number(product.price),
        imageUrl: product.image_url,
        quantity: 1,
        stock: product.stock,
      });
    }
    saveCart();
    renderCart();
    toast(`Added “${product.name}” to cart`);
  }

  function changeQty(productId, delta) {
    const item = cart.find((i) => i.productId === productId);
    if (!item) return;
    const next = item.quantity + delta;
    if (next <= 0) cart = cart.filter((i) => i.productId !== productId);
    else if (next > item.stock) return toast('Maximum available stock reached.');
    else item.quantity = next;
    saveCart();
    renderCart();
  }

  function renderCart() {
    const box = $('#cart-items');
    const foot = $('#cart-foot');
    if (!cart.length) {
      box.innerHTML = '<div class="cart-empty">Your cart is empty.<br/><br/>Discover something worth keeping.</div>';
      foot.innerHTML = '';
      return;
    }
    box.innerHTML = cart.map((i) => `
      <div class="cart-line">
        <img src="${esc(i.imageUrl)}" alt="${esc(i.name)}" />
        <div class="cart-line-info">
          <strong>${esc(i.name)}</strong>
          <span>${money(i.price)} each</span><br/>
          <div class="qty">
            <button data-qty="-1" data-id="${i.productId}" aria-label="Decrease">−</button>
            <span>${i.quantity}</span>
            <button data-qty="1" data-id="${i.productId}" aria-label="Increase">+</button>
          </div>
        </div>
        <strong>${money(i.price * i.quantity)}</strong>
      </div>`).join('');

    const sub = cartSubtotal();
    const ship = shippingFor(sub);
    foot.innerHTML = `
      <div class="cart-total-row"><span>Subtotal</span><span>${money(sub)}</span></div>
      <div class="cart-total-row"><span>Shipping</span><span>${ship === 0 ? 'FREE' : money(ship)}</span></div>
      <div class="cart-total-row grand"><span>Total</span><span>${money(sub + ship)}</span></div>
      <p class="muted" style="font-size:12px;margin:6px 0 14px">${sub >= config.freeShippingThreshold ? 'You unlocked free shipping.' : `Add ${money(config.freeShippingThreshold - sub)} more for free shipping.`}</p>
      <button class="btn btn-primary btn-block" id="go-checkout">Proceed to Checkout</button>`;
    $('#go-checkout').onclick = () => {
      closeAll();
      $('#checkout-summary').innerHTML = `<div class="cart-total-row"><span>${cart.reduce((s, i) => s + i.quantity, 0)} item(s)</span><span>${money(sub)}</span></div>
        <div class="cart-total-row"><span>Shipping</span><span>${ship === 0 ? 'FREE' : money(ship)}</span></div>
        <div class="cart-total-row grand"><span>Total</span><span>${money(sub + ship)}</span></div>`;
      $('#checkout-error').classList.add('hidden');
      open('checkout');
    };
  }

  function renderCategories() {
    const cats = [{ slug: '', name: 'All Products' }, ...config.categories];
    $('#category-row').innerHTML = cats.map((c) =>
      `<button class="chip ${filters.category === c.slug ? 'active' : ''}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`
    ).join('');
    $('#category-row').querySelectorAll('[data-cat]').forEach((btn) => {
      btn.onclick = () => { filters.category = btn.dataset.cat; renderCategories(); loadProducts(); };
    });
  }

  function renderProducts() {
    const grid = $('#product-grid');
    $('#empty-state').classList.toggle('hidden', products.length > 0);
    grid.innerHTML = products.map((p) => `
      <article class="product-card">
        <div class="product-media" data-detail="${p.id}">
          <img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" />
          ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
        </div>
        <div class="product-body">
          <span class="product-cat">${esc(p.category_name)}</span>
          <h3 class="product-name" data-detail="${p.id}">${esc(p.name)}</h3>
          <p class="product-sub">${esc(p.subtitle)}</p>
          <div class="product-bottom">
            <div><span class="price">${money(p.price)}</span>${p.compare_at_price ? `<span class="compare">${money(p.compare_at_price)}</span>` : ''}</div>
            <button class="add-btn" data-add="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>${p.stock > 0 ? 'Add to Cart' : 'Sold Out'}</button>
          </div>
        </div>
      </article>`).join('');

    grid.querySelectorAll('[data-add]').forEach((btn) => {
      btn.onclick = () => {
        const p = products.find((x) => x.id === Number(btn.dataset.add));
        if (p) addToCart(p);
      };
    });
    grid.querySelectorAll('[data-detail]').forEach((el) => {
      el.onclick = () => showProduct(Number(el.dataset.detail));
    });
  }

  async function loadProducts() {
    const params = new URLSearchParams();
    if (filters.category) params.set('category', filters.category);
    if (filters.q) params.set('q', filters.q);
    if (filters.sort) params.set('sort', filters.sort);
    try {
      const data = await api(`/api/products?${params}`);
      products = data.items;
      $('#result-count').textContent = `${data.total} product${data.total === 1 ? '' : 's'}`;
      renderProducts();
    } catch (err) {
      $('#result-count').textContent = 'Unable to load products';
      toast(err.message);
    }
  }

  async function showProduct(id) {
    try {
      const p = await api(`/api/products/${products.find((x) => x.id === id)?.slug || ''}`);
      $('#product-detail').innerHTML = `
        <div class="product-detail-grid">
          <img src="${esc(p.image_url)}" alt="${esc(p.name)}" />
          <div class="product-detail-info">
            <p class="eyebrow">${esc(p.category_name)}</p>
            <h3>${esc(p.name)}</h3>
            <p class="muted" style="margin:0">${esc(p.subtitle)}</p>
            <p style="font-size:24px;font-weight:700;margin:18px 0 0">${money(p.price)}
              ${p.compare_at_price ? `<span class="compare">${money(p.compare_at_price)}</span>` : ''}</p>
            <p class="desc">${esc(p.description)}</p>
            <button class="btn btn-primary" id="detail-add" ${p.stock <= 0 ? 'disabled' : ''}>${p.stock > 0 ? 'Add to Cart' : 'Sold Out'}</button>
            <div class="meta-line">SKU: ${esc(p.sku)} · ${p.stock} in stock · Worldwide shipping</div>
          </div>
        </div>`;
      $('#detail-add').onclick = () => { addToCart(p); closeAll(); open('cart'); };
      open('product');
    } catch (err) { toast(err.message); }
  }

  function open(which) {
    if (which === 'cart') { $('#cart-overlay').classList.remove('hidden'); $('#cart-drawer').classList.remove('hidden'); }
    else $(`#${which}-modal`).classList.remove('hidden');
  }
  function closeAll() {
    $('#cart-overlay').classList.add('hidden');
    $('#cart-drawer').classList.add('hidden');
    ['product', 'checkout', 'order', 'account', 'myorders'].forEach((m) => $(`#${m}-modal`).classList.add('hidden'));
  }

  function renderAccountState() {
    const btn = $('#open-account');
    if (customer) {
      btn.textContent = `${customer.name} · Account`;
      btn.onclick = showMyOrders;
    } else {
      btn.textContent = 'Sign In';
      btn.onclick = showAccountForm;
    }
  }

  function setCustomer(user, token) {
    customer = user;
    customerToken = token || '';
    localStorage.setItem('nw_customer_token', customerToken);
    renderAccountState();
  }

  function showAccountForm(mode = 'login') {
    const isReg = mode === 'register';
    $('#account-content').innerHTML = `
      <h3>${isReg ? 'Create Account' : 'Welcome Back'}</h3>
      <div class="account-tabs">
        <button class="tab ${isReg ? '' : 'active'}" id="tab-login">Sign In</button>
        <button class="tab ${isReg ? 'active' : ''}" id="tab-register">Register</button>
      </div>
      <form class="account-form" id="account-form">
        ${isReg ? '<label>Full name *<input name="name" required minlength="2" maxlength="120" /></label>' : ''}
        <label>Email *<input name="email" type="email" required maxlength="180" /></label>
        <label>Password *<input name="password" type="password" required ${isReg ? 'minlength="8"' : ''} maxlength="100" /></label>
        ${isReg ? '<label>Phone<input name="phone" maxlength="40" /></label>' : '<button class="link-btn" type="button" id="forgot-link" style="align-self:flex-start">Forgot password?</button>'}
        <button class="btn btn-primary btn-block" type="submit">${isReg ? 'Create Account' : 'Sign In'}</button>
        <p class="form-error hidden" id="account-error"></p>
      </form>`;
    $('#tab-login').onclick = () => showAccountForm('login');
    $('#tab-register').onclick = () => showAccountForm('register');
    if ($('#forgot-link')) $('#forgot-link').onclick = showResetRequestForm;
    $('#account-form').onsubmit = async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      try {
        const data = await api(`/api/auth/${isReg ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(payload) });
        setCustomer(data.user, data.token);
        closeAll();
        toast(isReg ? `Account created. Welcome, ${data.user.name}!` : `Signed in as ${data.user.name}`);
        $('#checkout-form').elements.customerName.value = data.user.name || '';
        $('#checkout-form').elements.customerEmail.value = data.user.email || '';
        $('#checkout-form').elements.phone.value = data.user.phone || '';
      } catch (err) {
        $('#account-error').textContent = err.message;
        $('#account-error').classList.remove('hidden');
      }
    };
    open('account');
  }

  function showResetRequestForm() {
    $('#account-content').innerHTML = `
      <h3>Reset Password</h3>
      <p class="muted">Enter your email and we'll send you a reset link.</p>
      <form class="account-form" id="reset-request-form">
        <label>Email *<input name="email" type="email" required maxlength="180" /></label>
        <button class="btn btn-primary btn-block" type="submit">Send Reset Link</button>
        <button class="link-btn" type="button" id="back-login">Back to Sign In</button>
        <p class="form-error hidden" id="account-error"></p>
      </form>`;
    $('#back-login').onclick = () => showAccountForm('login');
    $('#reset-request-form').onsubmit = async (e) => {
      e.preventDefault();
      const email = new FormData(e.target).get('email');
      try {
        const data = await api('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
        $('#account-error').textContent = data.devToken
          ? `SMTP is not configured. Dev reset token: ${data.devToken}`
          : data.message;
        $('#account-error').classList.remove('hidden');
      } catch (err) {
        $('#account-error').textContent = err.message;
        $('#account-error').classList.remove('hidden');
      }
    };
    open('account');
  }

  function showResetConfirmForm(token) {
    $('#account-content').innerHTML = `
      <h3>Choose a New Password</h3>
      <form class="account-form" id="reset-confirm-form">
        <label>New Password *<input name="password" type="password" required minlength="8" maxlength="100" /></label>
        <button class="btn btn-primary btn-block" type="submit">Update Password</button>
        <p class="form-error hidden" id="account-error"></p>
      </form>`;
    $('#reset-confirm-form').onsubmit = async (e) => {
      e.preventDefault();
      const password = new FormData(e.target).get('password');
      try {
        await api('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
        toast('Password updated. Please sign in.');
        showAccountForm('login');
      } catch (err) {
        $('#account-error').textContent = err.message;
        $('#account-error').classList.remove('hidden');
      }
    };
    open('account');
  }

  async function showMyOrders() {
    $('#myorders-content').innerHTML = '<p class="muted">Loading orders…</p>';
    open('myorders');
    try {
      const orders = await api('/api/auth/orders');
      $('#myorders-content').innerHTML = `<button class="mini-btn" id="sign-out" style="margin-bottom:8px">Sign Out</button>` + (orders.length ? orders.map((o) => `
        <div style="border:1px solid var(--line);border-radius:10px;padding:14px;margin-top:14px">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <strong>${esc(o.order_no)}</strong>
            <span class="badge" style="position:static;background:var(--accent)">${esc(o.status.toUpperCase())}</span>
          </div>
          <p class="muted" style="font-size:12px;margin:6px 0">${new Date(o.created_at).toLocaleString()} · ${esc(o.currency)}</p>
          ${o.items.map((i) => `<div style="font-size:13px;display:flex;justify-content:space-between"><span>${esc(i.product_name)} × ${i.quantity}</span><span>${money(i.line_total)}</span></div>`).join('')}
          <div class="cart-total-row grand"><span>Total</span><span>${money(o.total)}</span></div>
        </div>`).join('') : '<p class="muted" style="margin-top:14px">You have no orders yet.</p>');
      $('#sign-out').onclick = async () => {
        await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setCustomer(null, ''); closeAll(); toast('Signed out');
      };
    } catch (err) {
      $('#myorders-content').innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    }
  }

  function showOrderSuccess(order) {
    $('#order-content').innerHTML = `
      <div class="success-mark">✓</div>
      <h3>Order confirmed</h3>
      <p class="muted">Thanks for shopping with us. Your order has been saved to our database and is being prepared.</p>
      <div>Order number: <span class="order-no">${esc(order.orderNo)}</span></div>
      <div class="cart-total-row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
      <div class="cart-total-row"><span>Shipping</span><span>${Number(order.shippingFee ?? order.shipping_fee) === 0 ? 'FREE' : money(order.shippingFee ?? order.shipping_fee)}</span></div>
      <div class="cart-total-row grand"><span>Total (${esc(order.currency)})</span><span>${money(order.total)}</span></div>
      <button class="btn btn-primary btn-block" style="margin-top:20px" id="continue-shopping">Continue Shopping</button>`;
    $('#continue-shopping').onclick = closeAll;
    open('order');
  }

  function showTrackForm() {
    $('#order-content').innerHTML = `
      <h3>Track your order</h3>
      <p class="muted">Enter your order number and the email used at checkout.</p>
      <form class="track-form" id="track-form">
        <input name="orderNo" placeholder="Order number (NW-…)" required />
        <input name="email" type="email" placeholder="Email address" required />
        <button class="btn btn-primary" type="submit">Find Order</button>
      </form>
      <div id="track-result"></div>`;
    $('#track-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { order, items } = await api(`/api/orders/${encodeURIComponent(fd.get('orderNo'))}?email=${encodeURIComponent(fd.get('email'))}`);
        $('#track-result').innerHTML = `
          <div style="margin-top:24px;padding-top:18px;border-top:1px solid var(--line)">
            <p><strong>Status:</strong> <span class="badge" style="position:static;background:var(--accent)">${esc(order.status.toUpperCase())}</span></p>
            <p class="muted" style="font-size:13px">Shipping to ${esc(order.shipping_address)}, ${esc(order.city)}, ${esc(order.country)}</p>
            <table class="order-table"><thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead><tbody>
              ${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${money(i.line_total)}</td></tr>`).join('')}
            </tbody></table>
            <div class="cart-total-row grand"><span>Total</span><span>${money(order.total)}</span></div>
          </div>`;
      } catch (err) {
        $('#track-result').innerHTML = `<p class="form-error" style="margin-top:14px">${esc(err.message)}</p>`;
      }
    };
    open('order');
  }

  async function init() {
    try {
      config = await api('/api/config');
      $('#brand-name').textContent = config.storeName;
      $('#footer-brand').textContent = config.storeName;
      document.title = `${config.storeName} — Considered essentials for everyday living`;
      if (config.paymentMode === 'stripe') {
        $('#checkout-note').textContent = 'You will be redirected to our secure Stripe checkout to complete payment.';
        $('#place-order-btn').textContent = 'Continue to Payment';
      }
    } catch (err) { toast('Database is not reachable: ' + err.message); }

    const params = new URLSearchParams(location.search);
    if (params.get('reset')) showResetConfirmForm(params.get('reset'));
    if (params.get('checkout') === 'success') toast('Payment received. Your order is being prepared.');
    if (params.get('checkout') === 'cancelled') toast('Checkout was cancelled. Your cart is still here.');
    if (params.get('order') && params.get('email')) {
      try {
        const { order } = await api(`/api/orders/${encodeURIComponent(params.get('order'))}?email=${encodeURIComponent(params.get('email'))}`);
        showOrderSuccess(order);
      } catch { /* invalid or expired link */ }
    }
    if (!localStorage.getItem('nw_cookie_consent')) {
      $('#cookie-banner').classList.remove('hidden');
      $('#cookie-accept').onclick = () => {
        localStorage.setItem('nw_cookie_consent', '1');
        $('#cookie-banner').classList.add('hidden');
      };
    }

    $('#year').textContent = new Date().getFullYear();
    saveCart();
    renderCart();
    renderCategories();
    renderAccountState();
    if (customerToken) {
      try {
        const { user } = await api('/api/auth/me');
        setCustomer(user, customerToken);
        $('#checkout-form').elements.customerName.value = user.name || '';
        $('#checkout-form').elements.customerEmail.value = user.email || '';
        $('#checkout-form').elements.phone.value = user.phone || '';
      } catch { setCustomer(null, ''); }
    }
    await loadProducts();

    let searchTimer;
    $('#search-input').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { filters.q = e.target.value.trim(); loadProducts(); }, 220);
    });
    $('#sort-select').addEventListener('change', (e) => { filters.sort = e.target.value; loadProducts(); });

    $('#open-cart').onclick = () => { renderCart(); open('cart'); };
    $('#cart-overlay').onclick = closeAll;
    $('#open-track').onclick = showTrackForm;
    $('#footer-track').onclick = showTrackForm;
    document.querySelectorAll('[data-close]').forEach((btn) => { btn.onclick = closeAll; });
    document.querySelectorAll('.modal').forEach((m) => { m.onclick = (e) => { if (e.target === m) closeAll(); }; });
    $('#cart-items').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qty]');
      if (btn) changeQty(Number(btn.dataset.id), Number(btn.dataset.qty));
    });

    $('#newsletter-form').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#newsletter-email').value.trim();
      try {
        await api('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
        $('#newsletter-email').value = '';
        toast('Subscribed! Welcome to the list.');
      } catch (err) { toast(err.message); }
    };

    $('#checkout-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!cart.length) return toast('Your cart is empty.');
      const btn = $('#place-order-btn');
      btn.disabled = true;
      btn.textContent = 'Placing Order…';
      $('#checkout-error').classList.add('hidden');
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      payload.items = cart.map((i) => ({ productId: i.productId, quantity: i.quantity }));
      try {
        const data = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
        if (data.checkoutUrl) { window.location.assign(data.checkoutUrl); return; }
        cart = [];
        saveCart();
        renderCart();
        e.target.reset();
        closeAll();
        showOrderSuccess(data.order);
        loadProducts();
      } catch (err) {
        $('#checkout-error').textContent = err.message;
        $('#checkout-error').classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Place Order';
      }
    };

    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  }

  init();
})();
