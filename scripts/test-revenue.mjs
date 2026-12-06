import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// Integration checks against the local database and the running local app.
const connection = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost')
if (!['localhost', '127.0.0.1', '[::1]'].includes(connection.hostname)) {
  throw new Error('Revenue tests require a local DATABASE_URL.')
}
const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({
  root,
  cacheDir: fileURLToPath(
    new URL('../node_modules/.cache/vcraft/revenue-test-vite', import.meta.url),
  ),
  configFile: false,
  appType: 'custom',
  resolve: {
    alias: { '#': fileURLToPath(new URL('../src', import.meta.url)) },
  },
  server: { middlewareMode: true },
  logLevel: 'error',
})
let db
const token = randomUUID()
const marker = `Revenue test ${token}`
const owner = `${token}.artisan@revenue-test.invalid`
const buyer = `${token}.buyer@revenue-test.invalid`
const blocked = `${token}.blocked@revenue-test.invalid`
const secondOwner = `${token}.second@revenue-test.invalid`
const workshopId = randomUUID()
const secondWorkshopId = randomUUID()
const batchId = randomUUID()
const productId = randomUUID()
const quoteId = randomUUID()
const blockedQuoteId = randomUUID()
const invitationId = randomUUID()
const roleQuoteIds = []

function parseCsv(text) {
  const rows = []
  let row = []
  let value = ''
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"'
        index++
      } else quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(value)
      value = ''
    } else if (char === '\n' && !quoted) {
      row.push(value.replace(/\r$/, ''))
      rows.push(row)
      row = []
      value = ''
    } else value += char
  }
  return rows
}

