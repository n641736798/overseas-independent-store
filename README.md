# Overseas Independent Store（海外独立站）

一个可直接部署运行的海外独立站（DTC / cross-border e-commerce），前端英文商城 + 后台管理，所有商品、订单、库存、订阅数据均由 **MySQL 8.0** 存储，无第三方支付依赖，适合作为独立站起步项目或二次开发底座。

## 技术栈

- 后端：Node.js 18+ / Express 4 / mysql2（连接池 + 事务）/ JWT / bcryptjs
- 前端：原生 HTML + CSS + JavaScript（无需构建工具，开箱即用）
- 数据库：MySQL 8.0（utf8mb4，InnoDB，外键约束）

## 功能

**前台商城**
- 英文响应式界面：Hero、分类筛选、关键词搜索、排序、商品详情弹窗
- 购物车（localStorage 持久化）、数量调整、满 $99 免运费自动计算
- 结账下单：服务端重新核价与校验库存，MySQL 事务写入 `orders` / `order_items` 并原子扣减库存
- 订单查询：凭订单号 + 下单邮箱查询状态与明细
- 邮件订阅（Newsletter）
- 用户注册 / 登录（bcrypt + JWT），登录后可在「Account」查看自己的历史订单，结账时自动带出资料并关联订单

**后台管理（`/admin`）**
- 管理员登录（bcrypt 校验 + JWT，12 小时有效）
- 数据概览：销售额、订单数、在售商品、订阅数
- 商品管理：新增 / 编辑 / 隐藏（软删除，保留历史订单关联）
- 订单管理：按状态筛选、查看明细、更新订单状态
- 订阅用户列表

## 目录结构

```
├── schema.sql              # MySQL 建库、建账号、建表与示例数据
├── .env.example            # 环境变量模板
├── server/
│   ├── index.js            # Express 入口与中间件
│   ├── db.js               # MySQL 连接池与事务封装
│   ├── init-db.js          # 初始化 / 更新管理员账号
│   └── routes/
│       ├── store.js        # 前台 API
│       └── admin.js        # 后台 API
├── public/
│   ├── index.html          # 商城首页
│   ├── admin.html          # 后台页面
│   ├── css/                # 样式
│   ├── js/                 # 前端逻辑
│   └── assets/             # SVG 商品插画
├── test/smoke.js           # API 冒烟测试
└── start.bat               # Windows 一键启动
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 初始化 MySQL

确保本机 MySQL 8.0 已启动，然后用有建库权限的账号执行：

```bash
mysql -u root -p < schema.sql
```

脚本会创建 `overseas_store` 数据库、专用账号 `store_app`、全部数据表以及 4 个分类 / 10 件示例商品。

复制环境变量模板：

```bash
cp .env.example .env
```

按需修改 `.env` 中的 `DB_*`、`ADMIN_EMAIL`、`ADMIN_PASSWORD`、`JWT_SECRET`（生产环境务必更换密码与密钥）。

创建后台管理员账号（密码取 `.env` 中的 `ADMIN_PASSWORD`，使用 bcrypt 加密存库）：

```bash
npm run init-db
```

> 若 root 设置了密码，可执行 `DB_ADMIN_PASSWORD=你的root密码 npm run init-db`（Windows PowerShell 用 `$env:DB_ADMIN_PASSWORD="..."`）。

### 3. 启动

```bash
npm start
```

- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin
- 健康检查：http://localhost:3000/api/health

Windows 也可直接双击 `start.bat`。

### 4. 验证

```bash
npm test                      # 快速冒烟测试
ROUNDS=5 node test/e2e.js     # 多轮端到端测试（注册/登录、管理员增删改、下单、库存并发、订单状态）
```

> 旧库升级：`mysql -u root -p < schema.sql` 后再执行 `npm run init-db`，会自动补齐 `customers` 表和 `orders.customer_id` 字段。

`test/e2e.js` 每轮结束会自动清理测试产生的数据，不会污染演示数据。

## 主要 API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | MySQL 连接状态 |
| GET | `/api/config` | 店铺配置与分类 |
| GET | `/api/products` | 商品列表（category / q / sort / page / limit） |
| GET | `/api/products/:slug` | 商品详情 |
| POST | `/api/orders` | 创建订单（事务 + 扣库存） |
| GET | `/api/orders/:orderNo?email=` | 查询订单 |
| POST | `/api/newsletter` | 邮箱订阅 |
| POST | `/api/auth/register` | 用户注册 |
| POST | `/api/auth/login` | 用户登录 |
| GET | `/api/auth/me` | 当前用户信息 |
| GET | `/api/auth/orders` | 当前用户的订单 |
| POST | `/api/admin/login` | 管理员登录 |
| GET/POST/PUT/DELETE | `/api/admin/products` | 商品管理 |
| GET | `/api/admin/orders` | 订单列表 |
| PATCH | `/api/admin/orders/:id/status` | 更新订单状态 |
| GET | `/api/admin/overview` | 统计概览 |
| GET | `/api/admin/subscribers` | 订阅列表 |

## 部署提示

- 生产环境设置 `NODE_ENV=production`，更换 `DB_PASSWORD`、`ADMIN_PASSWORD`、`JWT_SECRET`，并用 HTTPS。
- 订单目前为「待付款 / 演示下单」状态，未接真实支付网关；接入 Stripe / PayPal 时，在支付成功回调中把 `orders.status` 更新为 `paid`。
- 图片使用本地 SVG 占位素材，可替换为 CDN 或对象存储地址（修改 `products.image_url`）。
