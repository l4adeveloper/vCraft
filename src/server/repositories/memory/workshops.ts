import { UUID_V4 } from '../../http'
import { WORKSHOP_PAGE_LIMITS } from '../contract'
import { isPublicWorkshop, isVisibleProduct } from '../visibility'
import type { WorkshopRepository } from '../contract'
import type { MemoryStore, ProductRecord, WorkshopRecord } from './store'
import type { WorkshopPage, WorkshopSummary } from '#/lib/artisan'

const newestFirst = (
  a: { at: string; id: string },
  b: { at: string; id: string },
) =>
  Date.parse(b.at) - Date.parse(a.at) ||
  (b.id < a.id ? -1 : b.id > a.id ? 1 : 0)

export class MemoryWorkshopRepository implements WorkshopRepository {
  constructor(private readonly store: MemoryStore) {}

  async listPublic(type?: string) {
    return this.publicWorkshops()
      .filter(
        (workshop) =>
          type === undefined ||
          workshop.productTypes.includes(type) ||
          this.visibleProducts(workshop.id).some(
            (product) => product.productType === type,
          ),
      )
      .map((workshop) => this.summary(workshop))
      .sort(
        (a, b) =>
          b.productCount - a.productCount ||
          a.name.localeCompare(b.name) ||
          (a.id < b.id ? -1 : 1),
      )
  }

  async findPublic(id: string): Promise<WorkshopPage | null> {
    if (!UUID_V4.test(id)) return null
    const workshop = this.publicWorkshops().find((item) => item.id === id)
    if (!workshop) return null
    const products = this.visibleProducts(id)
      .slice(0, WORKSHOP_PAGE_LIMITS.products)
      .map(
        ({
          id: productId,
          name,
          price,
          photoUrl,
          productType,
          stockStatus,
        }) => ({
          id: productId,
          name,
          price,
          photoUrl,
          productType,
          stockStatus,
        }),
      )
    const batches = this.store.batches
      .filter((batch) => batch.workshopId === id)
      .sort((a, b) =>
        newestFirst(
          { at: a.updatedAt, id: a.id },
          { at: b.updatedAt, id: b.id },
        ),
      )
      .slice(0, WORKSHOP_PAGE_LIMITS.batches)
      .map((batch) => ({
        code: batch.code,
        name: batch.name,
        milestones: batch.journal.length,
        startedAt: batch.journal.at(0)?.date ?? null,
        finishedAt: batch.journal.at(-1)?.date ?? null,
        coverUrl:
          batch.journal.find((milestone) => milestone.photoUrls.length > 0)
            ?.photoUrls[0] ?? null,
        productCount: this.store.products.filter(
          (product) =>
            product.batchId === batch.id && isVisibleProduct(product),
        ).length,
      }))
    return {
      ...this.summary(workshop),
      history: workshop.history,
      photoUrls: [...workshop.photoUrls],
      certificates: workshop.certificates,
      position: workshop.position,
      products,
      batches,
    }
  }

  private publicWorkshops() {
    return this.store.workshops.filter((workshop) =>
      isPublicWorkshop(
        this.store.accounts.find(
          (account) => account.email === workshop.ownerEmail,
        ),
        workshop,
      ),
    )
  }

  /** Sản phẩm đang hiện của xưởng, mới nhất trước. */
  private visibleProducts(workshopId: string): Array<ProductRecord> {
    return this.store.products
      .filter(
        (product) =>
          product.workshopId === workshopId && isVisibleProduct(product),
      )
      .sort((a, b) =>
        newestFirst(
          { at: a.createdAt, id: a.id },
          { at: b.createdAt, id: b.id },
        ),
      )
  }

  private summary(workshop: WorkshopRecord): WorkshopSummary {
    const owner = this.store.accounts.find(
      (account) => account.email === workshop.ownerEmail,
    )
    const products = this.visibleProducts(workshop.id)
    const hasHours = workshop.visitDays !== null || workshop.appointmentOnly
    return {
      id: workshop.id,
      name: workshop.name,
      artisanName: owner?.displayName || null,
      coverUrl: workshop.photoUrls.at(0) ?? products.at(0)?.photoUrl ?? null,
      productTypes: [...workshop.productTypes],
      experience: workshop.experience,
      address: workshop.address,
      openingHours: hasHours
        ? {
            days: [...(workshop.visitDays ?? [])],
            opensAt: workshop.opensAt,
            closesAt: workshop.closesAt,
            appointmentOnly: workshop.appointmentOnly,
          }
        : null,
      productCount: products.length,
      batchCount: this.store.batches.filter(
        (batch) => batch.workshopId === workshop.id,
      ).length,
    }
  }
}
