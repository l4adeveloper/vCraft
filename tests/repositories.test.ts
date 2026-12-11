/**
 * Một bộ kiểm thử cho mọi bản cài đặt kho dữ liệu.
 *
 * Bản trong bộ nhớ luôn chạy. Bản PostgreSQL chạy khi có `DATABASE_URL`
 * (`npm run test:db`): mỗi ca kiểm thử nạp dữ liệu mẫu trong một giao dịch rồi
 * hủy giao dịch, nên không để lại dữ liệu và không phụ thuộc dữ liệu có sẵn.
 */
import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { database } from '#/server/db'
import { getNotifications } from '#/server/notifications'
import { setRepositoryFactory } from '#/server/repositories'
import {
  createMemoryStore,
  memoryRepositories,
} from '#/server/repositories/memory'
import { postgresRepositories } from '#/server/repositories/postgres'
import type { DatabaseSession } from '#/server/db'
import type { Repositories } from '#/server/repositories'
import type { MemoryStore } from '#/server/repositories/memory'

const ID = {
  an: '6f1a0c4e-1b2d-4c3e-8f4a-000000000001',
  binh: '6f1a0c4e-1b2d-4c3e-8f4a-000000000002',
  cuc: '6f1a0c4e-1b2d-4c3e-8f4a-000000000003',
  dung: '6f1a0c4e-1b2d-4c3e-8f4a-000000000004',
  em: '6f1a0c4e-1b2d-4c3e-8f4a-000000000005',
  batch1: '6f1a0c4e-1b2d-4c3e-9f4a-0000000000b1',
  batch2: '6f1a0c4e-1b2d-4c3e-9f4a-0000000000b2',
  batch4: '6f1a0c4e-1b2d-4c3e-9f4a-0000000000b4',
  p1: '6f1a0c4e-1b2d-4c3e-af4a-0000000000a1',
  p2: '6f1a0c4e-1b2d-4c3e-af4a-0000000000a2',
  p3: '6f1a0c4e-1b2d-4c3e-af4a-0000000000a3',
  p4: '6f1a0c4e-1b2d-4c3e-af4a-0000000000a4',
  p5: '6f1a0c4e-1b2d-4c3e-af4a-0000000000a5',
}
const FIXTURE_WORKSHOPS = new Set([ID.an, ID.binh, ID.cuc, ID.dung, ID.em])

