import {
  MAX_UNIT_PRICE,
  MAX_WORKSHOP_ADDRESS_LENGTH,
  MAX_WORKSHOP_PHOTOS,
  PRODUCTION_STAGES,
  parseHttpsImageUrl,
} from '#/lib/artisan'
import { isoDate, isValidDate } from '#/lib/quote'
import { isMapPosition } from '#/lib/village-map'
import { parseWorkshopOpeningHours } from '#/lib/workshop-hours'
import { database, withTransaction } from './db'
import { cleanText, record, UUID_V4 } from './http'
import type {
  ArtisanProduct,
  JournalEntry,
  PublicArtisanProduct,
  PublicWorkshopLocation,
  WorkshopProfile,
} from '#/lib/artisan'

const PRODUCT_FIELDS =
  'id, name, description, price, photo_url AS "photoUrl", journal'
const OPENING_HOURS_FIELDS = `CASE WHEN w.visit_days IS NOT NULL OR w.appointment_only
  THEN jsonb_build_object(
    'days', COALESCE(w.visit_days, '{}'::SMALLINT[]),
    'opensAt', LEFT(w.opens_at::text, 5),
    'closesAt', LEFT(w.closes_at::text, 5),
    'appointmentOnly', w.appointment_only
  ) END AS "openingHours"`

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
            ${OPENING_HOURS_FIELDS}
     FROM artisan_workshops w
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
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

type CatalogProduct = Pick<ArtisanProduct, 'id' | 'name' | 'price' | 'photoUrl'>

export async function getPublicArtisanProducts(workshopId?: string) {
  if (workshopId !== undefined && !UUID_V4.test(workshopId)) return null
  const { rows } = await database().query<
    (CatalogProduct | { [Key in keyof CatalogProduct]: null }) & {
      workshopName: string
    }
  >(
    `SELECT p.id, p.name, p.price, p.photo_url AS "photoUrl",
            w.name AS "workshopName"
     FROM artisan_workshops w
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
     LEFT JOIN artisan_products p ON p.workshop_id = w.id
     WHERE ($1::uuid IS NULL AND p.id IS NOT NULL) OR w.id = $1
     ORDER BY p.created_at DESC, p.id DESC`,
    [workshopId ?? null],
  )

  const workshopName = workshopId ? rows.at(0)?.workshopName : null
  if (workshopName === undefined) return null
  return { workshopName, products: rows.filter((row) => row.id !== null) }
}

export async function getPublicArtisanProduct(id: string) {
  if (!UUID_V4.test(id)) return null
  const { rows } = await database().query<PublicArtisanProduct>(
    `SELECT p.id, p.name, p.description, p.price, p.photo_url AS "photoUrl", p.journal,
            jsonb_build_object('id', w.id, 'name', w.name, 'history', w.history,
              'photoUrls', w.photo_urls, 'certificates', w.certificates) AS workshop
     FROM artisan_products p JOIN artisan_workshops w ON w.id = p.workshop_id
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
     WHERE p.id = $1`,
    [id],
  )
  return rows.at(0) ?? null
}

export async function saveWorkshopProfile(email: string, value: unknown) {
  if (!record(value)) return 400
  const name = cleanText(value.name, 2, 120)
  const history = cleanText(value.history, 1, 2000)
  const certificates = cleanText(value.certificates, 0, 1200)
  if (
    !name ||
    !history ||
    certificates === null ||
    !Array.isArray(value.photoUrls) ||
    value.photoUrls.length > MAX_WORKSHOP_PHOTOS
  )
    return 400
  const photos = (value.photoUrls as Array<unknown>).map(parseHttpsImageUrl)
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
       visit_days, opens_at, closes_at, appointment_only
     ) SELECT $1::uuid, email, $3, $4, $5::text[], $6, $7, $8, $9,
              $11, $12, $13, $14 FROM accounts
     WHERE email = $2 AND artisan_status = 'approved'
     ON CONFLICT (account_email) DO UPDATE SET name = EXCLUDED.name,
       history = EXCLUDED.history, photo_urls = EXCLUDED.photo_urls,
       certificates = EXCLUDED.certificates,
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
    ],
  )
  return result.rowCount ? 200 : 403
}

export async function saveArtisanProduct(email: string, value: unknown) {
  if (!record(value)) return 400
  const { id, price, journal } = value
  const name = cleanText(value.name, 2, 120)
  const description = cleanText(value.description, 1, 1200)
  const photoUrl = parseHttpsImageUrl(value.photoUrl)
  if (
    typeof id !== 'string' ||
    !UUID_V4.test(id) ||
    !unitPrice(price) ||
    !name ||
    !description ||
    !photoUrl ||
    !Array.isArray(journal) ||
    journal.length !== PRODUCTION_STAGES.length
  )
    return 400

  const entries: Array<JournalEntry> = []
  const today = isoDate(0)
  for (const entry of journal as Array<unknown>) {
    if (
      !record(entry) ||
      typeof entry.date !== 'string' ||
      !isValidDate(entry.date) ||
      entry.date < '0001-01-01' ||
      entry.date > today ||
      entry.date < (entries.at(-1)?.date ?? '')
    )
      return 400
    const note = cleanText(entry.note, 0, 400)
    if (note === null) return 400
    entries.push({ date: entry.date, note })
  }

  const result = await database().query(
    `INSERT INTO artisan_products (id, workshop_id, name, description, price, photo_url, journal)
     SELECT $1::uuid, w.id, $2, $3, $4::integer, $5, $6::jsonb FROM artisan_workshops w
     JOIN accounts a ON a.email = w.account_email AND a.artisan_status = 'approved'
     WHERE w.account_email = $7
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description,
       price = EXCLUDED.price, photo_url = EXCLUDED.photo_url, journal = EXCLUDED.journal
     WHERE artisan_products.workshop_id = EXCLUDED.workshop_id`,
    [id, name, description, price, photoUrl, JSON.stringify(entries), email],
  )
  return result.rowCount ? 200 : 403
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
