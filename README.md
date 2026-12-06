# vCraft

A React application built with TanStack Start, TanStack Router, TypeScript, Vite, and Tailwind CSS.

## Development

Use Node.js 24 or later and Docker Desktop (Linux containers). Start Docker Desktop, then run:

```sh
npm ci
npm run dev:local
```

`dev:local` starts PostgreSQL 18 with Docker Compose, waits until it is healthy, applies all database migrations, and starts Vite at http://localhost:3000. The first run downloads the PostgreSQL image. If `.env` is missing, `db:up` creates it from `.env.example` with a generated database password. An existing `.env` is preserved; replace the example password if you copied it manually.

`DATABASE_URL` is the single source for the local database user, password, name, and port. Local Docker setup accepts `localhost` or `127.0.0.1` only. PostgreSQL is exposed on `127.0.0.1:5432` by default and stores data in the `vcraft_postgres_data` Docker volume, outside the source tree.

```sh
npm run db:up      # Start PostgreSQL and wait for readiness
npm run db:migrate # Apply pending migrations; safe to run again
npm run db:logs    # Follow PostgreSQL logs; Ctrl+C exits
npm run db:down    # Stop and remove the container; keep database data
```

Press Ctrl+C in the app terminal to stop Vite. PostgreSQL keeps running until `db:down` or Docker Desktop is stopped. Start again with `npm run dev:local`. The existing volume retains its original database credentials; changing `DATABASE_URL` alone does not change an initialized database's password. Do not delete the volume if you need its data.

### Existing PostgreSQL server

If you already run PostgreSQL locally or remotely, create an empty database owned by the vCraft database user, then set `DATABASE_URL` to that user's PostgreSQL connection URL. Docker is not required for this option.

```sql
CREATE ROLE vcraft LOGIN PASSWORD 'replace-with-your-password';
CREATE DATABASE vcraft OWNER vcraft;
```

Run those SQL statements from an administrator connection to PostgreSQL.

```sh
npm ci
cp .env.example .env
# Set DATABASE_URL in .env before continuing.
npm run db:migrate
npm run dev
```

Open http://localhost:3000.

### Demo data

After migrating a local database, `npm run db:seed` adds a fictional pottery village for testing: eight workshops around Bát Tràng, Giang Cao and Kim Lan with profiles, map locations and visiting hours, production batches with journals, fifteen products across every category, two customers, quote requests in every state (sent, bidding, accepted, in production, delivered, draft) and community notices. Photos come from `assets/photos` and are stored like uploaded images. All accounts use the `@demo.vcraft.test` domain and one shared password, written to `storage/demo-accounts.txt`; set `VCRAFT_SEED_PASSWORD` (at least 4 characters) to choose it. Running the command again does nothing; `npm run db:seed -- --reset` removes the previous demo data and its images, then seeds again. The script refuses a non-local `DATABASE_URL` unless `--allow-remote` is passed.

To test order pagination, run `npm run db:seed -- --orders`. It creates the demo accounts if needed and adds 18 retail orders and 18 quote requests between `khach1@demo.vcraft.test` and `menlam@demo.vcraft.test`. Repeating the command skips existing fixtures. Sign in with either account using the password in `storage/demo-accounts.txt`, open **Đơn hàng**, and select **Đã giao hàng**. The new fixtures include seven delivered orders of each type, so **Trang sau** appears after the first five.

## Build and checks

```sh
npm run build
npm run preview
npm run typecheck
npm run lint
npm run check
```

The build produces browser assets in `dist/client` and a server bundle in `dist/server`. Production deployment requires a hosting adapter for your target platform; see the [TanStack Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting).

## Application structure

- `src/router.tsx` creates a router for each request.
- `src/routes/__root.tsx` defines the HTML document, metadata, stylesheet, and shared layout.
- `src/routes/index.tsx` redirects to `/home`; `src/routes/home/` is the public home page.
- `src/components/home/` holds the home page sections, `src/components/overlays/` the drawer contents (product, artisan, batch, quote form), `src/components/ui/` shared pieces.
- The home page loads its products, workshops, figures, latest batch and map locations from the database (`src/server/home.ts`). `src/data/` keeps the hero and village-story imagery and the sample workshops still listed in the older admin allocation editor.
- `src/routes/api/` and `src/server/` handle sign-in, sessions, and quote requests. Quote drafts are stored in the customer’s account; `src/lib/storage.ts` only keeps sent-request receipts on the visitor’s device.
- `src/lib/motion.ts` and the tokens at the top of `src/styles.css` are the single source for motion, color and type.
- `assets/photos/` is the image registry: any `.webp` dropped there is picked up by key (see `src/data/images.ts`).
- `src/routeTree.gen.ts` is generated automatically by the Start plugin.

