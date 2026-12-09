import {
  MAX_BATCH_MILESTONES,
  MAX_EXPERIENCE_LENGTH,
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_PHOTOS,
  MAX_STAGE_LENGTH,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  MAX_WORKSHOP_ADDRESS_LENGTH,
  MAX_PRODUCT_PHOTOS,
  MAX_WORKSHOP_PHOTOS,
  STOCK_STATUSES,
  normalizeBatchCode,
} from '#/lib/artisan'
import type { ProductCatalogSearch } from '#/lib/catalog'
import { parseImageUrl } from '#/lib/images'
import { isoDate, isValidDate } from '#/lib/quote'
import { isMapPosition } from '#/lib/village-map'
import { parseWorkshopOpeningHours } from '#/lib/workshop-hours'
import { withQr } from './batch-qr'
import {
  OPENING_HOURS_FIELDS,
  PUBLIC_OWNER,
  VISIBLE_PRODUCT,
} from './public-sql'
import { getCatalog } from './catalog'
import { database, UniqueConstraintError, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import {
  readVariants,
  syncVariantSummary,
  VARIANTS_JSON,
} from './product-variants'
import type {
  ArtisanProduct,
  BatchMilestone,
  ProductionBatch,
  PublicArtisanProduct,
  PublicBatch,
  PublicWorkshopLocation,
  HomeShowcase,
  ShowcaseProduct,
  ShowcaseWorkshop,
  WorkshopProfile,
} from '#/lib/artisan'

const PRODUCT_FIELDS = `id, name, description, price, photo_url AS "photoUrl",
  batch_id AS "batchId", product_type AS "productType", min_order AS "minOrder",
  lead_time_days AS "leadTimeDays", stock_status AS "stockStatus",
  stock_quantity AS "stockQuantity", stock_version AS "stockVersion", hidden, moderation_note AS "moderationNote",
  gallery_urls AS "galleryUrls",
  (moderation_note IS NOT NULL AND moderated_at IS NULL) AS resubmitted,
  ${VARIANTS_JSON('artisan_products')} AS variants`
const PUBLIC_WORKSHOP = `jsonb_build_object('id', w.id, 'name', w.name, 'history', w.history,
  'photoUrls', w.photo_urls, 'certificates', w.certificates) AS workshop`
/** Bảng chữ Crockford Base32: bỏ I, L, O, U để mã dễ đọc và gõ lại. */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function wholeNumber(value: unknown, min: number, max: number) {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  )
}

function unitPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_UNIT_PRICE
  )
}

export async function getWorkshopProfile(email: string) {
  const { rows } = await database().query<WorkshopProfile>(
    `SELECT id, name, history, photo_urls AS "photoUrls", certificates,
            product_types AS "productTypes", experience,
            moderation_note AS "moderationNote",
            (moderation_note IS NOT NULL AND moderated_at IS NULL) AS resubmitted,
            CASE WHEN latitude IS NOT NULL THEN jsonb_build_object(
              'position', ARRAY[latitude, longitude], 'address', address
            ) END AS location,
            ${OPENING_HOURS_FIELDS}
     FROM artisan_workshops w WHERE account_email = $1`,
    [email],
  )
  return rows.at(0) ?? null
}

export async function getPublicWorkshopLocations() {
  const { rows } = await database().query<PublicWorkshopLocation>(
    `SELECT w.id, w.name, ARRAY[w.latitude, w.longitude] AS position, w.address,
            w.experience, w.product_types AS "productTypes",
            (SELECT COUNT(*)::int FROM artisan_products p WHERE p.workshop_id = w.id AND ${VISIBLE_PRODUCT}) AS "productCount",
            ${OPENING_HOURS_FIELDS}
     FROM artisan_workshops w
     JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
     WHERE w.latitude IS NOT NULL ORDER BY w.name, w.id`,
  )
  return rows
}

export async function getArtisanProducts(workshopId: string) {
  const { rows } = await database().query<ArtisanProduct>(
    `SELECT ${PRODUCT_FIELDS} FROM artisan_products
     WHERE workshop_id = $1 ORDER BY created_at DESC, id DESC`,
    [workshopId],
  )
  return rows
}

type CatalogProduct = Pick<
  ArtisanProduct,
  | 'id'
  | 'name'
  | 'price'
  | 'photoUrl'
  | 'productType'
  | 'stockStatus'
  | 'stockQuantity'
>

const CATALOG_PAGE_SIZE = 24