/** Dữ liệu mẫu: hai hộ công khai và ba hộ không được hiện vì những lý do khác nhau. */
function fixture(): MemoryStore {
  const workshop = {
    history: 'Ba đời làm gốm',
    photoUrls: [],
    certificates: '',
    position: null,
    address: null,
    visitDays: null,
    opensAt: null,
    closesAt: null,
    appointmentOnly: false,
    productTypes: [],
    experience: '',
    moderationNote: null,
  }
  const product = {
    photoUrl: '/p.webp',
    productType: null,
    stockStatus: 'in-stock' as const,
    hidden: false,
    moderationNote: null,
  }
  return createMemoryStore({
    accounts: [
      {
        email: 'an@repo.test',
        role: 'artisan',
        displayName: 'Nghệ nhân An',
        artisanStatus: 'approved',
        disabled: false,
      },
      {
        email: 'binh@repo.test',
        role: 'artisan',
        displayName: 'Bình',
        artisanStatus: 'pending',
        disabled: false,
      },
      {
        email: 'cuc@repo.test',
        role: 'artisan',
        displayName: 'Cúc',
        artisanStatus: 'approved',
        disabled: true,
      },
      {
        email: 'dung@repo.test',
        role: 'artisan',
        displayName: '',
        artisanStatus: 'approved',
        disabled: false,
      },
      {
        email: 'em@repo.test',
        role: 'artisan',
        displayName: 'Em',
        artisanStatus: 'approved',
        disabled: false,
      },
      {
        email: 'khach@repo.test',
        role: 'customer',
        displayName: 'Khách',
        artisanStatus: null,
        disabled: false,
      },
    ],
    workshops: [
      {
        ...workshop,
        id: ID.an,
        ownerEmail: 'an@repo.test',
        name: 'Xuong A',
        productTypes: ['Bát đĩa'],
        position: [21.0, 105.9],
        address: 'Bát Tràng',
        visitDays: [1, 2, 3],
        opensAt: '08:00',
        closesAt: '17:00',
      },
      {
        ...workshop,
        id: ID.binh,
        ownerEmail: 'binh@repo.test',
        name: 'Xuong B',
      },
      { ...workshop, id: ID.cuc, ownerEmail: 'cuc@repo.test', name: 'Xuong C' },
      {
        ...workshop,
        id: ID.dung,
        ownerEmail: 'dung@repo.test',
        name: 'Xuong D',
        photoUrls: ['/d.webp'],
        productTypes: ['Bình, lọ'],
        appointmentOnly: true,
      },
      {
        ...workshop,
        id: ID.em,
        ownerEmail: 'em@repo.test',
        name: 'Xuong E',
        moderationNote: 'Ảnh không đúng',
      },
    ],
    batches: [
      {
        id: ID.batch1,
        workshopId: ID.an,
        code: 'LO-ZZZZZ001',
        name: 'Lô bát men lam',
        journal: [
          { stage: 'Nhào đất', date: '2026-01-05', note: '', photoUrls: [] },
          {
            stage: 'Nung',
            date: '2026-01-20',
            note: '',
            photoUrls: ['/nung.webp'],
          },
        ],
        updatedAt: '2026-01-20T10:00:00Z',
      },
      {
        id: ID.batch2,
        workshopId: ID.an,
        code: 'LO-ZZZZZ002',
        name: 'Lô ấm chén',
        journal: [
          { stage: 'Vuốt', date: '2026-02-02', note: '', photoUrls: [] },
        ],
        updatedAt: '2026-02-02T10:00:00Z',
      },
      {
        id: ID.batch4,
        workshopId: ID.dung,
        code: 'LO-ZZZZZ004',
        name: 'Lô bình hoa',
        journal: [{ stage: 'Vẽ', date: '2026-03-01', note: '', photoUrls: [] }],
        updatedAt: '2026-03-01T10:00:00Z',
      },
    ],
    products: [
      {
        ...product,
        id: ID.p1,
        workshopId: ID.an,
        batchId: ID.batch1,
        name: 'Ấm men lam',
        price: 350000,
        productType: 'Ấm chén',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        ...product,
        id: ID.p2,
        workshopId: ID.an,
        batchId: ID.batch1,
        name: 'Cốc ẩn',
        price: 90000,
        productType: 'Cốc',
        hidden: true,
        createdAt: '2026-02-01T00:00:00Z',
      },
      {
        ...product,
        id: ID.p3,
        workshopId: ID.an,
        batchId: ID.batch2,
        name: 'Đĩa bị ẩn',
        price: 120000,
        moderationNote: 'Giá sai',
        createdAt: '2026-03-01T00:00:00Z',
      },
      {
        ...product,
        id: ID.p4,
        workshopId: ID.an,
        batchId: ID.batch2,
        name: 'Chén tống',
        price: 80000,
        photoUrl: '/chen.webp',
        createdAt: '2026-01-15T00:00:00Z',
      },
      {
        ...product,
        id: ID.p5,
        workshopId: ID.dung,
        batchId: ID.batch4,
        name: 'Bình hoa',
        price: 600000,
        productType: 'Bình, lọ',
        stockStatus: 'made-to-order',
        createdAt: '2026-03-02T00:00:00Z',
      },
    ],
  })
}