Start supplies the default client hydration and server rendering entry points. File routes live in `src/routes`; the Start plugin handles route generation and code splitting.

### Data access

Server code uses the interfaces in `src/server/db/contract.ts` for parameterized queries and transactions. The PostgreSQL adapter in `src/server/db/postgres.ts` owns the `pg` pool, transaction lifecycle, transaction-scoped locks, and translation of unique constraint errors.

PostgreSQL is the supported database engine. Switching engines would require a new adapter and changes to the SQL in server modules and migrations, including JSONB and array queries and row locking.

## Sign-in and registration

Run `npm run db:migrate` when upgrading an existing installation to enable artisan registration and the artisan workspace. Existing accounts and sessions carry forward.

On `/signup`, choose `Khách hàng` (customer) or `Nghệ nhân` (artisan), then complete the registration form. Signup signs you in automatically. `/login` accepts all account roles. Customers go to `/account`, artisans to `/artisan`, and admins to `/admin`.

The buyer dashboard opens to **Đơn hàng**, where customers can find retail orders, quote requests, and drafts. Under **Tài khoản**, buyers can edit their name, login email, or password. Changing the email or password requires the current password and signs out other sessions. Email changes use migration `017-account-email-updates.sql` to keep orders and quotes linked to the account.

`/artisan` is a dashboard with **Tổng quan**, **Tài khoản**, **Yêu cầu báo giá**, **Đơn hàng**, **Sản phẩm**, **Lô sản xuất** and **Hồ sơ xưởng**. In **Tài khoản**, artisans can edit their name, change their login email, or change their password. Changing the login email or password requires the current password and signs out other sessions. Run `npm run db:migrate` on existing installations to add support for changing the login email (migration `017-account-email-updates.sql`). The overview shows, for the last 30 days, 90 days or 12 months: revenue from delivered wholesale and retail orders, requests received, response and win rates, offered price compared with the buyer's target, product page views and QR scans, monthly charts, demand by category, a to-do list (unanswered requests, orders to start or finish, orders without a progress update this week, hidden or incomplete products, profile gaps), upcoming deliveries and notices from the village board. **Tải CSV đơn hàng** downloads the workshop's requests and orders (`/api/artisan-orders`).

In **Đơn hàng**, the chosen workshop posts progress updates (stage, percent, note and up to four photos). The first update moves an accepted order to in production. Customers see the timeline on their quote in `/account`.

Each product also has a minimum order, an optional lead time, a stock status (in stock, made to order, out of stock), an optional quantity on hand and a **Tạm ẩn** switch that removes it from public pages without deleting it. The product page shows the minimum order, stock status and lead time. Product and batch pages count one view per browser per day; QR codes now carry `?qr=1` so batch pages opened from a printed code also count as scans (codes printed earlier count as views only).

The bell in `/artisan`, `/admin` and `/account` shows in-app notifications: new requests for invited workshops, new offers, chosen offers, production started, progress updates and delivery for customers, artisan approval, moderation decisions, targeted notices, and new artisan registrations for admins.

Artisans save their workshop profile in `/artisan`, create production batches, then publish products in `/products`. Every product has a category (**Phân loại**) from the same list as the quote form, and `/products` can be filtered by it. In **Hồ sơ xưởng**, **Loại sản phẩm xưởng nhận làm** lists the categories the workshop accepts and **Trải nghiệm cho khách** describes an optional visitor activity. Run `npm run db:migrate` to add these fields (migration `012-drafts-and-matching.sql`); products published earlier have no category until the artisan edits them. Workshop, product and milestone photos are uploaded from the device; an existing HTTPS image link is still accepted. Workshop information and certificate details are provided by the artisan.

### Image uploads

Approved artisans upload JPG, PNG, WebP, AVIF or GIF images up to 10 MB each, one request per image to `POST /api/uploads`. The server checks the file with sharp, applies the EXIF orientation, removes metadata such as GPS location, and stores two WebP files: `large.webp` (up to 1600 px) and `thumb.webp` (up to 480 px). They are served from `/images/<id>/large.webp` and `/images/<id>/thumb.webp` with a one-year immutable cache. Product lists, timelines and workshop galleries use the thumbnail. Each account can upload 120 images per hour.

