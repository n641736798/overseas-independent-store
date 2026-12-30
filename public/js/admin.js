(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `$${Number(n || 0).toFixed(2)}`;
  let token = sessionStorage.getItem('nw_admin_token') || '';
  let categories = [];
  let products = [];
  let orders = [];
  let editingId = null;

  const toast = (msg) => {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 2800);
  };

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) {
      token = '';
      sessionStorage.removeItem('nw_admin_token');
      showLogin();
      throw new Error('Session expired. Please log in again.');
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function showLogin() {
    $('#login-view').classList.remove('hidden');
    $('#admin-view').classList.add('hidden');
    $('#logout').classList.add('hidden');
  }
  function showAdmin() {
    $('#login-view').classList.add('hidden');
    $('#admin-view').classList.remove('hidden');
    $('#logout').classList.remove('hidden');
  }

  const statusPill = (s) => {
    const cls = ['paid', 'delivered'].includes(s) ? 'green' : ['pending', 'processing'].includes(s) ? 'amber' : s === 'cancelled' ? 'red' : 'gray';
    return `<span class="pill ${cls}">${esc(s)}</span>`;
  };

  async function loadOverview() {
    const [ov, cats, prods, ords] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/categories'),
      api('/api/admin/products'),
      api('/api/admin/orders'),
    ]);
    categories = cats;
    products = prods;
    orders = ords;
    $('#stats').innerHTML = `
      <div class="stat"><span>Total Revenue</span><strong>${money(ov.revenue)}</strong></div>
      <div class="stat"><span>Orders</span><strong>${ov.orderCount}</strong></div>
      <div class="stat"><span>Active Products</span><strong>${ov.productCount}</strong></div>
      <div class="stat"><span>Subscribers</span><strong>${ov.subscriberCount}</strong></div>`;
    $('#category-select').innerHTML = categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    renderProducts();
    renderOrders();
    await loadSubscribers();
  }

  function renderProducts() {
    $('#products-table tbody').innerHTML = products.map((p) => `
      <tr>
        <td>${p.id}</td>
        <td><img class="thumb" src="${esc(p.image_url)}" alt="" />${esc(p.name)}</td>
        <td>${esc(p.sku)}</td>
        <td>${esc(p.category_name)}</td>
        <td>${money(p.price)}</td>
        <td>${p.stock}</td>
        <td>${p.active ? '<span class="pill green">active</span>' : '<span class="pill gray">hidden</span>'}</td>
        <td class="row-actions"><button class="mini-btn" data-edit="${p.id}">Edit</button><button class="mini-btn danger" data-del="${p.id}">Delete</button></td>
      </tr>`).join('');

    document.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.onclick = () => openProductForm(products.find((p) => p.id === Number(btn.dataset.edit)));
    });
    document.querySelectorAll('[data-del]').forEach((btn) => {
      btn.onclick = async () => {
        const p = products.find((x) => x.id === Number(btn.dataset.del));
        if (!confirm(`Hide "${p.name}" from the storefront?`)) return;
        try { await api(`/api/admin/products/${p.id}`, { method: 'DELETE' }); toast('Product hidden'); loadOverview(); }
        catch (e) { toast(e.message); }
      };
    });
  }

  function renderOrders() {
    const filter = $('#status-filter').value;
    const list = filter ? orders.filter((o) => o.status === filter) : orders;
    $('#orders-table tbody').innerHTML = list.map((o) => `
      <tr>
        <td>${esc(o.order_no)}</td>
        <td>${esc(o.customer_name)}<br/><span class="muted">${esc(o.customer_email)}</span></td>
        <td>${o.item_count}</td>
        <td>${money(o.total)} ${esc(o.currency)}</td>
        <td>${statusPill(o.status)}</td>
        <td>${new Date(o.created_at).toLocaleString()}</td>
        <td><button class="mini-btn" data-order="${o.id}">Details</button></td>
      </tr>`).join('');
    document.querySelectorAll('[data-order]').forEach((btn) => {
      btn.onclick = () => showOrderDetail(Number(btn.dataset.order));
    });
  }

  async function showOrderDetail(id) {
    try {
      const { order, items } = await api(`/api/admin/orders/${id}`);
      $('#order-detail').innerHTML = `
        <h3>${esc(order.order_no)}</h3>
        <p class="muted">${new Date(order.created_at).toLocaleString()} · ${statusPill(order.status)}</p>
        <p><strong>Customer:</strong> ${esc(order.customer_name)} · ${esc(order.customer_email)} ${order.phone ? '· ' + esc(order.phone) : ''}</p>
        <p><strong>Ship to:</strong> ${esc(order.shipping_address)}, ${esc(order.city)} ${esc(order.state)}, ${esc(order.postal_code)}, ${esc(order.country)}</p>
        ${order.note ? `<p><strong>Note:</strong> ${esc(order.note)}</p>` : ''}
        <table class="order-table"><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>
          ${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${esc(i.sku)}</td><td>${i.quantity}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total)}</td></tr>`).join('')}
        </tbody></table>
        <div class="cart-total-row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
        <div class="cart-total-row"><span>Shipping</span><span>${money(order.shipping_fee)}</span></div>
        <div class="cart-total-row grand"><span>Total</span><span>${money(order.total)}</span></div>
        <label style="display:block;margin-top:20px;font-size:12px;font-weight:600;color:var(--muted)">Update status
          <select id="status-update" style="display:block;margin-top:6px;padding:10px;border:1px solid var(--line);border-radius:9px;width:100%">
            ${['pending','paid','processing','shipped','delivered','cancelled'].map((s) => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </label>
        <button class="btn btn-primary" style="margin-top:14px" id="save-status">Save Status</button>`;
      $('#save-status').onclick = async () => {
        try {
          await api(`/api/admin/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: $('#status-update').value }) });
          toast('Order status updated');
          $('#order-detail-modal').classList.add('hidden');
          loadOverview();
        } catch (e) { toast(e.message); }
      };
      $('#order-detail-modal').classList.remove('hidden');
    } catch (e) { toast(e.message); }
  }

  async function loadSubscribers() {
    try {
      const subs = await api('/api/admin/subscribers');
      $('#subs-table tbody').innerHTML = subs.map((s) => `<tr><td>${s.id}</td><td>${esc(s.email)}</td><td>${new Date(s.created_at).toLocaleString()}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No subscribers yet.</td></tr>';
    } catch (e) { toast(e.message); }
  }

  function openProductForm(p) {
    editingId = p ? p.id : null;
    $('#product-form-title').textContent = p ? `Edit Product #${p.id}` : 'Add Product';
    const f = $('#product-form');
    f.reset();
    $('#product-form-error').classList.add('hidden');
    if (p) {
      for (const key of ['name','sku','slug','subtitle','description','price','stock','image_url','badge']) {
        if (f.elements[key]) f.elements[key].value = p[key] ?? '';
      }
      f.elements.compareAtPrice.value = p.compare_at_price ?? '';
      f.elements.categoryId.value = p.category_id;
      f.elements.featured.checked = !!p.featured;
      f.elements.active.checked = !!p.active;
    }
    $('#product-form-modal').classList.remove('hidden');
  }

  function init() {
    $('#login-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      $('#login-error').classList.add('hidden');
      try {
        const data = await api('/api/admin/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
        token = data.token;
        sessionStorage.setItem('nw_admin_token', token);
        $('#admin-email').textContent = data.email;
        showAdmin();
        await loadOverview();
      } catch (err) {
        $('#login-error').textContent = err.message;
        $('#login-error').classList.remove('hidden');
      }
    };

    $('#logout').onclick = () => {
      token = '';
      sessionStorage.removeItem('nw_admin_token');
      showLogin();
    };

    document.querySelectorAll('.tab').forEach((tab) => {
      tab.onclick = () => {
        document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        ['products','orders','subscribers'].forEach((name) => $(`#tab-${name}`).classList.toggle('hidden', name !== tab.dataset.tab));
        if (tab.dataset.tab === 'subscribers') loadSubscribers();
      };
    });

    $('#status-filter').onchange = renderOrders;
    $('#new-product').onclick = () => openProductForm(null);
    $('#close-product-form').onclick = () => $('#product-form-modal').classList.add('hidden');
    $('#close-order-detail').onclick = () => $('#order-detail-modal').classList.add('hidden');
    ['product-form-modal','order-detail-modal'].forEach((id) => {
      $(`#${id}`).onclick = (e) => { if (e.target.id === id) $(`#${id}`).classList.add('hidden'); };
    });

    $('#product-form').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const body = {
        name: f.elements.name.value, sku: f.elements.sku.value, slug: f.elements.slug.value,
        subtitle: f.elements.subtitle.value, description: f.elements.description.value,
        categoryId: Number(f.elements.categoryId.value), price: Number(f.elements.price.value),
        compareAtPrice: f.elements.compareAtPrice.value === '' ? null : Number(f.elements.compareAtPrice.value),
        stock: Number(f.elements.stock.value), imageUrl: f.elements.imageUrl.value || '/assets/mug.svg',
        badge: f.elements.badge.value, featured: f.elements.featured.checked, active: f.elements.active.checked,
      };
      try {
        if (editingId) await api(`/api/admin/products/${editingId}`, { method: 'PUT', body: JSON.stringify(body) });
        else await api('/api/admin/products', { method: 'POST', body: JSON.stringify(body) });
        $('#product-form-modal').classList.add('hidden');
        toast(editingId ? 'Product updated' : 'Product created');
        await loadOverview();
      } catch (err) {
        $('#product-form-error').textContent = err.message;
        $('#product-form-error').classList.remove('hidden');
      }
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { $('#product-form-modal').classList.add('hidden'); $('#order-detail-modal').classList.add('hidden'); }
    });

    if (token) {
      showAdmin();
      api('/api/admin/overview').then(loadOverview).catch(() => {});
    } else showLogin();
  }

  init();
})();