export async function getPublicArtisanProducts({
  workshop,
  type,
  page = 1,
}: ProductCatalogSearch) {
  if (workshop !== undefined && !UUID_V4.test(workshop)) return null
  const {
    rows: [result],
  } = await database().query<{
    workshopName: string | null
    productTypes: Array<string>
    products: Array<CatalogProduct & { workshopName: string }>
    page: number
    pages: number
  }>(
    `WITH public_workshops AS NOT MATERIALIZED (
       SELECT w.id, w.name FROM artisan_workshops w
       JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
       WHERE $1::uuid IS NULL OR w.id = $1
     ), public_products AS NOT MATERIALIZED (
       SELECT p.id, p.name, p.price, p.photo_url, p.product_type, p.stock_status,
              p.stock_quantity, p.created_at, w.name AS workshop_name
       FROM artisan_products p JOIN public_workshops w ON w.id = p.workshop_id
       WHERE ${VISIBLE_PRODUCT}
     ), category_counts AS (
       SELECT product_type, COUNT(*) AS count FROM public_products GROUP BY product_type
     ), catalog AS (
       SELECT COALESCE(ARRAY_AGG(product_type ORDER BY product_type)
                FILTER (WHERE product_type <> ''), '{}') AS "productTypes",
              GREATEST(1, CEIL(COALESCE(SUM(count)
                FILTER (WHERE $2::text IS NULL OR product_type = $2), 0) / $4::int))::int AS pages
       FROM category_counts
     ), pagination AS (
       SELECT catalog.*, LEAST($3::bigint, pages)::int AS page FROM catalog
     ), page_products AS (
       SELECT id, name, price, photo_url AS "photoUrl", product_type AS "productType",
              stock_status AS "stockStatus", stock_quantity AS "stockQuantity",
              workshop_name AS "workshopName", created_at
       FROM public_products WHERE $2::text IS NULL OR product_type = $2
       ORDER BY created_at DESC, id DESC
       LIMIT $4::int OFFSET ((SELECT page FROM pagination) - 1)::bigint * $4::int
     )
     SELECT (SELECT name FROM public_workshops WHERE id = $1) AS "workshopName",
            pagination.*,
            COALESCE((SELECT jsonb_agg(to_jsonb(p) - 'created_at' ORDER BY created_at DESC, id DESC)
                      FROM page_products p), '[]') AS products
     FROM pagination`,
    [workshop ?? null, type ?? null, page, CATALOG_PAGE_SIZE],
  )
  return workshop && result.workshopName === null ? null : result
}

export async function getPublicArtisanProduct(
  id: string,
): Promise<PublicArtisanProduct | null> {
  if (!UUID_V4.test(id)) return null
  const { rows } = await database().query<
    Omit<PublicArtisanProduct, 'batch'> & {
      batch: Pick<ProductionBatch, 'code' | 'name' | 'journal'>
    }
  >(
    `SELECT p.id, p.name, p.description, p.price, p.photo_url AS "photoUrl",
            p.gallery_urls AS "galleryUrls",
            p.product_type AS "productType", p.min_order AS "minOrder",
            p.lead_time_days AS "leadTimeDays", p.stock_status AS "stockStatus",
            p.stock_quantity AS "stockQuantity", p.stock_version AS "stockVersion", ${VARIANTS_JSON('p')} AS variants,
            jsonb_build_object('code', b.code, 'name', b.name, 'journal', b.journal) AS batch,
            ${PUBLIC_WORKSHOP}
     FROM artisan_products p JOIN artisan_workshops w ON w.id = p.workshop_id
     JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
     JOIN production_batches b ON b.id = p.batch_id
     WHERE p.id = $1 AND ${VISIBLE_PRODUCT}`,
    [id],
  )
  const product = rows.at(0)
  return product ? { ...product, batch: await withQr(product.batch) } : null
}

export async function getArtisanBatches(workshopId: string) {
  const { rows } = await database().query<ProductionBatch>(
    `SELECT b.id, b.code, b.name, b.journal, COUNT(p.id)::int AS "productCount"
     FROM production_batches b LEFT JOIN artisan_products p ON p.batch_id = b.id
     WHERE b.workshop_id = $1
     GROUP BY b.id ORDER BY b.created_at DESC, b.id DESC`,
    [workshopId],
  )
  return Promise.all(rows.map(withQr))
}