Files are written to `storage/uploads` in the working directory, which Git ignores. Set `UPLOAD_DIR` to keep them elsewhere, for example on a persistent volume in production. Run `npm run db:migrate` to add the `uploaded_images` table (migration `011-uploaded-images.sql`).

### Production batches and QR codes

A production batch holds the production journal: an ordered list of milestones, each with a stage, a date, a note and up to four proof photos. Every product belongs to one batch, so products from the same batch share one journal and one QR code. Each batch gets a public code such as `LO-7K3M9Q2X` and a page at `/batches/LO-7K3M9Q2X` that tells the batch's story from the first milestone. The server generates the QR code (SVG) for that page; artisans download it from `/artisan` to print on labels.

The QR code encodes an absolute address. Set `VCRAFT_ORIGIN` to the public site address (for example `https://vcraft.example.com`) so printed codes open from a phone; otherwise the address comes from the incoming request, which is `localhost` during local development. Migration `010-production-batches.sql` moves each existing product's journal into its own batch, so run `npm run db:migrate` when upgrading.

In **Hồ sơ xưởng**, approved artisans can select a suggested address or drop a pin on the map. **Lưu hồ sơ xưởng** publishes the selected location on the homepage map, which shows only approved workshops. Selecting a pin or a list entry opens a popup on the pin with the workshop's status, hours, address, visitor activity, accepted categories, a link to its products and directions in OpenStreetMap. **Có trải nghiệm làm gốm** filters to workshops that filled in **Trải nghiệm cho khách**. Run `npm run db:migrate` to add location and visiting-hour fields to existing workshop profiles.

Use **Giờ đón khách** in the same profile to set visiting days and hours, or choose **Chỉ đón khách theo hẹn**. The homepage map displays the saved hours and uses Vietnam time for its open-now filter.

Customers can buy single items at the listed price. On a product page, **Đặt mua** opens a form for the quantity (up to 50 per retail order and no more than the available stock; out-of-stock products cannot be ordered) and the delivery contact. The order goes straight to that workshop with no bidding, and payment is on delivery. A tracked quantity is reserved when the order is placed and returned if the customer cancels before confirmation or the workshop declines. In **Đơn hàng**, the workshop confirms with a delivery date or declines with a reason, posts progress updates and marks the order delivered; the customer follows it under **Đơn mua lẻ** in `/account` and gets notifications at each step. Retail revenue is included in the artisan overview and CSV export. Run `npm run db:migrate` to add retail orders (migration `016-retail-orders.sql`). The home page section **Cách mua** explains the two ways to buy: single items at the listed price, or wholesale and custom orders through quote requests.

Signed-in customers can write a quote request from `/account`. **Lưu bản nháp** stores the request in the account as a draft (state `draft`): fields may still be empty, the draft is listed under **Bản nháp chưa gửi** in `/account`, and it can be reopened with **Tiếp tục soạn** or deleted. Drafts are not sent to artisans and do not appear in admin lists or statistics. Sending checks every field and delivers the request to the suitable workshops: approved artisans whose profile accepts the requested category, who have published a product in that category, or who own the product being asked about. If no workshop matches, the request goes to every approved artisan account, including artisans without a workshop profile; the confirmation tells the customer which case applied and how many workshops received it. An artisan can offer the proposed unit price and completion date, revise them, or decline. Declined requests can be hidden from the artisan's inbox and restored while bidding remains open. The buyer can accept one offer in `/account`, and the selected artisan updates the order to in production and then delivered. The admin allocation editor still handles earlier requests.

In `/account`, retail orders and quote requests have separate status filters. For both order types, buyers find completed deliveries under **Đã giao hàng** after the workshop selects **Đánh dấu đã giao hàng**. Migration `019-remove-shipping-status.sql` returns any orders still in the former shipping state to the active order list so the workshop can mark them delivered when they arrive.

### Splitting a wholesale order across workshops

Run `npm run db:migrate` to apply `023-multi-workshop-allocations.sql`. In `/admin?tab=quotes`, the board can split a new request among at least two approved workshops with active offers. Quantities must add up to the request's full quantity. The proposal snapshots each workshop's offered unit price and completion date and can be revised or withdrawn until the buyer accepts it in **Đơn mua của tôi**. The buyer can instead choose a single offer. Changed or expired offers require the board to refresh the proposal before acceptance.

