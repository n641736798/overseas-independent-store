/**
 * Idempotent demo data seeder: extra products, customers, realistic orders,
 * subscribers — so the storefront and admin dashboard look like a real shop.
 *
 * Usage: npm run seed:demo   (password for all demo customers: Demo@12345)
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const PASSWORD = 'Demo@12345';

const CATEGORIES = [
  { slug: 'home-living', name: 'Home & Living', description: 'Thoughtful essentials for a calmer space', sort: 1 },
  { slug: 'tech-accessories', name: 'Tech Accessories', description: 'Everyday gear designed to keep up', sort: 2 },
  { slug: 'outdoor', name: 'Outdoor & Travel', description: 'Built for the road less traveled', sort: 3 },
  { slug: 'apparel', name: 'Apparel', description: 'Comfort-first staples with clean lines', sort: 4 },
];

const PRODUCTS = [
  // Home & Living
  { cat: 'home-living', sku: 'NW-HM-101', slug: 'stoneware-dinner-plate-set', name: 'Stoneware Dinner Plate Set', subtitle: 'Set of 4 · Reactive glaze', desc: 'Four generously sized stoneware plates finished with a soft reactive glaze, so no two are exactly alike. Chip-resistant, dishwasher and microwave safe.', price: 58, compare: 72, stock: 64, img: '/assets/dinner-plates.svg', badge: 'Bestseller', featured: 1 },
  { cat: 'home-living', sku: 'NW-HM-102', slug: 'amber-soy-candle', name: 'Amber Soy Candle', subtitle: 'Cedar & amber · 45h burn', desc: 'Hand-poured soy wax in a reusable amber glass. Notes of cedarwood, amber and a hint of clove for slow evenings at home.', price: 28, compare: null, stock: 120, img: '/assets/candle.svg', badge: '', featured: 1 },
  { cat: 'home-living', sku: 'NW-HM-103', slug: 'water-hyacinth-basket', name: 'Water Hyacinth Basket', subtitle: 'Handwoven · 38×28cm', desc: 'Tightly woven water hyacinth with sturdy rolled handles. Corrals throws, magazines or firewood, and looks good doing it.', price: 36, compare: 44, stock: 48, img: '/assets/basket.svg', badge: '', featured: 0 },
  { cat: 'home-living', sku: 'NW-HM-104', slug: 'washed-linen-cushion', name: 'Washed Linen Cushion', subtitle: '45×45cm · Oat', desc: 'A stonewashed linen cover with hidden zip and plump feather insert. Softens with every wash and pairs with anything.', price: 32, compare: null, stock: 88, img: '/assets/cushion.svg', badge: 'New', featured: 1 },
  { cat: 'home-living', sku: 'NW-HM-105', slug: 'walnut-serving-board', name: 'Walnut Serving Board', subtitle: 'Oiled American walnut', desc: 'A slim serving board cut from solid walnut and finished with food-safe oil. Rounded handle, juice groove, built for years.', price: 46, compare: 55, stock: 42, img: '/assets/serving-board.svg', badge: '', featured: 0 },
  { cat: 'home-living', sku: 'NW-HM-106', slug: 'glazed-stoneware-teapot', name: 'Glazed Stoneware Teapot', subtitle: '900ml · Matt green', desc: 'A generous stoneware teapot with a balanced spout and bamboo handle. Keeps tea hot longer and pours without drips.', price: 54, compare: null, stock: 30, img: '/assets/teapot.svg', badge: '', featured: 0 },
  // Tech Accessories
  { cat: 'tech-accessories', sku: 'NW-TC-101', slug: 'true-wireless-earbuds', name: 'True Wireless Earbuds', subtitle: 'Hybrid ANC · 28h case', desc: 'Compact earbuds with hybrid noise cancelling, multipoint Bluetooth 5.3 and a pocketable case that charges over USB-C or Qi.', price: 79, compare: 99, stock: 76, img: '/assets/earbuds.svg', badge: 'Bestseller', featured: 1 },
  { cat: 'tech-accessories', sku: 'NW-TC-102', slug: 'slim-10k-power-bank', name: 'Slim 10K Power Bank', subtitle: '10,000mAh · 30W PD', desc: 'A slim aluminium power bank with 30W USB-C PD, enough to fast-charge a phone twice or top up a tablet. Airline-safe capacity.', price: 45, compare: 55, stock: 95, img: '/assets/powerbank.svg', badge: '', featured: 1 },
  { cat: 'tech-accessories', sku: 'NW-TC-103', slug: 'fabric-bluetooth-speaker', name: 'Fabric Bluetooth Speaker', subtitle: '360° sound · IPX7', desc: 'A rounded fabric speaker with surprisingly deep bass, 16-hour battery and IPX7 water resistance for poolside and showers.', price: 62, compare: 74, stock: 58, img: '/assets/speaker.svg', badge: '', featured: 0 },
  { cat: 'tech-accessories', sku: 'NW-TC-104', slug: 'aluminium-laptop-stand', name: 'Aluminium Laptop Stand', subtitle: 'Folds flat · 6 angles', desc: 'A solid aluminium stand that lifts your screen to eye level and folds flat into a sleeve. Silicone pads grip without scratches.', price: 49, compare: null, stock: 66, img: '/assets/laptop-stand.svg', badge: '', featured: 0 },
  { cat: 'tech-accessories', sku: 'NW-TC-105', slug: 'low-profile-mech-keyboard', name: 'Low-Profile Mechanical Keyboard', subtitle: 'Hot-swap · Wireless', desc: 'A 75% hot-swappable board with low-profile switches, three connection modes and quiet thock. Ships with keycap puller.', price: 98, compare: 119, stock: 34, img: '/assets/keyboard.svg', badge: 'Limited', featured: 1 },
  { cat: 'tech-accessories', sku: 'NW-TC-106', slug: 'woven-watch-band', name: 'Woven Watch Band', subtitle: '22mm · Adjustable', desc: 'A soft woven nylon band with a magnetic clasp that micro-adjusts to the millimetre. Breathable and quick-drying.', price: 24, compare: null, stock: 140, img: '/assets/watch-band.svg', badge: '', featured: 0 },
  // Outdoor & Travel
  { cat: 'outdoor', sku: 'NW-OD-101', slug: 'compact-camping-lantern', name: 'Compact Camping Lantern', subtitle: '700lm · 40h runtime', desc: 'A palm-sized lantern with warm and cool modes, magnetic base and hanging hook. Runs 40 hours on three AA batteries.', price: 29, compare: 35, stock: 82, img: '/assets/lantern.svg', badge: 'Bestseller', featured: 1 },
  { cat: 'outdoor', sku: 'NW-OD-102', slug: 'aluminium-trekking-poles', name: 'Aluminium Trekking Poles', subtitle: 'Pair · Cork grips', desc: 'Lightweight 7075 aluminium poles with cork grips that wick sweat, quick flip-locks and tungsten tips for rocky trails.', price: 56, compare: 68, stock: 40, img: '/assets/trekking-poles.svg', badge: '', featured: 0 },
  { cat: 'outdoor', sku: 'NW-OD-103', slug: 'roll-top-dry-bag', name: 'Roll-Top Dry Bag', subtitle: '20L · Welded seams', desc: 'A fully submersible 20L dry bag with welded seams and a D-ring lash point. Keeps kit dry through downpours and portages.', price: 34, compare: null, stock: 70, img: '/assets/dry-bag.svg', badge: '', featured: 1 },
  { cat: 'outdoor', sku: 'NW-OD-104', slug: 'packable-camp-chair', name: 'Packable Camp Chair', subtitle: '2.4kg · 120kg rated', desc: 'A low-slung camp chair that packs into its own shoulder bag. Beer-validated armrest cup holder, sturdy alloy frame.', price: 48, compare: 59, stock: 36, img: '/assets/camp-chair.svg', badge: '', featured: 0 },
  { cat: 'outdoor', sku: 'NW-OD-105', slug: 'foldable-solar-charger', name: 'Foldable Solar Charger', subtitle: '21W · Dual USB-A', desc: 'Unfold to catch the sun: 21W of panel with smart IC that holds output steady under passing clouds. Weighs 540g.', price: 52, compare: null, stock: 44, img: '/assets/solar-charger.svg', badge: 'New', featured: 0 },
  { cat: 'outdoor', sku: 'NW-OD-106', slug: 'soft-cooler-bag', name: 'Soft Cooler Bag', subtitle: '24 cans · 36h ice', desc: 'A leakproof soft cooler with high-density insulation that holds ice for a day and a half. Zips shut, straps onto anything.', price: 68, compare: 82, stock: 28, img: '/assets/cooler.svg', badge: '', featured: 0 },
  // Apparel
  { cat: 'apparel', sku: 'NW-AP-101', slug: 'micro-fleece-hoodie', name: 'Micro-Fleece Hoodie', subtitle: '280gsm · Brushed inside', desc: 'A midweight micro-fleece hoodie with a brushed interior, deep kangaroo pocket and a hood that actually stays up.', price: 58, compare: 69, stock: 96, img: '/assets/fleece-hoodie.svg', badge: 'Bestseller', featured: 1 },
  { cat: 'apparel', sku: 'NW-AP-102', slug: 'packable-rain-jacket', name: 'Packable Rain Jacket', subtitle: '10k/10k · Taped seams', desc: 'A breathable 2.5-layer shell with fully taped seams that packs into its own chest pocket. Adjustable storm hood and cuffs.', price: 118, compare: 139, stock: 52, img: '/assets/rain-jacket.svg', badge: '', featured: 1 },
  { cat: 'apparel', sku: 'NW-AP-103', slug: 'heavy-canvas-tote', name: 'Heavy Canvas Tote', subtitle: '18oz cotton · Boxed base', desc: 'An 18oz cotton canvas tote with a boxed base, interior zip pocket and webbing handles that survive heavy groceries.', price: 34, compare: null, stock: 150, img: '/assets/canvas-tote.svg', badge: '', featured: 0 },
  { cat: 'apparel', sku: 'NW-AP-104', slug: 'ribbed-wool-beanie', name: 'Ribbed Wool Beanie', subtitle: 'Merino blend · One size', desc: 'A deep-cuff merino blend beanie knitted in a fine rib. Warm without itch, and it keeps its shape through every winter.', price: 26, compare: 32, stock: 110, img: '/assets/wool-beanie.svg', badge: 'New', featured: 1 },
  { cat: 'apparel', sku: 'NW-AP-105', slug: 'washed-canvas-cap', name: 'Washed Canvas Cap', subtitle: '6-panel · Adjustable', desc: 'A softly washed six-panel cap with a low crown, brass slider and pre-curved brim. Breaks in within a week.', price: 22, compare: null, stock: 130, img: '/assets/baseball-cap.svg', badge: '', featured: 0 },
  { cat: 'apparel', sku: 'NW-AP-106', slug: 'merino-quarter-zip', name: 'Merino Quarter-Zip', subtitle: 'Midweight · 17.5 micron', desc: 'A midweight merino quarter-zip that regulates temperature on the trail and looks right in town. Flatlock seams, no itch.', price: 92, compare: 109, stock: 60, img: '/assets/quarter-zip.svg', badge: 'Limited', featured: 1 },
];

const CUSTOMERS = [
  { name: 'Emily Carter', email: 'demo.emily@example.com', phone: '+1 415 555 0132' },
  { name: 'James Whitfield', email: 'demo.james@example.com', phone: '+44 20 7946 0958' },
  { name: 'Sophie Laurent', email: 'demo.sophie@example.com', phone: '+33 1 44 55 66 12' },
  { name: 'Lucas Meyer', email: 'demo.lucas@example.com', phone: '+49 30 901820 44' },
  { name: 'Ava Thompson', email: 'demo.ava@example.com', phone: '+61 2 9374 4000' },
  { name: 'Daniel Okafor', email: 'demo.daniel@example.com', phone: '+1 646 555 0198' },
  { name: 'Mia Rossi', email: 'demo.mia@example.com', phone: '+39 02 3600 5518' },
  { name: 'Noah Bergström', email: 'demo.noah@example.com', phone: '+46 8 611 07 22' },
];

const SUBSCRIBERS = [
  'nina.petrov@example.com', 'oliver.hughes@example.com', 'grace.kim@example.com', 'tom.vanderberg@example.com',
  'lea.fischer@example.com', 'ryan.mitchell@example.com', 'zoe.anderson@example.com', 'hugo.moreau@example.com',
  'iris.chen@example.com', 'sam.brooks@example.com', 'elena.silva@example.com', 'marc.dubois@example.com',
  'ana.lopez@example.com', 'ben.clarkson@example.com', 'kate.walsh@example.com',
];

const STATUSES = ['pending', 'paid', 'paid', 'paid', 'processing', 'processing', 'shipped', 'shipped', 'delivered', 'delivered', 'delivered', 'cancelled'];

const CITIES = [
  ['United States', 'San Francisco', 'CA', '94107'], ['United Kingdom', 'London', '', 'EC1A 4JQ'],
  ['France', 'Paris', 'IDF', '75011'], ['Germany', 'Berlin', '', '10115'],
  ['Australia', 'Sydney', 'NSW', '2000'], ['United States', 'Brooklyn', 'NY', '11201'],
  ['Italy', 'Milan', '', '20121'], ['Sweden', 'Stockholm', '', '111 29'],
  ['Canada', 'Toronto', 'ON', 'M5V 2T6'], ['Japan', 'Tokyo', '', '150-0001'],
];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const rand = (arr) => arr[crypto.randomInt(arr.length)];
const randInt = (min, max) => crypto.randomInt(min, max + 1);

async function seedProducts(conn) {
  const catIds = {};
  for (const c of CATEGORIES) {
    const [rows] = await conn.execute('SELECT id FROM categories WHERE slug = ?', [c.slug]);
    catIds[c.slug] = rows[0].id;
  }
  let added = 0;
  for (const p of PRODUCTS) {
    const [exists] = await conn.execute('SELECT id FROM products WHERE sku = ?', [p.sku]);
    if (exists.length) continue;
    await conn.execute(
      `INSERT INTO products (sku, slug, name, subtitle, description, category_id, price, compare_at_price, stock,
        image_url, badge, featured, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [p.sku, p.slug, p.name, p.subtitle, p.desc, catIds[p.cat], p.price, p.compare, p.stock, p.img, p.badge, p.featured]
    );
    added++;
  }
  console.log(`[seed] products added: ${added}`);
  return catIds;
}

async function seedCustomers(conn) {
  const hash = await bcrypt.hash(PASSWORD, 12);
  const map = {};
  for (const c of CUSTOMERS) {
    const [rows] = await conn.execute('SELECT id FROM customers WHERE email = ?', [c.email]);
    if (rows.length) { map[c.email] = rows[0].id; continue; }
    const [res] = await conn.execute(
      'INSERT INTO customers (name, email, password_hash, phone) VALUES (?, ?, ?, ?)',
      [c.name, c.email, hash, c.phone]
    );
    map[c.email] = res.insertId;
  }
  console.log(`[seed] demo customers ready: ${CUSTOMERS.length} (password: ${PASSWORD})`);
  return map;
}

async function seedSubscribers(conn) {
  for (const email of SUBSCRIBERS) {
    await conn.execute('INSERT IGNORE INTO subscribers (email) VALUES (?)', [email]);
  }
  console.log(`[seed] subscribers ensured: ${SUBSCRIBERS.length}`);
}

async function seedOrders(conn, customerMap) {
  const [existing] = await conn.execute("SELECT COUNT(*) AS n FROM orders WHERE order_no LIKE 'NW-DEMO-%'");
  if (existing[0].n) {
    console.log(`[seed] demo orders already present (${existing[0].n}), skipping`);
    return;
  }

  const [products] = await conn.execute(
    'SELECT id, name, sku, image_url, price FROM products WHERE active = 1'
  );
  const emails = Object.keys(customerMap);
  const orderCount = 46;
  const soldByProduct = new Map();

  for (let i = 0; i < orderCount; i++) {
    const status = STATUSES[i % STATUSES.length];
    const daysAgo = Math.floor((i / orderCount) * 58) + randInt(0, 1);
    const created = new Date(Date.now() - daysAgo * 86400000 - randInt(0, 86400000));
    const email = emails[i % emails.length];
    const custId = customerMap[email];
    const [cust] = await conn.execute('SELECT name, phone FROM customers WHERE id = ?', [custId]);
    const geo = CITIES[i % CITIES.length];

    const lineCount = randInt(1, 3);
    const picked = new Set();
    const lines = [];
    let subtotal = 0;
    for (let j = 0; j < lineCount; j++) {
      let p = rand(products);
      let guard = 0;
      while (picked.has(p.id) && guard++ < 10) p = rand(products);
      picked.add(p.id);
      const qty = randInt(1, 2);
      const unitPrice = round2(p.price);
      const lineTotal = round2(unitPrice * qty);
      subtotal = round2(subtotal + lineTotal);
      lines.push({ p, qty, unitPrice, lineTotal });
    }
    const shippingFee = subtotal >= 99 ? 0 : 9.9;
    const total = round2(subtotal + shippingFee);

    const orderNo = `NW-DEMO-${String(1000 + i)}`;
    await conn.execute(
      `INSERT INTO orders (order_no, customer_id, customer_name, customer_email, phone, shipping_address, city,
        state, postal_code, country, note, subtotal, shipping_fee, total, currency, status, payment_provider,
        payment_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 'USD', ?, 'demo', 'DEMO', ?)`,
      [orderNo, custId, cust[0].name, email, cust[0].phone || '',
       `${randInt(1, 400)} ${rand(['Maple Ave', 'Harbor Lane', 'King Street', 'Cedar Road', 'Market Square'])}`,
       geo[1], geo[2], geo[3], geo[0], subtotal, shippingFee, total, status, created]
    );
    const [orderRow] = await conn.execute('SELECT id FROM orders WHERE order_no = ?', [orderNo]);
    const orderId = orderRow[0].id;

    for (const line of lines) {
      await conn.execute(
        `INSERT INTO order_items (order_id, product_id, product_name, sku, image_url, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, line.p.id, line.p.name, line.p.sku, line.p.image_url, line.unitPrice, line.qty, line.lineTotal]
      );
      if (status !== 'cancelled') {
        soldByProduct.set(line.p.id, (soldByProduct.get(line.p.id) || 0) + line.qty);
      }
    }
  }

  for (const [productId, qty] of soldByProduct) {
    await conn.execute('UPDATE products SET stock = GREATEST(stock - ?, 0) WHERE id = ?', [qty, productId]);
  }
  console.log(`[seed] demo orders created: ${orderCount} across the last ~60 days`);
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'store_app',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'overseas_store',
    allowPublicKeyRetrieval: true,
  });
  try {
    await seedProducts(conn);
    const customerMap = await seedCustomers(conn);
    await seedSubscribers(conn);
    await seedOrders(conn, customerMap);
    const [[stats]] = await conn.query(
      `SELECT (SELECT COUNT(*) FROM products WHERE active = 1) AS products,
              (SELECT COUNT(*) FROM customers) AS customers,
              (SELECT COUNT(*) FROM orders) AS orders,
              (SELECT COUNT(*) FROM subscribers) AS subscribers`
    );
    console.log(`[seed] done → products ${stats.products}, customers ${stats.customers}, orders ${stats.orders}, subscribers ${stats.subscribers}`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('[seed] failed:', err.message);
  process.exit(1);
});
