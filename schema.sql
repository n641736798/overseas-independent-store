-- =====================================================================
-- Overseas Independent Store - MySQL schema + seed data
-- Usage: mysql -u root -p < schema.sql
-- MySQL 8.0+
-- =====================================================================

CREATE DATABASE IF NOT EXISTS overseas_store
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE overseas_store;

-- Dedicated application user (least privilege: this database only)
-- Change this password before deploying to production and keep it in sync with .env
CREATE USER IF NOT EXISTS 'store_app'@'localhost' IDENTIFIED BY 'store_app_2026';
CREATE USER IF NOT EXISTS 'store_app'@'127.0.0.1' IDENTIFIED BY 'store_app_2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON overseas_store.* TO 'store_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON overseas_store.* TO 'store_app'@'127.0.0.1';
FLUSH PRIVILEGES;

CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(64) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  subtitle VARCHAR(255) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  compare_at_price DECIMAL(10,2) NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  image_url VARCHAR(255) NOT NULL DEFAULT '',
  badge VARCHAR(40) NOT NULL DEFAULT '',
  featured TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  INDEX idx_products_category (category_id),
  INDEX idx_products_active (active, featured)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(32) NOT NULL UNIQUE,
  customer_id INT UNSIGNED NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_email VARCHAR(180) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  shipping_address VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL DEFAULT '',
  postal_code VARCHAR(32) NOT NULL DEFAULT '',
  country VARCHAR(100) NOT NULL,
  note VARCHAR(500) NOT NULL DEFAULT '',
  subtotal DECIMAL(10,2) NOT NULL,
  shipping_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(10,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status ENUM('pending','awaiting_payment','paid','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
  payment_provider VARCHAR(32) NOT NULL DEFAULT 'demo',
  payment_ref VARCHAR(128) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_email (customer_email),
  INDEX idx_orders_customer (customer_id),
  INDEX idx_orders_created (created_at),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  sku VARCHAR(64) NOT NULL,
  image_url VARCHAR(255) NOT NULL DEFAULT '',
  unit_price DECIMAL(10,2) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  line_total DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  INDEX idx_order_items_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscribers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(180) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed categories
INSERT INTO categories (id, slug, name, description, sort_order) VALUES
  (1, 'home-living', 'Home & Living', 'Thoughtful essentials for a calmer space', 1),
  (2, 'tech-accessories', 'Tech Accessories', 'Everyday gear designed to keep up', 2),
  (3, 'outdoor', 'Outdoor & Travel', 'Built for the road less traveled', 3),
  (4, 'apparel', 'Apparel', 'Comfort-first staples with clean lines', 4)
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), sort_order = VALUES(sort_order);

-- Seed products
INSERT INTO products
  (id, sku, slug, name, subtitle, description, category_id, price, compare_at_price, stock, image_url, badge, featured, active)
VALUES
  (1, 'NW-HM-001', 'nordic-ceramic-mug', 'Nordic Ceramic Mug', 'Matte stoneware · 350ml',
   'Hand-finished matte stoneware mug with a comfortable rounded handle. Microwave and dishwasher safe, glazed in a warm sand tone that fits any kitchen.',
   1, 24.00, 32.00, 86, '/assets/mug.svg', 'Bestseller', 1, 1),
  (2, 'NW-HM-002', 'linen-throw-blanket', 'Washed Linen Throw', '100% European flax · 130×170cm',
   'Breathable stonewashed linen that gets softer with every wash. Finished with hand-knotted fringes for an effortless, lived-in look.',
   1, 68.00, 85.00, 42, '/assets/blanket.svg', 'New', 1, 1),
  (3, 'NW-HM-003', 'minimal-desk-lamp', 'Arc Minimal Desk Lamp', 'Warm dimmable LED · Brushed brass',
   'A slim architectural silhouette with a 2700K dimmable LED strip. Touch control on the base, USB-C power, and a weighted stem that never tips.',
   1, 89.00, NULL, 30, '/assets/lamp.svg', '', 1, 1),
  (4, 'NW-TC-001', 'magSafe-wallet-stand', 'Modular Wallet Stand', 'Vegan leather · Magnetic',
   'A slim magnetic card holder that folds into a landscape stand. Holds three cards securely and works with any magnetic phone case.',
   2, 34.00, 42.00, 120, '/assets/wallet.svg', 'Bestseller', 1, 1),
  (5, 'NW-TC-002', 'travel-usb-c-hub', '7-in-1 USB-C Hub', '4K HDMI · 100W pass-through',
   'Aluminum unibody hub with HDMI 4K/60Hz, two USB-A 3.2 ports, USB-C data, SD/microSD readers and 100W power delivery.',
   2, 49.00, 59.00, 64, '/assets/hub.svg', '', 0, 1),
  (6, 'NW-OD-001', 'insulated-travel-bottle', 'Summit Insulated Bottle', '18/8 steel · 24h cold / 12h hot',
   'Double-wall vacuum insulated bottle with a leakproof flip cap and powder-coated grip. 750ml, BPA-free, fits standard cup holders.',
   3, 38.00, 46.00, 95, '/assets/bottle.svg', 'Bestseller', 1, 1),
  (7, 'NW-OD-002', 'packable-daypack', 'Transit Packable Daypack', '20L · Water-resistant ripstop',
   'Ultralight 20L daypack that packs into its own pocket. Padded laptop sleeve, hidden passport pocket and breathable mesh straps.',
   3, 72.00, NULL, 27, '/assets/backpack.svg', 'Limited', 0, 1),
  (8, 'NW-AP-001', 'heavyweight-cotton-tee', 'Heavyweight Cotton Tee', '240gsm organic cotton · Relaxed fit',
   'Cut from 240gsm combed organic cotton with a structured collar that holds its shape. Pre-shrunk, garment washed, built to last.',
   4, 32.00, 39.00, 140, '/assets/tee.svg', 'New', 1, 1),
  (9, 'NW-AP-002', 'merino-crew-socks', 'Merino Trail Crew Socks', 'Merino wool blend · 3-pack',
   'Cushioned merino blend with arch support and seamless toes. Naturally odor-resistant for long travel days and cool mornings.',
   4, 26.00, NULL, 110, '/assets/socks.svg', '', 0, 1),
  (10, 'NW-HM-004', 'cedar-diffuser-set', 'Cedar & Fig Diffuser Set', 'Reed diffuser · 200ml',
   'A warm, woody home fragrance with top notes of fig leaf and cedarwood. Includes six natural rattan reeds in a reusable amber glass vessel.',
   1, 45.00, 54.00, 51, '/assets/diffuser.svg', '', 0, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name), price = VALUES(price), stock = VALUES(stock), image_url = VALUES(image_url);

CREATE TABLE IF NOT EXISTS password_resets (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_resets_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  INDEX idx_password_resets_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id INT UNSIGNED NULL,
  action VARCHAR(64) NOT NULL,
  target VARCHAR(128) NOT NULL DEFAULT '',
  detail VARCHAR(500) NOT NULL DEFAULT '',
  ip VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Admin account is created by server/init-db.js (bcrypt hash) so the password
-- can be configured via ADMIN_EMAIL / ADMIN_PASSWORD in .env.