/** Trang công khai của lô; chỉ hiển thị lô của xưởng đã được duyệt. */
export async function getPublicBatch(
  value: string,
): Promise<PublicBatch | null> {
  const code = normalizeBatchCode(value)
  if (!code) return null
  const { rows } = await database().query<Omit<PublicBatch, 'url' | 'qrSvg'>>(
    `SELECT b.code, b.name, b.journal,
            to_char(b.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "createdAt",
            ${PUBLIC_WORKSHOP},
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'price', p.price,
                       'photoUrl', p.photo_url) ORDER BY p.created_at DESC, p.id DESC)
              FROM artisan_products p WHERE p.batch_id = b.id AND ${VISIBLE_PRODUCT}
            ), '[]'::jsonb) AS products
     FROM production_batches b JOIN artisan_workshops w ON w.id = b.workshop_id
     JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}
     WHERE b.code = $1`,
    [code],
  )
  const batch = rows.at(0)
  return batch ? withQr(batch) : null
}

/** Kiểm tra danh sách mốc: 1–12 mốc, ngày không lùi và không quá hôm nay. */
function parseBatchJournal(value: unknown): Array<BatchMilestone> | null {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > MAX_BATCH_MILESTONES
  )
    return null
  const today = isoDate(0)
  const milestones: Array<BatchMilestone> = []
  for (const entry of value as Array<unknown>) {
    if (
      !record(entry) ||
      typeof entry.date !== 'string' ||
      !isValidDate(entry.date) ||
      entry.date < '0001-01-01' ||
      entry.date > today ||
      entry.date < (milestones.at(-1)?.date ?? '') ||
      !Array.isArray(entry.photoUrls) ||
      entry.photoUrls.length > MAX_MILESTONE_PHOTOS
    )
      return null
    const stage = cleanText(entry.stage, 1, MAX_STAGE_LENGTH)
    const note = cleanText(entry.note, 0, MAX_MILESTONE_NOTE_LENGTH)
    const photoUrls = (entry.photoUrls as Array<unknown>).map(parseImageUrl)
    if (stage === null || note === null || photoUrls.some((url) => !url))
      return null
    milestones.push({
      stage,
      date: entry.date,
      note,
      photoUrls: photoUrls as Array<string>,
    })
  }
  return milestones
}

function newBatchCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return `LO-${Array.from(bytes, (byte) => CODE_ALPHABET[byte % 32]).join('')}`
}

export async function saveProductionBatch(email: string, value: unknown) {
  if (!record(value)) return 400
  const { id } = value
  const name = cleanText(value.name, 2, 120)
  const journal = parseBatchJournal(value.journal)
  if (typeof id !== 'string' || !UUID_V4.test(id) || !name || !journal)
    return 400

  // Mã lô được sinh một lần khi tạo; trùng mã (rất hiếm) thì sinh lại.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const result = await database().query(
        `INSERT INTO production_batches (id, workshop_id, code, name, journal)
         SELECT $1::uuid, w.id, $2, $3, $4::jsonb FROM artisan_workshops w
         JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
         WHERE w.account_email = $5
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, journal = EXCLUDED.journal,
           updated_at = CURRENT_TIMESTAMP
         WHERE production_batches.workshop_id = EXCLUDED.workshop_id`,
        [id, newBatchCode(), name, JSON.stringify(journal), email],
      )
      return result.rowCount ? 200 : 403
    } catch (error) {
      const duplicateCode =
        error instanceof UniqueConstraintError &&
        error.constraint === 'production_batches_code_key'
      if (!duplicateCode) throw error
    }
  }
  return 503
}

