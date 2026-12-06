import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const connection = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost')
if (!['localhost', '127.0.0.1', '[::1]'].includes(connection.hostname))
  throw new Error('Allocation tests require a local DATABASE_URL.')
const fixtureFile = new URL(
  '../node_modules/.cache/vcraft/allocation-ui.json',
  import.meta.url,
)
const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  appType: 'custom',
  cacheDir: fileURLToPath(
    new URL(
      '../node_modules/.cache/vcraft/allocation-test-vite',
      import.meta.url,
    ),
  ),
  resolve: {
    alias: { '#': fileURLToPath(new URL('../src', import.meta.url)) },
  },
  server: { middlewareMode: true },
  logLevel: 'error',
})
let db
let fixtures
let keep = false
const base = 'http://localhost:3000'
async function api(path, body, cookie = '') {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: base, cookie },
    body: JSON.stringify(body),
  })
  await response.text()
  return response.status
}
async function login(email) {
  const response = await fetch(`${base}/api/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: base },
    body: JSON.stringify({ email, password: fixtures.password }),
  })
  const body = await response.text()
  assert.equal(response.status, 200, body)
  return response.headers.get('set-cookie').split(';')[0]
}
async function cleanup() {
  if (!db || !fixtures) return
  assert(
    fixtures.emails.every((email) =>
      email.endsWith('.allocation-test.invalid'),
    ),
  )
  await db.query('DELETE FROM quotes WHERE buyer_email=$1', [fixtures.buyer])
  await db.query('DELETE FROM admin_audit_log WHERE actor_email=$1', [
    fixtures.admin,
  ])
  await db.query(
    'DELETE FROM artisan_workshops WHERE account_email=ANY($1::text[])',
    [fixtures.emails],
  )
  await db.query('DELETE FROM accounts WHERE email=ANY($1::text[])', [
    fixtures.emails,
  ])
}
try {
  const [
    database,
    allocations,
    actions,
    quotes,
    revenue,
    adminStats,
    artisanStats,
    performance,
    passwords,
  ] = await Promise.all(
    [
      'db',
      'quote-allocations',
      'quotation-actions',
      'quotes',
      'revenue',
      'admin-stats',
      'artisan-stats',
      'performance',
      'password',
    ].map((name) => vite.ssrLoadModule(`/src/server/${name}.ts`)),
  )
  db = database.database()
  if (process.argv.includes('--cleanup')) {
    fixtures = JSON.parse(await readFile(fixtureFile, 'utf8'))
    await cleanup()
    fixtures = undefined
    await rm(fixtureFile)
    console.log('Removed temporary allocation UI fixtures.')
  } else {
    const token = randomUUID()
    const emails = ['admin', 'buyer', 'one', 'two', 'other'].map(
      (role) => `${token}.${role}@checks.allocation-test.invalid`,
    )
    const [admin, buyer, one, two, other] = emails
    const workshops = [randomUUID(), randomUUID(), randomUUID()]
    fixtures = {
      emails,
      admin,
      buyer,
      one,
      two,
      other,
      workshops,
      password: randomBytes(20).toString('hex'),
    }
    const hash = await passwords.hashPassword(fixtures.password)
    for (let index = 0; index < emails.length; index++)
      await db.query(
        `INSERT INTO accounts(email,password_hash,role,display_name,artisan_status)
       VALUES($1,$2,$3,$4,$5)`,
        [
          emails[index],
          hash,
          index === 0 ? 'admin' : index === 1 ? 'customer' : 'artisan',
          [
            'BQL kiểm thử',
            'Khách kiểm thử',
            'Nghệ nhân thử A',
            'Nghệ nhân thử B',
            'Nghệ nhân thử C',
          ][index],
          index > 1 ? 'approved' : null,
        ],
      )
    for (let index = 0; index < workshops.length; index++)
      await db.query(
        `INSERT INTO artisan_workshops(id,account_email,name,history) VALUES($1,$2,$3,'Dữ liệu kiểm thử tạm thời')`,
        [
          workshops[index],
          emails[index + 2],
          `Xưởng thử nghiệm ${['A', 'B', 'C'][index]}`,
        ],
      )
    const due = (
      await db.query(
        `SELECT to_char((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+14,'YYYY-MM-DD') AS due`,
      )
    ).rows[0].due
    const request = {
      productType: 'Cốc, ly',
      quantity: 5000,
      deadline: due,
      budget: '50 – 200 triệu đồng',
      customization: 'Dữ liệu kiểm thử — in logo trên cốc',
      name: 'Khách kiểm thử',
      organization: 'Dữ liệu kiểm thử tạm thời',
      email: buyer,
      phone: '0901234567',
      targetUnitPrice: 11000,
    }
    async function makeQuote() {
      const id = randomUUID()
      const invites = [randomUUID(), randomUUID(), randomUUID()]
      await db.query(
        `INSERT INTO quotes(id,buyer_email,request,flow_state) VALUES($1,$2,$3,'bidding')`,
        [id, buyer, request],
      )
      for (let index = 0; index < invites.length; index++)
        await db.query(
          `INSERT INTO quote_invitations(quote_id,id,artisan_email,artisan_name,response,unit_price,completion_date)
         VALUES($1,$2,$3,$4,'offered',$5,$6)`,
          [
            id,
            invites[index],
            emails[index + 2],
            `Nghệ nhân thử ${index + 1}`,
            [10000, 12000, 15000][index],
            due,
          ],
        )
      return { id, invites }
    }
    const { id, invites } = await makeQuote()
    Object.assign(fixtures, { id, invites })
    const plan = (version = 0) => ({
      id,
      version,
      allocations: [
        { invitationId: invites[0], quantity: 2000, version: 0 },
        { invitationId: invites[1], quantity: 3000, version: 0 },
      ],
    })
    if (
      process.argv.includes('--prepare') ||
      process.argv.includes('--prepare-chart')
    ) {
      if (process.argv.includes('--prepare-chart')) {
        assert.equal(await allocations.proposeAllocation(admin, plan()), 200)
        assert.equal(
          await actions.actOnQuotation(
            { role: 'customer', email: buyer },
            { action: 'accept-allocation', id, version: 1 },
          ),
          200,
        )
        for (const email of [one, two]) {
          assert.equal(
            await actions.actOnQuotation(
              { role: 'artisan', email },
              { action: 'start', id },
            ),
            200,
          )
          assert.equal(
            await actions.actOnQuotation(
              { role: 'artisan', email },
              { action: 'deliver', id },
            ),
            200,
          )
        }
        await db.query(
          `UPDATE quote_assignments SET delivered_at=(
          (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 day')
          AT TIME ZONE 'Asia/Ho_Chi_Minh') WHERE quote_id=$1 AND invitation_id=$2`,
          [id, invites[0]],
        )
      }
      await mkdir(new URL('../node_modules/.cache/vcraft/', import.meta.url), {
        recursive: true,
      })
      await writeFile(fixtureFile, JSON.stringify(fixtures))
      keep = true
      console.log(
        'Prepared temporary UI fixtures in node_modules/.cache/vcraft/allocation-ui.json',
      )
    } else {
      await assert.rejects(
        db.query(
          'UPDATE quotes SET flow_state=NULL, allocation_plan=TRUE WHERE id=$1',
          [id],
        ),
        { code: '23514', constraint: 'quotes_flow_state_check' },
      )
      const baseline = await revenue.getRevenueStats('30d')
      const cookie = await login(admin)
      const buyerCookie = await login(buyer)
      const oneCookie = await login(one)
      const proposal = { action: 'allocate-quote', data: plan() }
      assert.equal(await api('/api/admin', proposal), 403)
      assert.equal(await api('/api/admin', proposal, buyerCookie), 403)
      assert.equal(await api('/api/admin', proposal, oneCookie), 403)
      const wrongOrigin = await fetch(`${base}/api/admin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: 'https://example.invalid',
          cookie,
        },
        body: JSON.stringify(proposal),
      })
      assert.equal(wrongOrigin.status, 403)
      await wrongOrigin.text()
      console.log(
        'PASS: only the administrator can propose allocations; cross-origin calls are rejected.',
      )
      assert.equal(
        await allocations.proposeAllocation(admin, {
          ...plan(),
          allocations: [
            { ...plan().allocations[0], quantity: 1 },
            plan().allocations[1],
          ],
        }),
        422,
      )
      assert.equal(
        await allocations.proposeAllocation(admin, {
          ...plan(),
          allocations: [plan().allocations[0], plan().allocations[0]],
        }),
        400,
      )
      assert.equal(
        await allocations.proposeAllocation(admin, {
          ...plan(),
          allocations: [
            { ...plan().allocations[0], quantity: 2000.5 },
            plan().allocations[1],
          ],
        }),
        400,
      )
      const both = await Promise.all([
        allocations.proposeAllocation(admin, plan()),
        allocations.proposeAllocation(admin, plan()),
      ])
      assert.deepEqual(both.sort(), [200, 409])
      assert.equal((await revenue.getRevenueStats('30d')).value, baseline.value)
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: one },
          { action: 'start', id },
        ),
        403,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'customer', email: other },
          { action: 'accept-allocation', id, version: 1 },
        ),
        404,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'customer', email: buyer },
          { action: 'accept-allocation', id, version: 0 },
        ),
        409,
      )
      console.log(
        'PASS: exact quantities, duplicate workshops, concurrent edits, ownership and pre-acceptance locks.',
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: one },
          {
            action: 'offer',
            id,
            version: 0,
            unitPrice: 10002,
            completionDate: due,
          },
        ),
        200,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'customer', email: buyer },
          { action: 'accept-allocation', id, version: 1 },
        ),
        409,
      )
      assert.equal(
        (await quotes.getBuyerQuotes(buyer))[0].direct.assignments.find(
          (part) => part.invitationId === invites[0],
        ).available,
        false,
      )
      const refreshed = plan(1)
      refreshed.allocations[0].version = 1
      assert.equal(await allocations.proposeAllocation(admin, refreshed), 200)
      await db.query(
        'UPDATE accounts SET disabled_at=CURRENT_TIMESTAMP WHERE email=$1',
        [two],
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'customer', email: buyer },
          { action: 'accept-allocation', id, version: 2 },
        ),
        409,
      )
      await db.query('UPDATE accounts SET disabled_at=NULL WHERE email=$1', [
        two,
      ])
      assert.equal(
        await api(
          '/api/quotation',
          { action: 'accept-allocation', id, version: 2 },
          buyerCookie,
        ),
        200,
      )
      assert.equal(
        await api(
          '/api/quotation',
          { action: 'accept-allocation', id, version: 2 },
          buyerCookie,
        ),
        200,
      )
      assert.equal(await allocations.proposeAllocation(admin, plan(2)), 409)
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: one },
          {
            action: 'offer',
            id,
            version: 1,
            unitPrice: 1,
            completionDate: due,
          },
        ),
        409,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: other },
          { action: 'start', id },
        ),
        403,
      )
      console.log(
        'PASS: buyer consent, changed offers, disabled suppliers and immutable accepted terms.',
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: one },
          {
            action: 'progress',
            id,
            stage: 'Nung gốm',
            note: 'Phần việc xưởng A',
            percent: 75,
            photoUrls: [],
          },
        ),
        200,
      )
      const own = (await quotes.getArtisanInvitations(one)).find(
        (row) => row.id === id,
      )
      const peer = (await quotes.getArtisanInvitations(two)).find(
        (row) => row.id === id,
      )
      assert.equal(own.quantity, 2000)
      assert.equal(own.unitPrice, 10002)
      assert.equal(own.progress.length, 1)
      assert.equal(peer.quantity, 3000)
      assert.equal(peer.state, 'accepted')
      assert.equal(peer.progress.length, 0)
      assert.deepEqual(
        await Promise.all([
          actions.actOnQuotation(
            { role: 'artisan', email: one },
            { action: 'deliver', id },
          ),
          actions.actOnQuotation(
            { role: 'artisan', email: one },
            { action: 'deliver', id },
          ),
        ]),
        [200, 200],
      )
      const partial = await revenue.getRevenueStats('30d')
      assert.equal(partial.value, baseline.value + 2000 * 10002)
      assert.equal(partial.orders, baseline.orders + 1)
      const parent = (
        await db.query(
          'SELECT flow_state,delivered_at FROM quotes WHERE id=$1',
          [id],
        )
      ).rows[0]
      assert.equal(parent.flow_state, 'in-production')
      assert.equal(parent.delivered_at, null)
      assert.equal((await revenue.getRevenueStats('30d', two)).allTimeValue, 0)
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: one },
          {
            action: 'progress',
            id,
            stage: 'Xong',
            note: '',
            percent: 100,
            photoUrls: [],
          },
        ),
        409,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: two },
          { action: 'deliver', id },
        ),
        409,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: two },
          { action: 'start', id },
        ),
        200,
      )
      assert.equal(
        await actions.actOnQuotation(
          { role: 'artisan', email: two },
          { action: 'deliver', id },
        ),
        200,
      )
      const total = await revenue.getRevenueStats('30d')
      assert.equal(total.value, baseline.value + 2000 * 10002 + 3000 * 12000)
      assert.equal(total.orders, baseline.orders + 1)
      assert.equal(
        (await db.query('SELECT flow_state FROM quotes WHERE id=$1', [id]))
          .rows[0].flow_state,
        'delivered',
      )
      assert.equal(
        (await artisanStats.getArtisanStats(one, workshops[0], '30d')).won
          .value,
        2000 * 10002,
      )
      assert.deepEqual((await adminStats.getAdminStats('30d')).revenue, total)
      const perf = (await performance.getWorkshopPerformance('30d')).find(
        (row) => row.email === two,
      )
      assert.equal(perf.won, 1)
      assert.equal(perf.value, 3000 * 12000)
      const csv = await fetch(`${base}/api/artisan-orders`, {
        headers: { cookie: oneCookie },
      })
      assert.equal(csv.status, 200)
      assert((await csv.text()).includes('20004000'))
      console.log(
        'PASS: independent progress, per-workshop quantities, partial deliveries, idempotent revenue, dashboards and CSV.',
      )
      const race = await makeQuote()
      const racedPlan = {
        id: race.id,
        version: 0,
        allocations: [
          { invitationId: race.invites[0], quantity: 2000, version: 0 },
          { invitationId: race.invites[1], quantity: 3000, version: 0 },
        ],
      }
      const raced = await Promise.all([
        allocations.proposeAllocation(admin, racedPlan),
        actions.actOnQuotation(
          { role: 'customer', email: buyer },
          {
            action: 'choose',
            id: race.id,
            invitationId: race.invites[0],
            version: 0,
          },
        ),
      ])
      assert.equal(raced[1], 200)
      assert([200, 409].includes(raced[0]))
      assert.equal(
        (
          await db.query('SELECT allocation_plan FROM quotes WHERE id=$1', [
            race.id,
          ])
        ).rows[0].allocation_plan,
        false,
      )
      assert.equal(
        (
          await db.query('SELECT 1 FROM quote_assignments WHERE quote_id=$1', [
            race.id,
          ])
        ).rowCount,
        0,
      )
      const cleared = await makeQuote()
      const clearPlan = {
        ...racedPlan,
        id: cleared.id,
        allocations: racedPlan.allocations.map((part, index) => ({
          ...part,
          invitationId: cleared.invites[index],
        })),
      }
      assert.equal(await allocations.proposeAllocation(admin, clearPlan), 200)
      assert.equal(
        await allocations.proposeAllocation(admin, {
          id: cleared.id,
          version: 1,
          allocations: [],
        }),
        200,
      )
      assert.equal(
        (
          await db.query('SELECT allocation_plan FROM quotes WHERE id=$1', [
            cleared.id,
          ])
        ).rows[0].allocation_plan,
        false,
      )
      await db.query(
        `UPDATE quote_assignments SET delivered_at=(
        (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 day')
        AT TIME ZONE 'Asia/Ho_Chi_Minh') WHERE quote_id=$1 AND invitation_id=$2`,
        [id, invites[0]],
      )
      const acrossMonths = await revenue.getRevenueStats('30d')
      assert.equal(acrossMonths.chartOrders, baseline.chartOrders + 1)
      assert.equal(
        acrossMonths.monthly.reduce((sum, month) => sum + month.orders, 0),
        baseline.monthly.reduce((sum, month) => sum + month.orders, 0) + 2,
      )
      assert.equal(
        (await adminStats.getAdminStats('30d')).revenue.chartOrders,
        acrossMonths.chartOrders,
      )
      const overview = await fetch(`${base}/admin`, { headers: { cookie } })
      assert.equal(overview.status, 200)
      assert(
        (await overview.text())
          .replace(/<!--[\s\S]*?-->/g, '')
          .includes(
            `Từ ${new Intl.NumberFormat('vi-VN').format(acrossMonths.chartOrders)} đơn sỉ và đơn lẻ`,
          ),
      )
      console.log(
        'PASS: parts delivered in different Vietnam calendar months count once across the chart window and rendered caption.',
      )
      const page = await fetch(`${base}/account?tab=orders`, {
        headers: { cookie: buyerCookie },
      })
      assert.equal(page.status, 200)
      assert((await page.text()).includes('Phân bổ đã được chấp nhận'))
      console.log(
        'PASS: choosing a single offer concurrently stays consistent; proposed plans can be withdrawn; buyer history renders.',
      )
    }
  }
} finally {
  if (!keep) await cleanup()
  if (db) await db.close()
  await vite.close()
  if (!keep) console.log('Removed temporary allocation test records.')
}