Accepted allocations are locked. Each workshop sees its own allocated quantity, updates its own production milestones, and marks its own part delivered. The parent order becomes delivered only when all parts have arrived. Revenue is recorded for each delivered part at its accepted price and delivery time; village-wide order counts count the shared wholesale request once. Existing single-workshop orders and older allocation requests are preserved.

With the app running on port 3000, `npm run test:allocations` checks board and buyer permissions, exact quantities, concurrent edits, stale offers, locked accounts, per-workshop progress, partial delivery, revenue, dashboards and CSV. Fixtures are temporary and removed afterward.

## Revenue and available stock

### Cart and product choices

Buyers can add different products and **Bộ / phiên bản** choices to `/cart`, change quantities, and checkout once with one recipient address. A cart can span workshops; each line keeps its own order status and delivery progress. Payment remains cash on delivery. Guests can build a cart on the current browser, and the cart survives sign-in. The app rechecks live prices and inventory before placing the entire cart in one transaction; a changed price or unavailable item requires review before retrying. A pending checkout keeps the same idempotency key across page reloads in the current tab to prevent duplicate orders after a lost response.

Every signed-in role can buy, including admins and artisans (regardless of workshop approval status). **Đơn mua của tôi** at `/account` shows only the account's own purchases and quote requests; admin and workshop panels link to this page and the cart. Selling actions still require an approved artisan and ownership of the workshop's order. Locked accounts cannot purchase. Admin account settings remain in the audited admin panel.

In the artisan product form, **+ Thêm bộ / phiên bản** adds independently priced and stocked choices (for example, a 22-piece set and a 36-piece set). Stock quantities count sellable sets/choices. They are not component-product bundles. Catalog fields summarize active choices using their lowest price and combined ready stock. Removing a choice stops new sales while preserving existing order snapshots and stock returns. Workspace forms reject stale inventory revisions after stock changes.

When converting an existing single-choice product to multiple choices, finish or cancel any older orders that still reserve its original stock first. The form explains this requirement instead of mixing the old reserved stock into new choices.

Migrations `021-cart-and-product-variants.sql` and `022-inventory-version.sql` add these features. Run `npm run db:migrate` before starting the updated app. `npm run test:revenue` also checks atomic multi-workshop checkout, variant stock, price changes, retired choices, concurrent buyers, and stale inventory forms.

Revenue is recognized only after an order is **delivered**, for both retail and wholesale orders. Placed, accepted, confirmed, in-production, cancelled, and declined orders do not contribute revenue. Amounts use the unit price and quantity saved in the order or accepted offer, so later product-price edits do not change historical revenue.

Run `npm run db:migrate` to apply `020-delivery-revenue.sql`. New deliveries record `delivered_at` once. Period comparisons and monthly charts use this timestamp in Vietnam time. Existing delivered orders without a recorded delivery date remain in **total all-time revenue** and are clearly flagged; they are excluded from dated period and monthly figures until their actual delivery date is known. Closed-deal value is a separate order-book figure, not recognized revenue. The admin overview, workshop overview, performance rankings, and CSV exports use the same delivered-sales source.

In **Sản phẩm**, workshops enter **Số lượng sẵn có để bán** when choosing **Còn hàng**. Public product pages, catalogs, and retail order forms show the full available quantity separately from the per-order limit. Legacy products without a quantity display **Chưa cập nhật**; made-to-order products do not claim ready stock. Placing a tracked order reserves stock; cancelling or declining returns it once.

With the local app running on port 3000, run `npm run test:revenue` to check retail and wholesale lifecycles, concurrent retries, price snapshots, delivery timestamps, period boundaries, all-time and undated revenue, dashboard agreement, and CSV totals. The checks create temporary local fixtures and remove them afterward.

## Admin setup

`/admin` opens on **Tổng quan**, a dashboard computed from the database: key figures for the last 30 days, 90 days or 12 months compared with the previous period, quote stages, monthly requests and delivered revenue, demand by product type and budget, artisan responses, top artisans, upcoming delivery deadlines and an admin to-do list. **Tải báo cáo** downloads the figures as CSV. The separate closed-deal figures describe accepted offers rather than recognized revenue; older allocation requests without a recorded unit price have no monetary value. The search box in the top bar finds quote requests by contact name, organization, email, phone, product type or full `YC-…` code.

New artisan registrations wait for approval. In `/admin`, open **Hộ gia đình** and verify that the applicant is a local craft household before approving the account. Approval grants workshop access and makes its listings eligible for public display. Accounts created before the approval workflow also start in **Chờ duyệt** when migrating.