export async function saveWorkshopProfile(email: string, value: unknown) {
  if (!record(value)) return 400
  const catalog = await getCatalog()
  const name = cleanText(value.name, 2, 120)
  const history = cleanText(value.history, 1, 2000)
  const certificates = cleanText(value.certificates, 0, 1200)
  const experience = cleanText(value.experience ?? '', 0, MAX_EXPERIENCE_LENGTH)
  const productTypes = value.productTypes ?? []
  if (
    !name ||
    !history ||
    certificates === null ||
    experience === null ||
    !Array.isArray(productTypes) ||
    productTypes.some(
      (type, index) =>
        typeof type !== 'string' ||
        !catalog.productTypes.includes(type) ||
        productTypes.indexOf(type) !== index,
    ) ||
    !Array.isArray(value.photoUrls) ||
    value.photoUrls.length > MAX_WORKSHOP_PHOTOS
  )
    return 400
  const photos = (value.photoUrls as Array<unknown>).map(parseImageUrl)
  if (photos.some((url) => url === null)) return 400
  const location = value.location
  let latitude: number | null = null
  let longitude: number | null = null
  let address: string | null = null
  if (location !== undefined && location !== null) {
    if (!record(location) || !isMapPosition(location.position)) return 400
    latitude = location.position[0]
    longitude = location.position[1]
    if (location.address !== null) {
      address = cleanText(location.address, 1, MAX_WORKSHOP_ADDRESS_LENGTH)
      if (address === null) return 400
    }
  }
  const openingHours = parseWorkshopOpeningHours(value.openingHours ?? null)
  if (openingHours === undefined) return 400

  const result = await database().query(
    `INSERT INTO artisan_workshops (
       id, account_email, name, history, photo_urls, certificates, latitude, longitude, address,
       visit_days, opens_at, closes_at, appointment_only, product_types, experience
     ) SELECT $1::uuid, email, $3, $4, $5::text[], $6, $7, $8, $9,
              $11, $12, $13, $14, $16::text[], $17 FROM accounts
     WHERE email = $2 AND artisan_status = 'approved'
     ON CONFLICT (account_email) DO UPDATE SET name = EXCLUDED.name,
       history = EXCLUDED.history, photo_urls = EXCLUDED.photo_urls,
       certificates = EXCLUDED.certificates,
       product_types = EXCLUDED.product_types, experience = EXCLUDED.experience,
       moderated_at = CASE WHEN artisan_workshops.moderation_note IS NULL
         THEN artisan_workshops.moderated_at END,
       latitude = CASE WHEN $10 THEN EXCLUDED.latitude ELSE artisan_workshops.latitude END,
       longitude = CASE WHEN $10 THEN EXCLUDED.longitude ELSE artisan_workshops.longitude END,
       address = CASE WHEN $10 THEN EXCLUDED.address ELSE artisan_workshops.address END,
       visit_days = CASE WHEN $15 THEN EXCLUDED.visit_days ELSE artisan_workshops.visit_days END,
       opens_at = CASE WHEN $15 THEN EXCLUDED.opens_at ELSE artisan_workshops.opens_at END,
       closes_at = CASE WHEN $15 THEN EXCLUDED.closes_at ELSE artisan_workshops.closes_at END,
       appointment_only = CASE WHEN $15 THEN EXCLUDED.appointment_only ELSE artisan_workshops.appointment_only END`,
    [
      crypto.randomUUID(),
      email,
      name,
      history,
      photos,
      certificates,
      latitude,
      longitude,
      address,
      location !== undefined,
      openingHours?.days.length ? openingHours.days : null,
      openingHours?.opensAt ?? null,
      openingHours?.closesAt ?? null,
      openingHours?.appointmentOnly ?? false,
      value.openingHours !== undefined,
      productTypes,
      experience,
    ],
  )
  return result.rowCount ? 200 : 403
}