try {
  const modules = await Promise.all([
    vite.ssrLoadModule('/src/server/db.ts'),
    vite.ssrLoadModule('/src/server/revenue.ts'),
    vite.ssrLoadModule('/src/server/admin-stats.ts'),
    vite.ssrLoadModule('/src/server/artisan-stats.ts'),
    vite.ssrLoadModule('/src/server/performance.ts'),
    vite.ssrLoadModule('/src/server/retail-orders.ts'),
    vite.ssrLoadModule('/src/server/quotation-actions.ts'),
    vite.ssrLoadModule('/src/server/password.ts'),
    vite.ssrLoadModule('/src/server/artisan-store.ts'),
    vite.ssrLoadModule('/src/server/catalog.ts'),
    vite.ssrLoadModule('/src/server/retail-checkout.ts'),
  ])
  const [
    database,
    revenue,
    admin,
    artisan,
    performance,
    retail,
    wholesale,
    passwords,
    products,
    catalog,
    checkout,
  ] = modules
  db = database.database()
  const baseline = await revenue.getRevenueStats('30d')
  const password = randomBytes(24).toString('hex')
  const hash = await passwords.hashPassword(password)
  await db.query(
    `INSERT INTO accounts (email, password_hash, role, display_name, artisan_status, disabled_at)
     VALUES ($1, $4, 'artisan', $5, 'approved', NULL),
       ($2, $4, 'customer', $5, NULL, NULL),
       ($3, $4, 'artisan', $5, 'approved', CURRENT_TIMESTAMP)`,
    [owner, buyer, blocked, hash, marker],
  )
  const productType = (await catalog.getCatalog()).productTypes[0]
  assert(productType, 'Configure at least one product category before testing')
  await db.query(
    `INSERT INTO artisan_workshops (id, account_email, name, history, photo_urls, certificates, product_types)
     VALUES ($1, $2, $3, $3, '{}', '', ARRAY[$4::text])`,
    [workshopId, owner, marker, productType],
  )
  const calendar = (
    await db.query(`SELECT
    to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS month,
    to_char((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7, 'YYYY-MM-DD') AS due,
    ((date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
      + interval '30 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS boundary`)
  ).rows[0]
  await db.query(
    `INSERT INTO production_batches (id, workshop_id, code, name, journal)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      batchId,
      workshopId,
      `LO-${token.slice(0, 8).toUpperCase()}`,
      marker,
      JSON.stringify([
        { stage: 'Hoàn thiện', date: calendar.due, note: '', photoUrls: [] },
      ]),
    ],
  )
  const product = {
    id: productId,
    name: marker,
    description: marker,
    price: 12345,
    photoUrl: 'https://example.invalid/revenue-test.webp',
    batchId,
    productType,
    minOrder: 1,
    leadTimeDays: 7,
    stockStatus: 'in-stock',
    stockQuantity: 10,
    hidden: false,
  }
  assert.equal(await products.saveArtisanProduct(owner, product), 200)
  const amount = 12345 * 2
  const wholesaleAmount = 7777 * 3
  const orderId = randomUUID()
  const order = {
    id: orderId,
    productId,
    quantity: 2,
    contact: {
      name: marker,
      phone: '0901234567',
      address: marker,
      note: marker,
    },
  }
  const duplicate = await Promise.all([
    retail.placeRetailOrder(buyer, order),
    retail.placeRetailOrder(buyer, order),
  ])
  assert.deepEqual(duplicate.map((result) => result.status).sort(), [200, 201])
  assert.equal(
    (
      await db.query(
        'SELECT stock_quantity FROM artisan_products WHERE id=$1',
        [productId],
      )
    ).rows[0].stock_quantity,
    8,
  )
  assert.equal(
    (await revenue.getRevenueStats('30d')).allTimeValue,
    baseline.allTimeValue,
  )
  // An old order delivered today belongs to today's revenue, at its original price.
  await db.query(
    `UPDATE retail_orders SET created_at=CURRENT_TIMESTAMP-interval '60 days' WHERE id=$1`,
    [orderId],
  )
  await db.query('UPDATE artisan_products SET price=99999 WHERE id=$1', [
    productId,
  ])
  assert.equal(
    await retail.actOnRetailOrder(owner, {
      action: 'confirm',
      id: orderId,
      completionDate: calendar.due,
    }),
    200,
  )
  assert.equal((await revenue.getRevenueStats('30d')).value, baseline.value)
  assert.equal(
    await retail.actOnRetailOrder(owner, { action: 'start', id: orderId }),
    200,
  )
  assert.equal((await revenue.getRevenueStats('30d')).value, baseline.value)
  assert.deepEqual(
    await Promise.all([
      retail.actOnRetailOrder(owner, { action: 'deliver', id: orderId }),
      retail.actOnRetailOrder(owner, { action: 'deliver', id: orderId }),
    ]),
    [200, 200],
  )
  const deliveredAt = (
    await db.query('SELECT delivered_at FROM retail_orders WHERE id=$1', [
      orderId,
    ])
  ).rows[0].delivered_at
  assert(deliveredAt)
  assert.equal(
    (await revenue.getRevenueStats('30d')).value,
    baseline.value + amount,
  )
  for (const action of ['cancel', 'decline']) {
    const id = randomUUID()
    assert.equal(
      (await retail.placeRetailOrder(buyer, { ...order, id, quantity: 1 }))
        .status,
      201,
    )
    assert.equal(
      action === 'cancel'
        ? await retail.cancelRetailOrder(buyer, id)
        : await retail.actOnRetailOrder(owner, { action, id, reason: marker }),
      200,
    )
  }
  assert.equal(
    (await revenue.getRevenueStats('30d')).value,
    baseline.value + amount,
  )
  const request = {
    name: marker,
    organization: marker,
    email: buyer,
    phone: '0901234567',
    productType: marker,
    quantity: 3,
    deadline: calendar.due,
    targetUnitPrice: 7777,
    budget: 'Chưa xác định',
    customization: marker,
    productId,
  }
  await db.query(
    `INSERT INTO quotes (id, buyer_email, request, flow_state, created_at)
     VALUES ($1, $2, $3, 'sent', CURRENT_TIMESTAMP-interval '60 days')`,
    [quoteId, buyer, request],
  )
  await db.query(
    `INSERT INTO quote_invitations (quote_id, id, artisan_email, artisan_name)
     VALUES ($1, $2, $3, $4)`,
    [quoteId, invitationId, owner, marker],
  )
  const actor = { role: 'artisan', email: owner }
  const customer = { role: 'customer', email: buyer }
  assert.equal(
    await wholesale.actOnQuotation(actor, {
      action: 'offer',
      id: quoteId,
      version: 0,
      unitPrice: 7777,
      completionDate: calendar.due,
    }),
    200,
  )
  assert.equal(
    await wholesale.actOnQuotation(customer, {
      action: 'choose',
      id: quoteId,
      invitationId,
      version: 0,
    }),
    409,
  )
  assert.equal(
    await wholesale.actOnQuotation(customer, {
      action: 'choose',
      id: quoteId,
      invitationId,
      version: 1,
    }),
    200,
  )
  assert.equal(
    (await revenue.getRevenueStats('30d')).value,
    baseline.value + amount,
  )
  assert.equal(
    await wholesale.actOnQuotation(actor, {
      action: 'offer',
      id: quoteId,
      version: 1,
      unitPrice: 99999,
      completionDate: calendar.due,
    }),
    409,
  )
  assert.equal(
    await wholesale.actOnQuotation(actor, { action: 'start', id: quoteId }),
    200,
  )
  assert.equal(
    (await revenue.getRevenueStats('30d')).value,
    baseline.value + amount,
  )
  assert.equal(
    await wholesale.actOnQuotation(actor, { action: 'deliver', id: quoteId }),
    200,
  )
  const quoteDeliveredAt = (
    await db.query('SELECT delivered_at FROM quotes WHERE id=$1', [quoteId])
  ).rows[0].delivered_at
  assert(quoteDeliveredAt)
  assert.equal(
    await wholesale.actOnQuotation(actor, { action: 'deliver', id: quoteId }),
    200,
  )
  assert.equal(
    (
      await db.query('SELECT delivered_at FROM quotes WHERE id=$1', [quoteId])
    ).rows[0].delivered_at.getTime(),
    quoteDeliveredAt.getTime(),
  )
  const expected = amount + wholesaleAmount
  const total = await revenue.getRevenueStats('30d')
  assert.equal(total.value, baseline.value + expected)
  assert.equal(total.allTimeValue, baseline.allTimeValue + expected)
  const own = await revenue.getRevenueStats('30d', owner)
  assert.equal(own.value, expected)
  assert.equal((await revenue.getRevenueStats('30d', blocked)).allTimeValue, 0)
  const adminStats = await admin.getAdminStats('30d')
  assert.deepEqual(adminStats.revenue, total)
  const artisanStats = await artisan.getArtisanStats(owner, workshopId, '30d')
  assert.deepEqual(artisanStats.revenue, own)
  assert.equal(
    artisanStats.monthly.find((row) => row.month === calendar.month).value,
    expected,
  )
  assert.equal(
    (await performance.getWorkshopPerformance('30d')).find(
      (row) => row.email === owner,
    ).value,
    expected,
  )
  assert.equal(
    adminStats.topArtisans.find((row) => row.email === owner).value,
    expected,
  )
  // Vietnam's month starts seven hours before the UTC month.
  await db.query('UPDATE retail_orders SET delivered_at=$2 WHERE id=$1', [
    orderId,
    calendar.boundary,
  ])
  assert.equal(
    (await revenue.getRevenueStats('30d', owner)).monthly.find(
      (row) => row.month === calendar.month,
    ).value,
    expected,
  )
  await db.query(
    `UPDATE retail_orders SET delivered_at=CURRENT_TIMESTAMP-interval '45 days' WHERE id=$1`,
    [orderId],
  )
  assert.equal(
    (await revenue.getRevenueStats('30d', owner)).previousValue,
    amount,
  )
  assert.equal(
    (await revenue.getRevenueStats('30d', owner)).value,
    wholesaleAmount,
  )
  await db.query(
    `UPDATE retail_orders SET delivered_at=CURRENT_TIMESTAMP-interval '400 days' WHERE id=$1`,
    [orderId],
  )
  const historical = await revenue.getRevenueStats('30d', owner)
  assert.equal(historical.allTimeValue, expected)
  assert.equal(
    historical.monthly.reduce((sum, row) => sum + row.value, 0),
    wholesaleAmount,
  )
  await db.query('UPDATE retail_orders SET delivered_at=NULL WHERE id=$1', [
    orderId,
  ])
  const undated = await revenue.getRevenueStats('30d', owner)
  assert.equal(undated.allTimeValue, expected)
  assert.equal(undated.undatedValue, amount)
  assert.equal(undated.value, wholesaleAmount)
  await db.query('UPDATE retail_orders SET delivered_at=$2 WHERE id=$1', [
    orderId,
    deliveredAt,
  ])
  // A buyer cannot select an old offer from an account that has since been locked.
  const blockedInvitation = randomUUID()
  await db.query(
    `INSERT INTO quotes (id, buyer_email, request, flow_state) VALUES ($1,$2,$3,'bidding')`,
    [blockedQuoteId, buyer, request],
  )
  await db.query(
    `INSERT INTO quote_invitations (quote_id,id,artisan_email,artisan_name,response,unit_price,completion_date)
     VALUES ($1,$2,$3,$4,'offered',7777,$5)`,
    [blockedQuoteId, blockedInvitation, blocked, marker, calendar.due],
  )
  assert.equal(
    await wholesale.actOnQuotation(customer, {
      action: 'choose',
      id: blockedQuoteId,
      invitationId: blockedInvitation,
      version: 0,
    }),
    409,
  )
  // The live CSV uses the same recognized amounts, including zeros for cancelled orders.
  const login = await fetch('http://localhost:3000/api/auth', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
    },
    body: JSON.stringify({ email: owner, password }),
  })
  assert.equal(
    login.status,
    200,
    'Start the app on localhost:3000 before running these checks',
  )
  await login.text()
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  const csvResponse = await fetch('http://localhost:3000/api/artisan-orders', {
    headers: { cookie },
  })
  assert.equal(csvResponse.status, 200)
  const csv = parseCsv(await csvResponse.text())
  const revenueIndex = csv[0].indexOf('Doanh thu đã giao')
  assert(revenueIndex >= 0)
  assert.equal(
    csv.slice(1).reduce((sum, row) => sum + Number(row[revenueIndex] || 0), 0),
    expected,
  )
  // A single checkout spans workshops while keeping independent variant inventory.
  await db.query(
    `INSERT INTO accounts(email,password_hash,role,display_name,artisan_status)
    VALUES($1,$2,'artisan',$3,'approved')`,
    [secondOwner, hash, marker],
  )
  await db.query(
    `INSERT INTO artisan_workshops(id,account_email,name,history,photo_urls,certificates,product_types)
    VALUES($1,$2,$3,$3,'{}','',ARRAY[$4::text])`,
    [secondWorkshopId, secondOwner, `${marker} second`, productType],
  )
  const secondBatchId = randomUUID(),
    secondProductId = randomUUID()
  await db.query(
    `INSERT INTO production_batches(id,workshop_id,code,name,journal) SELECT $1,$2,$3,name,journal FROM production_batches WHERE id=$4`,
    [
      secondBatchId,
      secondWorkshopId,
      `LO-${randomUUID()
        .replaceAll('-', '')
        .slice(0, 8)
        .toUpperCase()
        .replace(/[ILOU]/g, 'A')}`,
      batchId,
    ],
  )
  assert.equal(
    await products.saveArtisanProduct(secondOwner, {
      ...product,
      id: secondProductId,
      batchId: secondBatchId,
      price: 3000,
      stockQuantity: 2,
    }),
    200,
  )
  const firstVariant = {
    id: randomUUID(),
    name: 'Bộ 22 sản phẩm · Trắng',
    price: 10000,
    stockStatus: 'in-stock',
    stockQuantity: 3,
  }
  const secondVariant = {
    id: randomUUID(),
    name: 'Bộ 36 sản phẩm · Trắng',
    price: 20000,
    stockStatus: 'in-stock',
    stockQuantity: 5,
  }
  const pendingBaseId = randomUUID()
  assert.equal(
    (
      await retail.placeRetailOrder(buyer, {
        ...order,
        id: pendingBaseId,
        quantity: 1,
      })
    ).status,
    201,
  )
  assert.equal(
    await products.saveArtisanProduct(owner, {
      ...product,
      variants: [firstVariant, secondVariant],
    }),
    423,
  )
  assert.equal(await retail.cancelRetailOrder(buyer, pendingBaseId), 200)
  assert.equal(
    await products.saveArtisanProduct(owner, {
      ...product,
      variants: [firstVariant, secondVariant],
    }),
    200,
  )
  const beforeCart = (await products.getArtisanProducts(workshopId)).find(
    (row) => row.id === productId,
  )
  assert.equal(beforeCart.stockQuantity, 8)
  assert.equal(
    (await products.getPublicArtisanProduct(productId)).variants.length,
    2,
  )
  const cartId = randomUUID()
  const cart = {
    id: cartId,
    contact: order.contact,
    items: [
      { productId, variantId: firstVariant.id, quantity: 2, unitPrice: 10000 },
      {
        productId: secondProductId,
        variantId: null,
        quantity: 1,
        unitPrice: 3000,
      },
    ],
  }
  const variantStock = async (id) =>
    (
      await db.query(
        'SELECT stock_quantity,active FROM artisan_product_variants WHERE id=$1',
        [id],
      )
    ).rows[0]
  assert.equal(
    (await checkout.previewCart([{ productId, variantId: null, quantity: 1 }]))
      .body.items[0].available,
    false,
  )
  assert.equal(
    (
      await checkout.placeCheckout(buyer, {
        ...cart,
        id: randomUUID(),
        items: [{ ...cart.items[1], variantId: firstVariant.id }],
      })
    ).status,
    409,
  )
  assert.equal(
    (
      await checkout.placeCheckout(buyer, {
        ...cart,
        id: randomUUID(),
        items: [cart.items[0], cart.items[0]],
      })
    ).status,
    400,
  )
  const failedId = randomUUID()
  assert.equal(
    (
      await checkout.placeCheckout(buyer, {
        ...cart,
        id: failedId,
        items: [cart.items[1], { ...cart.items[0], quantity: 4 }],
      })
    ).status,
    409,
  )
  assert.equal(
    (await db.query('SELECT id FROM retail_checkouts WHERE id=$1', [failedId]))
      .rowCount,
    0,
  )
  assert.equal((await variantStock(firstVariant.id)).stock_quantity, 3)
  assert.equal(
    (
      await db.query(
        'SELECT stock_quantity FROM artisan_products WHERE id=$1',
        [secondProductId],
      )
    ).rows[0].stock_quantity,
    2,
  )
  const priceResult = await checkout.placeCheckout(buyer, {
    ...cart,
    id: randomUUID(),
    items: [{ ...cart.items[0], unitPrice: 1 }],
  })
  assert.equal(priceResult.status, 409)
  assert.equal(priceResult.body.issue, 'price')
  const cartResults = await Promise.all([
    checkout.placeCheckout(buyer, cart),
    checkout.placeCheckout(buyer, cart),
  ])
  assert.deepEqual(
    cartResults.map((result) => result.status).sort(),
    [200, 201],
  )
  assert.deepEqual(cartResults[0].body, cartResults[1].body)
  const placedCart = cartResults[0].body
  assert.equal(placedCart.total, 23000)
  assert.equal(placedCart.orders.length, 2)
  assert.equal(
    new Set(placedCart.orders.map((row) => row.workshopName)).size,
    2,
  )
  assert.equal((await variantStock(firstVariant.id)).stock_quantity, 1)
  assert.equal((await variantStock(secondVariant.id)).stock_quantity, 5)
  assert.equal(
    (await revenue.getRevenueStats('30d', owner)).allTimeValue,
    expected,
  )
  // A stale workspace form cannot overwrite inventory after checkout reserved stock.
  assert.equal(
    await products.saveArtisanProduct(owner, {
      ...product,
      variants: beforeCart.variants,
      stockVersion: beforeCart.stockVersion,
    }),
    409,
  )
  const firstLine = placedCart.orders.find(
    (row) => row.variantName === firstVariant.name,
  )
  assert.equal(await retail.cancelRetailOrder(buyer, firstLine.id), 200)
  assert.equal(await retail.cancelRetailOrder(buyer, firstLine.id), 409)
  assert.equal((await variantStock(firstVariant.id)).stock_quantity, 3)
  assert.equal((await variantStock(secondVariant.id)).stock_quantity, 5)
  const otherLine = placedCart.orders.find((row) => row.id !== firstLine.id)
  assert.equal(
    await retail.actOnRetailOrder(secondOwner, {
      action: 'confirm',
      id: otherLine.id,
      completionDate: calendar.due,
    }),
    200,
  )
  assert.equal(
    await retail.actOnRetailOrder(secondOwner, {
      action: 'deliver',
      id: otherLine.id,
    }),
    200,
  )
  assert.equal((await revenue.getRevenueStats('30d', secondOwner)).value, 3000)
  assert.equal(
    (await revenue.getRevenueStats('30d', owner)).allTimeValue,
    expected,
  )
  // Removing a choice retires it; pending orders still return stock to that same choice.
  const retiring = await checkout.placeCheckout(buyer, {
    ...cart,
    id: randomUUID(),
    items: [
      { productId, variantId: secondVariant.id, quantity: 2, unitPrice: 20000 },
    ],
  })
  assert.equal(retiring.status, 201)
  assert.equal(
    await products.saveArtisanProduct(owner, {
      ...product,
      variants: [firstVariant],
    }),
    200,
  )
  assert.equal(
    await retail.cancelRetailOrder(buyer, retiring.body.orders[0].id),
    200,
  )
  assert.deepEqual(await variantStock(secondVariant.id), {
    stock_quantity: 5,
    active: false,
  })
  assert.equal(
    (await products.getArtisanProducts(workshopId)).find(
      (row) => row.id === productId,
    ).stockQuantity,
    3,
  )
  // Independent checkouts competing for the last units cannot oversell.
  const competitors = await Promise.all(
    [1, 2].map(() =>
      checkout.placeCheckout(buyer, {
        ...cart,
        id: randomUUID(),
        items: [{ ...cart.items[0], quantity: 2 }],
      }),
    ),
  )
  assert.deepEqual(
    competitors.map((result) => result.status).sort(),
    [201, 409],
  )
  assert.equal((await variantStock(firstVariant.id)).stock_quantity, 1)
  // A made-to-order choice does not hide the ready stock of another choice.
  const madeVariant = {
    id: randomUUID(),
    name: 'Bộ đặt làm riêng',
    price: 5000,
    stockStatus: 'made-to-order',
    stockQuantity: null,
  }
  assert.equal(
    await products.saveArtisanProduct(owner, {
      ...product,
      variants: [{ ...firstVariant, stockQuantity: 1 }, madeVariant],
    }),
    200,
  )
  const mixed = (await products.getArtisanProducts(workshopId)).find(
    (row) => row.id === productId,
  )
  assert.equal(mixed.stockStatus, 'in-stock')
  assert.equal(mixed.stockQuantity, 1)
  const madeCheckout = await checkout.placeCheckout(buyer, {
    ...cart,
    id: randomUUID(),
    items: [
      { productId, variantId: madeVariant.id, quantity: 2, unitPrice: 5000 },
    ],
  })
  assert.equal(madeCheckout.status, 201)
  assert.equal((await variantStock(firstVariant.id)).stock_quantity, 1)
  assert.equal((await variantStock(madeVariant.id)).stock_quantity, null)
  // Account role does not restrict purchases. Authorization still follows
  // the buyer identity or the approved workshop for the requested action.
  const buyerLogin = await fetch('http://localhost:3000/api/auth', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
    },
    body: JSON.stringify({ email: buyer, password }),
  })
  assert.equal(buyerLogin.status, 200)
  await buyerLogin.text()
  const buyerCookie = buyerLogin.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  const api = async (path, input, session = buyerCookie) =>
    fetch(`http://localhost:3000${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        cookie: session,
      },
      body: JSON.stringify(input),
    })
  const foreignPurchase = await api(
    '/api/orders',
    {
      ...order,
      id: randomUUID(),
      action: 'place',
      variantId: madeVariant.id,
      quantity: 1,
      unitPrice: 5000,
    },
    cookie,
  )
  assert.equal(foreignPurchase.status, 201)
  const foreignCode = (await foreignPurchase.json()).code
  for (const [role, status] of [
    ['customer', null],
    ['admin', null],
    ['artisan', 'pending'],
    ['artisan', 'approved'],
    ['artisan', 'rejected'],
  ]) {
    await db.query(
      'UPDATE accounts SET role=$2,artisan_status=$3 WHERE email=$1',
      [buyer, role, status],
    )
    const cartRequest = {
      action: 'place',
      id: randomUUID(),
      contact: order.contact,
      items: [
        { productId, variantId: madeVariant.id, quantity: 1, unitPrice: 5000 },
      ],
    }
    const roleCheckout = await api('/api/checkout', cartRequest)
    assert.equal(roleCheckout.status, 201, `${role}/${status}: cart checkout`)
    const placed = await roleCheckout.json()
    assert.equal(placed.total, 5000)
    assert.equal((await api('/api/checkout', cartRequest)).status, 200)
    const directRequest = {
      ...order,
      action: 'place',
      id: randomUUID(),
      variantId: madeVariant.id,
      quantity: 1,
      unitPrice: 5000,
    }
    const direct = await api('/api/orders', directRequest)
    assert.equal(direct.status, 201, `${role}/${status}: buy now`)
    const directBody = await direct.json()
    const dashboard = await fetch('http://localhost:3000/account?tab=orders', {
      headers: { cookie: buyerCookie },
    })
    assert.equal(
      new URL(dashboard.url).pathname,
      '/account',
      `${role}: purchase history must not redirect`,
    )
    const html = await dashboard.text()
    assert(
      html.includes(directBody.code),
      `${role}: own purchased order is visible`,
    )
    assert(
      !html.includes(foreignCode),
      `${role}: another account's purchases stay private`,
    )
    assert.equal(
      (
        await api(
          '/api/orders',
          { action: 'cancel', id: directRequest.id },
          cookie,
        )
      ).status,
      409,
      "workshop cannot cancel as someone else's buyer",
    )
    assert.equal(
      (await api('/api/orders', { action: 'deliver', id: directRequest.id }))
        .status,
      role === 'artisan' && status === 'approved' ? 404 : 403,
    )
    assert.equal(
      (await api('/api/orders', { action: 'cancel', id: directRequest.id }))
        .status,
      200,
    )
    assert.equal(
      (await api('/api/orders', { action: 'cancel', id: placed.orders[0].id }))
        .status,
      200,
    )
    const draftId = randomUUID()
    roleQuoteIds.push(draftId)
    const draft = await api('/api/quotes', {
      ...request,
      id: draftId,
      productType,
      send: false,
    })
    assert.equal(draft.status, 200, `${role}/${status}: wholesale draft`)
    assert.equal(
      (await api('/api/quotation', { action: 'delete', id: draftId }, cookie))
        .status,
      404,
    )
    assert.equal(
      (await api('/api/quotation', { action: 'delete', id: draftId })).status,
      200,
    )
    const buyingQuote = randomUUID(),
      buyingInvitation = randomUUID()
    roleQuoteIds.push(buyingQuote)
    await db.query(
      `INSERT INTO quotes(id,buyer_email,request,flow_state) VALUES($1,$2,$3,'bidding')`,
      [buyingQuote, buyer, { ...request, productType }],
    )
    await db.query(
      `INSERT INTO quote_invitations(id,quote_id,artisan_email,artisan_name,response,unit_price,completion_date) VALUES($1,$2,$3,$4,'offered',7777,$5)`,
      [buyingInvitation, buyingQuote, owner, marker, calendar.due],
    )
    const choosing = {
      action: 'choose',
      id: buyingQuote,
      invitationId: buyingInvitation,
      version: 0,
    }
    assert.equal((await api('/api/quotation', choosing, cookie)).status, 404)
    assert.equal(
      (await api('/api/quotation', choosing)).status,
      200,
      `${role}: choose an offer for own purchase`,
    )
  }
  await db.query(
    'UPDATE accounts SET disabled_at=CURRENT_TIMESTAMP WHERE email=$1',
    [buyer],
  )
  assert.equal(
    (
      await api('/api/checkout', {
        action: 'place',
        id: randomUUID(),
        items: [],
        contact: order.contact,
      })
    ).status,
    401,
  )
  assert.equal(
    (await api('/api/orders', { action: 'place', ...order, id: randomUUID() }))
      .status,
    401,
  )
  assert.equal(
    (
      await api(
        '/api/orders',
        { action: 'place', ...order, id: randomUUID() },
        '',
      )
    ).status,
    401,
  )
  console.log(
    JSON.stringify(
      {
        sameOrderConcurrentRetry: true,
        priceSnapshotPreserved: true,
        pendingConfirmedAndCancelledExcluded: true,
        wholesaleAndRetailIncluded: true,
        deliveredExactlyOnce: true,
        deliveryDateDefinesPeriod: true,
        vietnamMonthBoundary: true,
        allTimeIncludesOlderAndUndatedOrders: true,
        dashboardsAndPerformanceAgree: true,
        csvAgrees: true,
        lockedWorkshopOfferRejected: true,
        atomicMultiWorkshopCheckout: true,
        checkoutConcurrentRetry: true,
        variantStockIndependent: true,
        priceChangesRequireReview: true,
        invalidCartReservesNothing: true,
        retiredVariantRefundsCorrectly: true,
        concurrentCheckoutCannotOversell: true,
        staleInventoryFormRejected: true,
        mixedMadeToOrderKeepsReadyStock: true,
        baseStockNotMixedIntoNewVariants: true,
        everyRoleCanBuyAndViewOwnOrders: true,
        buyerAndSellerPermissionsStaySeparate: true,
        disabledAndAnonymousCannotBuy: true,
      },
      null,
      2,
    ),
  )
} finally {
  if (db) {
    await db.query(
      'DELETE FROM retail_orders WHERE workshop_id=ANY($1::uuid[])',
      [[workshopId, secondWorkshopId]],
    )
    await db.query('DELETE FROM quotes WHERE id=ANY($1::uuid[])', [
      [quoteId, blockedQuoteId, ...roleQuoteIds],
    ])
    await db.query(
      'DELETE FROM notifications WHERE title LIKE $1 OR body LIKE $1',
      [`%${marker}%`],
    )
    await db.query('DELETE FROM retail_checkouts WHERE buyer_email=$1', [buyer])
    await db.query('DELETE FROM artisan_workshops WHERE id=ANY($1::uuid[])', [
      [workshopId, secondWorkshopId],
    ])
    await db.query('DELETE FROM accounts WHERE email=ANY($1::text[])', [
      [owner, buyer, blocked, secondOwner],
    ])
    await db.close()
  }
  await vite.close()
  console.log('Removed temporary revenue-test records and sessions.')
}