/** Ghi dữ liệu mẫu vào PostgreSQL qua `session` (thường là một giao dịch). */
async function seedPostgres(db: DatabaseSession, store: MemoryStore) {
  for (const a of store.accounts)
    await db.query(
      `INSERT INTO accounts (email, password_hash, role, display_name, artisan_status, disabled_at)
       VALUES ($1, 'không dùng để đăng nhập', $2, $3, $4, CASE WHEN $5 THEN CURRENT_TIMESTAMP END)`,
      [a.email, a.role, a.displayName, a.artisanStatus, a.disabled],
    )
  for (const w of store.workshops)
    await db.query(
      `INSERT INTO artisan_workshops (id, account_email, name, history, photo_urls, certificates,
         latitude, longitude, address, visit_days, opens_at, closes_at, appointment_only,
         product_types, experience, moderation_note, moderated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
         CASE WHEN $16::text IS NOT NULL THEN CURRENT_TIMESTAMP END)`,
      [
        w.id,
        w.ownerEmail,
        w.name,
        w.history,
        w.photoUrls,
        w.certificates,
        w.position?.[0] ?? null,
        w.position?.[1] ?? null,
        w.address,
        w.visitDays,
        w.opensAt,
        w.closesAt,
        w.appointmentOnly,
        w.productTypes,
        w.experience,
        w.moderationNote,
      ],
    )
  for (const b of store.batches)
    await db.query(
      `INSERT INTO production_batches (id, workshop_id, code, name, journal, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        b.id,
        b.workshopId,
        b.code,
        b.name,
        JSON.stringify(b.journal),
        b.updatedAt,
      ],
    )
  for (const p of store.products)
    await db.query(
      `INSERT INTO artisan_products (id, workshop_id, batch_id, name, description, price, photo_url,
         product_type, stock_status, hidden, moderation_note, created_at)
       VALUES ($1, $2, $3, $4, '', $5, $6, $7, $8, $9, $10, $11)`,
      [
        p.id,
        p.workshopId,
        p.batchId,
        p.name,
        p.price,
        p.photoUrl,
        p.productType,
        p.stockStatus,
        p.hidden,
        p.moderationNote,
        p.createdAt,
      ],
    )
}

type Run = (body: (repos: Repositories) => Promise<void>) => Promise<void>

class Rollback extends Error {}

const engines: Array<{ name: string; run: Run; skip?: string }> = [
  {
    name: 'trong bộ nhớ',
    run: (body) => body(memoryRepositories(fixture())),
  },
  {
    name: 'PostgreSQL',
    skip: process.env.DATABASE_URL ? undefined : 'chưa có DATABASE_URL',
    run: async (body) => {
      try {
        await database().transaction(async (tx) => {
          await seedPostgres(tx, fixture())
          await body(postgresRepositories(tx))
          throw new Rollback()
        })
      } catch (error) {
        if (!(error instanceof Rollback)) throw error
      }
    },
  },
]

const onlyFixture = <T extends { id: string }>(items: Array<T>) =>
  items.filter((item) => FIXTURE_WORKSHOPS.has(item.id))

for (const { name, run, skip } of engines) {
  describe(`Kho dữ liệu ${name}`, { skip }, () => {
    test('danh bạ chỉ có hộ công khai, nhiều sản phẩm trước', () =>
      run(async ({ workshops }) => {
        const list = onlyFixture(await workshops.listPublic())
        assert.deepEqual(
          list.map((w) => [w.name, w.productCount, w.batchCount]),
          [
            ['Xuong A', 2, 2],
            ['Xuong D', 1, 1],
          ],
        )
        const [a, d] = list
        assert.equal(a.artisanName, 'Nghệ nhân An')
        assert.equal(d.artisanName, null, 'tên rỗng hiện là chưa có tên')
        assert.equal(
          a.coverUrl,
          '/chen.webp',
          'ảnh bìa là sản phẩm hiện mới nhất',
        )
        assert.equal(d.coverUrl, '/d.webp', 'ảnh xưởng được ưu tiên')
        assert.deepEqual(a.openingHours, {
          days: [1, 2, 3],
          opensAt: '08:00',
          closesAt: '17:00',
          appointmentOnly: false,
        })
        assert.deepEqual(d.openingHours, {
          days: [],
          opensAt: null,
          closesAt: null,
          appointmentOnly: true,
        })
      }))

    test('lọc theo loại tính cả loại xưởng khai và loại sản phẩm đang hiện', () =>
      run(async ({ workshops }) => {
        const names = async (type: string) =>
          onlyFixture(await workshops.listPublic(type)).map((w) => w.name)
        assert.deepEqual(await names('Bát đĩa'), ['Xuong A'])
        assert.deepEqual(await names('Ấm chén'), ['Xuong A'])
        assert.deepEqual(await names('Bình, lọ'), ['Xuong D'])
        assert.deepEqual(await names('Cốc'), [], 'sản phẩm đã ẩn không tính')
      }))

    test('trang riêng có sản phẩm và lô theo thứ tự mới nhất', () =>
      run(async ({ workshops }) => {
        const page = await workshops.findPublic(ID.an)
        assert.ok(page)
        assert.deepEqual(page.position, [21.0, 105.9])
        assert.deepEqual(
          page.products.map((p) => p.name),
          ['Chén tống', 'Ấm men lam'],
        )
        assert.deepEqual(page.batches, [
          {
            code: 'LO-ZZZZZ002',
            name: 'Lô ấm chén',
            milestones: 1,
            startedAt: '2026-02-02',
            finishedAt: '2026-02-02',
            coverUrl: null,
            productCount: 1,
          },
          {
            code: 'LO-ZZZZZ001',
            name: 'Lô bát men lam',
            milestones: 2,
            startedAt: '2026-01-05',
            finishedAt: '2026-01-20',
            coverUrl: '/nung.webp',
            productCount: 1,
          },
        ])
      }))

    test('hộ chưa duyệt, bị khóa, bị ẩn hoặc mã sai không có trang', () =>
      run(async ({ workshops }) => {
        for (const id of [ID.binh, ID.cuc, ID.em, 'khong-phai-uuid'])
          assert.equal(await workshops.findPublic(id), null, id)
      }))

    test('thông báo: gửi, đếm chưa đọc, đánh dấu đã đọc', () =>
      run(async ({ notifications }) => {
        await notifications.add('khach@repo.test', {
          kind: 'order',
          title: 'x'.repeat(300),
          body: 'Đơn đã giao',
          link: '/account',
        })
        await notifications.addMany(['khach@repo.test', 'an@repo.test'], {
          kind: 'notice',
          title: 'Thông báo chung',
        })
        await notifications.addMany([], { kind: 'notice', title: 'Bỏ qua' })
        const items = await notifications.listFor('khach@repo.test', 30)
        assert.equal(items.length, 2)
        const order = items.find((item) => item.kind === 'order')
        assert.ok(order)
        assert.equal(order.title.length, 160, 'tiêu đề bị cắt theo giới hạn')
        assert.equal(order.link, '/account')
        assert.match(order.createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
        assert.equal(
          (await notifications.listFor('khach@repo.test', 1)).length,
          1,
        )
        assert.equal(await notifications.countUnread('khach@repo.test'), 2)
        await notifications.markAllRead('khach@repo.test')
        assert.equal(await notifications.countUnread('khach@repo.test'), 0)
        assert.equal(await notifications.countUnread('an@repo.test'), 1)
        assert.ok(
          (await notifications.listFor('khach@repo.test', 30)).every(
            (n) => n.read,
          ),
        )
      }))

    test('thông báo cho tài khoản không tồn tại bị từ chối', () =>
      run(async ({ notifications }) => {
        await assert.rejects(
          notifications.add('khong-co@repo.test', { kind: 'x', title: 'y' }),
        )
      }))

    test('cấu hình: đọc, ghi đè và không bị sửa ngoài ý muốn', () =>
      run(async ({ settings }) => {
        assert.equal(await settings.get('repo-test'), null)
        await settings.set('repo-test', {
          productTypes: ['Bát đĩa'],
          budgets: [],
        })
        await settings.set('repo-test', {
          productTypes: ['Ấm chén', 'Bình, lọ'],
          budgets: ['Dưới 50 triệu'],
        })
        const value = await settings.get<{ productTypes: Array<string> }>(
          'repo-test',
        )
        assert.deepEqual(value, {
          productTypes: ['Ấm chén', 'Bình, lọ'],
          budgets: ['Dưới 50 triệu'],
        })
        value.productTypes.push('Sửa bên ngoài')
        assert.deepEqual(
          (await settings.get<{ productTypes: Array<string> }>('repo-test'))
            ?.productTypes,
          ['Ấm chén', 'Bình, lọ'],
        )
      }))
  })
}

describe('Nghiệp vụ không phụ thuộc kho dữ liệu', () => {
  test('chuông thông báo chạy trên kho trong bộ nhớ mà không cần CSDL', async () => {
    const store = fixture()
    setRepositoryFactory(() => memoryRepositories(store))
    try {
      await memoryRepositories(store).notifications.add('khach@repo.test', {
        kind: 'order',
        title: 'Đơn mới',
      })
      const bell = await getNotifications('khach@repo.test')
      assert.equal(bell.unread, 1)
      assert.equal(bell.items[0].title, 'Đơn mới')
    } finally {
      setRepositoryFactory()
    }
  })
})

after(async () => {
  if (process.env.DATABASE_URL) await database().close()
})