export async function saveArtisanProduct(email: string, value: unknown) {
  if (!record(value)) return 400
  const variants =
    value.variants === undefined ? undefined : readVariants(value.variants)
  if (variants === null) return 400
  if (
    value.stockVersion !== undefined &&
    !wholeNumber(value.stockVersion, 0, 2_147_483_647)
  )
    return 400
  const catalog = await getCatalog()
  const {
    id,
    price,
    batchId,
    productType,
    minOrder,
    leadTimeDays,
    stockStatus,
    stockQuantity,
    hidden,
  } = value
  const name = cleanText(value.name, 2, 120)
  const description = cleanText(value.description, 1, 1200)
  const photoUrl = parseImageUrl(value.photoUrl)
  // Ảnh phụ không gửi kèm thì giữ nguyên (form cũ, cập nhật tồn kho nhanh).
  const galleryProvided = value.galleryUrls !== undefined
  const gallery = Array.isArray(value.galleryUrls)
    ? (value.galleryUrls as Array<unknown>).map(parseImageUrl)
    : []
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    typeof batchId !== 'string' ||
    !UUID_V4.test(batchId) ||
    typeof productType !== 'string' ||
    !catalog.productTypes.includes(productType) ||
    !wholeNumber(minOrder, 1, 1_000_000) ||
    (leadTimeDays != null && !wholeNumber(leadTimeDays, 1, 365)) ||
    typeof stockStatus !== 'string' ||
    !Object.hasOwn(STOCK_STATUSES, stockStatus) ||
    (stockStatus === 'in-stock' && stockQuantity == null) ||
    (stockQuantity != null &&
      !wholeNumber(stockQuantity, 0, MAX_STOCK_QUANTITY)) ||
    typeof hidden !== 'boolean' ||
    !unitPrice(price) ||
    !name ||
    !description ||
    !photoUrl ||
    (galleryProvided && !Array.isArray(value.galleryUrls)) ||
    gallery.length > MAX_PRODUCT_PHOTOS - 1 ||
    gallery.some((url) => url === null)
  )
    return 400

  // Lô phải thuộc chính xưởng của nghệ nhân đang đăng sản phẩm.
  return withTransaction(async (client) => {
    const current = await client.query<{
      stock_version: number
      account_email: string
    }>(
      `SELECT p.stock_version,w.account_email FROM artisan_products p JOIN artisan_workshops w ON w.id=p.workshop_id WHERE p.id=$1 FOR UPDATE OF p`,
      [id],
    )
    if (current.rows.length && current.rows[0].account_email !== email)
      return 403
    if (
      current.rows.length &&
      value.stockVersion !== undefined &&
      current.rows[0].stock_version !== value.stockVersion
    )
      return 409
    if (variants?.length) {
      const pendingBase = await client.query(
        `SELECT 1 FROM retail_orders WHERE product_id=$1 AND variant_id IS NULL AND reserved>0 AND status IN ('placed','confirmed','in-production') LIMIT 1`,
        [id],
      )
      if (pendingBase.rowCount) return 423
    }
    if (variants?.length) {
      const foreign = await client.query(
        'SELECT 1 FROM artisan_product_variants WHERE id=ANY($1::uuid[]) AND product_id<>$2',
        [variants.map((v) => v.id), id],
      )
      if (foreign.rowCount) return 403
    }
    const result = await client.query(
      `INSERT INTO artisan_products (
       id, workshop_id, name, description, price, photo_url, batch_id, product_type,
       min_order, lead_time_days, stock_status, stock_quantity, hidden, gallery_urls
     ) SELECT $1::uuid, w.id, $2, $3, $4::integer, $5, b.id, $8,
       $9, $10, $11, $12, $13, $15::text[] FROM artisan_workshops w
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
     JOIN production_batches b ON b.id = $6::uuid AND b.workshop_id = w.id
     WHERE w.account_email = $7
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,
       price = EXCLUDED.price, photo_url = EXCLUDED.photo_url, batch_id = EXCLUDED.batch_id,
       product_type = EXCLUDED.product_type, min_order = EXCLUDED.min_order,
       lead_time_days = CASE WHEN $14::boolean THEN EXCLUDED.lead_time_days
         ELSE artisan_products.lead_time_days END,
       stock_status = EXCLUDED.stock_status, stock_quantity = EXCLUDED.stock_quantity,
       hidden = EXCLUDED.hidden, stock_version = artisan_products.stock_version + 1,
       gallery_urls = CASE WHEN $16::boolean THEN EXCLUDED.gallery_urls
         ELSE artisan_products.gallery_urls END,
       -- Sản phẩm bị ẩn được sửa lại thì chuyển sang chờ Ban quản lý xem lại.
       moderated_at = CASE WHEN artisan_products.moderation_note IS NULL
         THEN artisan_products.moderated_at END
     WHERE artisan_products.workshop_id = EXCLUDED.workshop_id`,
      [
        id,
        name,
        description,
        price,
        photoUrl,
        batchId,
        email,
        productType,
        minOrder,
        leadTimeDays ?? null,
        stockStatus,
        stockStatus === 'out-of-stock'
          ? 0
          : stockStatus === 'made-to-order'
            ? null
            : stockQuantity,
        hidden,
        leadTimeDays !== undefined,
        gallery,
        galleryProvided,
      ],
    )
    if (!result.rowCount) return 403
    if (variants !== undefined) {
      await client.query(
        'UPDATE artisan_product_variants SET active=FALSE WHERE product_id=$1',
        [id],
      )
      for (const [position, variant] of variants.entries()) {
        const saved = await client.query(
          `INSERT INTO artisan_product_variants (id,product_id,name,price,stock_status,stock_quantity,position)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,price=EXCLUDED.price,
          stock_status=EXCLUDED.stock_status,stock_quantity=EXCLUDED.stock_quantity,position=EXCLUDED.position,active=TRUE
        WHERE artisan_product_variants.product_id=EXCLUDED.product_id`,
          [
            variant.id,
            id,
            variant.name,
            variant.price,
            variant.stockStatus,
            variant.stockQuantity,
            position,
          ],
        )
        if (!saved.rowCount)
          throw new Error('Variant ownership changed while saving')
      }
    }
    await syncVariantSummary(client, id)
    return 200
  })
}