**Kiểm duyệt** lets admins hide a product or a whole workshop from public pages with a reason. The artisan is notified and sees the reason in the workspace; saving an edit sends the item back for review, shown first in the queue with a badge in the sidebar. **Hiệu suất xưởng** compares every approved workshop over 30 days, 90 days or 12 months: invitations, response rate, average time to first response, win rate, revenue, deliveries and product views, sortable by column, with a warning list of workshops that left requests unanswered for more than three days. Response time is recorded from migration `015-response-time.sql` onward. **Cài đặt** edits the product categories and budget levels used by the quote form, product form, workshop profile and catalog filters; renaming a category also updates products and workshop profiles that used the old name, and `Chưa xác định` is always kept as a budget. In **Tin cộng đồng**, a notice can be sent to everyone (public news page) or only to artisans, optionally only those who make selected categories; targeted notices appear on the artisan overview and notify the matching workshops when first published.

**Tài khoản** lists every account with its role, status, last sign-in, open sessions and activity, filtered by name, email, workshop, role or status. Admins can lock and unlock another account (locking signs it out at once; a locked account sees a clear message at sign-in), sign out all of its sessions, reset its password, grant admin rights to a customer account, revoke admin rights, and create a new admin account. Reset and new-account passwords are generated by the server and shown once. To change your own password, select **Đổi mật khẩu** on your account card and enter your current password. Saving keeps this browser signed in and ends your other sessions. The last active admin cannot be locked or demoted. Every account action, artisan review and notice save is recorded in **Nhật ký quản trị** on the same tab. Run `npm run db:migrate` to add the account fields and the audit log (migration `013-account-admin.sql`), and the workshop tools above (migrations `014-workshop-tools.sql` and `015-response-time.sql`). A locked account's workshop and products are hidden from public pages.

In **Tin cộng đồng**, save or publish notices about material prices, power outages, and support policies. Published notices appear at `/community-news`. **Yêu cầu báo giá** contains the existing wholesale allocation workflow.

Create an admin from the repository root. In Bash, enter a password of at least 4 characters when prompted.

```bash
read -rs -p 'Admin password: ' VCRAFT_SETUP_PASSWORD; printf '\n'
printf '%s' "$VCRAFT_SETUP_PASSWORD" | npm run admin:create -- admin@example.com
unset VCRAFT_SETUP_PASSWORD
```

Start the app with `npm run dev` and open [the admin page](http://localhost:3000/admin). Run the same command with an existing email to reset its password and revoke that account’s active sessions.

Visitors can submit quote requests without an account. Admins can review contact and order details, update each request’s status, and split its quantity across workshops. The available workshops come from the exhibition’s demo dataset. Old browser-only demo requests stay on their original device.

### Import from SQLite

If you have an existing vCraft SQLite database, stop the old app so all writes are included. After running `npm run db:migrate` against PostgreSQL, import the file:

```sh
npm run db:import-sqlite -- var/vcraft.sqlite
```

The import preserves admin password hashes, quote IDs, statuses, and workshop allocations. It can be rerun and skips emails and quote IDs already present in PostgreSQL. Admins sign in again after the move. Browser-only quote drafts and demo receipts are still stored on their original device.

### Production configuration

Set `DATABASE_URL` in the Node server environment and run `npm run db:migrate` with a role that can create tables in the target schema. The server uses PostgreSQL for accounts, sessions, and quote requests. Serve the app over HTTPS for production session cookies. If a reverse proxy changes the request origin seen by Node, set `VCRAFT_ORIGIN` to the public origin, such as `https://vcraft.example.com`, without a trailing slash.

Map tiles come from `tile.openstreetmap.org`; if that server cannot be reached (some Vietnamese ISP resolvers do not resolve it), the maps switch automatically to `tile.openstreetmap.de`, which serves the same OpenStreetMap style. Address suggestions use Photon with OpenStreetMap data. The default Photon demo endpoint is for light traffic. Set `VCRAFT_GEOCODER_URL` to a private Photon `/api/` endpoint for higher traffic.

## Server features

Import `createServerFn` from `@tanstack/react-start` to define server functions and call them from route loaders or components. API routes use `server.handlers` in `createFileRoute` and return standard `Response` objects.

See the official [server functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions) and [server routes](https://tanstack.com/start/latest/docs/framework/react/guide/server-routes) guides.

## Repository skills

`AGENTS.md` requires the locally installed Intent CLI for skill discovery before substantial edits. Intent is currently absent; restore the project's intended tooling before using that workflow.
