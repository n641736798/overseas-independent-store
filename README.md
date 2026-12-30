# Overseas Independent Store（海外独立站）

可直接部署的 DTC 独立站：英文商城前台 + 管理后台，全部商品、客户、订单、库存、订阅与审计数据由 **MySQL 8.0** 存储。支持 HTTPS 自动证书、Stripe 真实支付、SMTP 事务邮件、限流、备份与 Docker 一键部署。

## 技术栈

- 后端：Node.js 18+ / Express 4 / mysql2（连接池 + 事务 + 行锁）/ JWT + HttpOnly Cookie / bcryptjs / helmet / express-rate-limit
- 前端：原生 HTML + CSS + JavaScript（无需构建工具）
- 数据库：MySQL 8.0（utf8mb4，InnoDB，外键约束）
- 部署：Caddy 2（自动 Let's Encrypt）+ Docker Compose；可选 Stripe Checkout、SMTP

## 功能

**前台商城**
- 响应式英文界面：分类、搜索、排序、商品详情、SEO（robots.txt / sitemap.xml）
- 购物车（localStorage）、满 $99 免运费
- 结账：服务端核价、库存行锁保护；`PAYMENT_MODE=demo` 演示下单，`PAYMENT_MODE=stripe` 跳转 Stripe Checkout 并在验签 webhook 中原子扣库存、必要时自动退款
- 订单查询、用户注册/登录/登出、忘记密码重置、历史订单
- 邮件订阅、Cookie 同意条、隐私政策 / 服务条款页

**后台管理（`/admin`）**
- 管理员登录（限流 + HttpOnly Cookie / Bearer 双会话）
- 概览统计、商品增删改查（软删除）、订单状态机流转、取消订单自动回补库存、订阅列表、操作审计日志

## 快速开始（本地 HTTP）

```bash
npm install
mysql -u root -p < schema.sql       # 建库、账号、表与示例数据
cp .env.example .env                # 修改 DB_* / ADMIN_* / JWT_SECRET
npm run init-db                     # 创建管理员账号
npm start
```

- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin
- 健康检查：http://localhost:3000/api/health

Windows 可双击 `start.bat`；旧库升级执行 `mysql -u root -p < schema.sql` 后 `npm run init-db`，会自动补齐新增字段与表。

## 升级到 HTTPS（三种方案）

### 方案 A：Caddy 反向代理（推荐，生产自动续期证书）

1. 服务器开放 80 / 443，域名 A 记录指向服务器，仅让 Node 监听内网：
   ```bash
   PORT=3000 NODE_ENV=production npm start
   ```
2. 编辑 `Caddyfile` 中的域名，或设置环境变量 `SITE_DOMAIN=shop.example.com`，运行 Caddy：
   ```bash
   SITE_DOMAIN=shop.example.com caddy run --config Caddyfile
   ```
3. `.env` 设置 `NODE_ENV=production`、`FORCE_HTTPS=1`、`APP_URL=https://shop.example.com`。

Caddy 自动向 Let's Encrypt 申请并续期证书，HTTP 请求会被 308 重定向到 HTTPS，应用自身输出 HSTS 与安全响应头。

### 方案 B：Docker Compose 一键上线（MySQL + App + Caddy）

```bash
# .env 中设置 SITE_DOMAIN、APP_URL、DB_ROOT_PASSWORD、DB_PASSWORD、ADMIN_EMAIL、ADMIN_PASSWORD、JWT_SECRET
docker compose up -d --build
docker compose logs -f app
```

`docker/init.sql` 由 `npm run init:docker` 从 `schema.sql` 生成；数据库不映射宿主机端口，Caddy 暴露 80/443 并自动管理证书。应用容器启动时会自动执行 `init-db.js --admin-only`，用 `.env` 中的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 创建或更新管理员账号。

### 方案 C：本地开发 HTTPS（Node 直启自签证书）

```bash
npm run cert:dev                    # 生成 certs/dev-key.pem 与 dev-cert.pem
SSL_KEY=./certs/dev-key.pem SSL_CERT=./certs/dev-cert.pem npm start
```

Windows 可直接双击 `start-https.bat`。自签证书浏览器会提示「不安全」，仅用于本地调试；生产必须用方案 A 或 B 的 Let's Encrypt 证书。

## 上线前检查清单

| 项目 | 状态 / 操作 |
|---|---|
| HTTPS + HSTS | Caddy 自动证书；`APP_URL=https://...`、`FORCE_HTTPS=1` |
| 密钥与口令 | 替换 `JWT_SECRET`（≥32 位随机）、`DB_PASSWORD`、`ADMIN_PASSWORD`、`DB_ROOT_PASSWORD`；生产启动会强制校验 |
| 真实支付 | `PAYMENT_MODE=stripe`，配置 `STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`，Stripe 后台添加 webhook `https://域名/api/webhooks/stripe` 并订阅 `checkout.session.completed`、`checkout.session.expired` |
| 事务邮件 | 配置 `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM`，启用订单确认与密码重置邮件 |
| 数据库备份 | `bash scripts/backup.sh` 或 `backup.bat`，保留 14 天；加入 crontab / 任务计划程序 |
| 法律合规 | 填写 `public/privacy.html` 与 `public/terms.html` 中的主体、邮箱、退货政策、适用法律，并经律师审核 |
| 商品图片 | 将 SVG 占位素材替换为真实图片与 CDN/对象存储 URL |
| 监控告警 | 以 `/api/health` 做探针；`logs/access-*.log`、`logs/error-*.log`、`logs/audit-*.log` 接入日志收集 |
| CI | `.github/workflows/ci.yml` 在 push/PR 时自动跑语法检查、冒烟与多轮 E2E |

## 验证

```bash
npm test                      # 快速冒烟测试
ROUNDS=5 npm run test:e2e     # 多轮端到端测试（注册/登录、管理员增删改、下单、库存并发、订单状态）
npm run cert:dev              # 首次运行生产化测试前生成本地自签证书
npm run test:prod             # 安全头/Cookie/密码重置/取消回补/HSTS/HTTP→HTTPS/直启 TLS 共 31 项
```

## 主要 API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | MySQL 连接状态（探针） |
| GET | `/api/config` | 店铺配置、支付模式与分类 |
| GET | `/api/products` / `/api/products/:slug` | 商品列表与详情 |
| POST | `/api/orders` | 创建订单（demo 扣库存；stripe 返回 checkoutUrl） |
| GET | `/api/orders/:orderNo?email=` | 查询订单（限流防枚举） |
| POST | `/api/newsletter` | 邮箱订阅 |
| POST | `/api/auth/register` / `login` / `logout` | 用户注册、登录、登出 |
| POST | `/api/auth/forgot-password` / `reset-password` | 密码重置 |
| GET | `/api/auth/me` / `orders` | 当前用户与历史订单 |
| POST | `/api/admin/login` / `logout` | 管理员登录登出（限流） |
| GET/POST/PUT/DELETE | `/api/admin/products` | 商品管理 |
| GET | `/api/admin/orders` / `orders/:id` | 订单列表与明细 |
| PATCH | `/api/admin/orders/:id/status` | 状态机流转，取消自动回补库存 |
| GET | `/api/admin/overview` / `subscribers` / `audit-logs` | 统计、订阅、审计日志 |
| POST | `/api/webhooks/stripe` | Stripe 验签回调（原始 body） |