export async function saveQuoteReply(email: string, value: unknown) {
  if (!record(value)) return 400
  const { id, unitPrice: price } = value
  const message = cleanText(value.message, 1, 1200)
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    !message ||
    (price !== null && !unitPrice(price))
  )
    return 400

  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      workshop_id: string
      status: string
      quantity: number
    }>(
      `SELECT w.id AS workshop_id, q.status, allocation.quantity FROM quotes q
       JOIN artisan_workshops w ON w.account_email = $2
       JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
       JOIN LATERAL jsonb_to_recordset(q.allocations) AS allocation("workshopId" text, quantity integer)
         ON allocation."workshopId" = w.id::text
       WHERE q.id = $1
       FOR UPDATE OF q`,
      [id, email],
    )
    const quote = rows.at(0)
    if (!quote) return 404
    if (quote.status === 'completed') return 409
    await client.query(
      `INSERT INTO artisan_quote_replies (quote_id, workshop_id, message, unit_price, quantity)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (quote_id, workshop_id) DO UPDATE SET message = EXCLUDED.message,
         unit_price = EXCLUDED.unit_price, quantity = EXCLUDED.quantity,
         updated_at = CURRENT_TIMESTAMP`,
      [id, quote.workshop_id, message, price, quote.quantity],
    )
    return 200
  })
}

const APPROVED_WORKSHOP = `artisan_workshops w
  JOIN accounts a ON a.email = w.account_email AND ${PUBLIC_OWNER}`

/** Dữ liệu trang chủ: sản phẩm mới, các xưởng, số liệu và lô gần nhất. */
export async function getHomeShowcase(): Promise<HomeShowcase> {
  const db = database()
  const [products, workshops, counts, batches, locations] = await Promise.all([
    db.query<ShowcaseProduct>(
      `SELECT p.id, p.name, p.price, p.photo_url AS "photoUrl",
              p.product_type AS "productType", w.id AS "workshopId",
              w.name AS "workshopName", b.code AS "batchCode"
       FROM artisan_products p JOIN ${APPROVED_WORKSHOP} ON w.id = p.workshop_id
       JOIN production_batches b ON b.id = p.batch_id
       WHERE ${VISIBLE_PRODUCT}
       ORDER BY p.created_at DESC, p.id DESC LIMIT 12`,
    ),
    db.query<ShowcaseWorkshop>(
      `SELECT w.id, w.name, w.history, w.product_types AS "productTypes", w.experience,
              w.latitude IS NOT NULL AS "hasLocation", ${OPENING_HOURS_FIELDS},
              COUNT(p.id)::int AS "productCount",
              COALESCE(w.photo_urls[1],
                (ARRAY_AGG(p.photo_url ORDER BY p.created_at DESC)
                  FILTER (WHERE p.id IS NOT NULL))[1]) AS "photoUrl"
       FROM ${APPROVED_WORKSHOP}
       LEFT JOIN artisan_products p ON p.workshop_id = w.id AND ${VISIBLE_PRODUCT}
       GROUP BY w.id ORDER BY "productCount" DESC, w.name, w.id LIMIT 8`,
    ),
    db.query<HomeShowcase['counts']>(
      `SELECT (SELECT COUNT(*) FROM ${APPROVED_WORKSHOP})::int AS workshops,
              (SELECT COUNT(*) FROM artisan_products p
                 JOIN ${APPROVED_WORKSHOP} ON w.id = p.workshop_id
                 WHERE ${VISIBLE_PRODUCT})::int AS products,
              (SELECT COUNT(*) FROM production_batches b
                 JOIN ${APPROVED_WORKSHOP} ON w.id = b.workshop_id)::int AS batches`,
    ),
    db.query<NonNullable<HomeShowcase['latestBatch']>>(
      `SELECT b.code, b.name, b.journal->0->>'date' AS "startedAt",
              b.journal->-1->>'date' AS "finishedAt"
       FROM production_batches b JOIN ${APPROVED_WORKSHOP} ON w.id = b.workshop_id
       ORDER BY b.updated_at DESC, b.id DESC LIMIT 1`,
    ),
    getPublicWorkshopLocations(),
  ])
  return {
    products: products.rows,
    workshops: workshops.rows,
    locations,
    counts: counts.rows[0],
    latestBatch: batches.rows.at(0) ?? null,
  }
}
