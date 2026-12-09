import { useContext, useId, useRef, useState } from 'react'
import {
  MAX_PRODUCT_PHOTOS,
  MAX_STOCK_QUANTITY,
  MAX_UNIT_PRICE,
  STOCK_STATUSES,
} from '#/lib/artisan'
import { useCatalog } from '#/lib/use-catalog'
import { FieldErrors } from './field-errors'
import { ImageUploader } from './ImageUploader'
import { ProductVariantEditor } from './ProductVariantEditor'
import { workshopPhotoUrls } from './workspace-validation'
import type {
  ArtisanProduct,
  ProductionBatch,
  StockStatus,
} from '#/lib/artisan'
import { WorkspaceField, WorkspaceForm } from './workspace-form'

function BatchSelect({
  batches,
  defaultValue,
}: {
  batches: Array<ProductionBatch>
  defaultValue?: string
}) {
  const id = useId()
  const error = useContext(FieldErrors).batchId
  return (
    <div className={error ? 'field is-invalid' : 'field'}>
      <label htmlFor={id}>
        Lô sản xuất
        <span className="field__mark" aria-hidden="true">
          {' '}
          *
        </span>
      </label>
      <select
        id={id}
        name="batchId"
        required
        defaultValue={defaultValue ?? ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
      >
        <option value="">Chọn lô</option>
        {batches.map((batch) => (
          <option key={batch.id} value={batch.id}>
            {batch.name} · {batch.code}
          </option>
        ))}
      </select>
      <small id={`${id}-hint`}>
        Sản phẩm dùng nhật ký và mã QR của lô đã chọn
      </small>
      {error && (
        <small id={`${id}-error`} className="field__error">
          {error}
        </small>
      )}
    </div>
  )
}

function ProductTypeSelect({ defaultValue }: { defaultValue?: string }) {
  const id = useId()
  const catalog = useCatalog()
  const error = useContext(FieldErrors).productType
  return (
    <div className={error ? 'field is-invalid' : 'field'}>
      <label htmlFor={id}>
        Phân loại
        <span className="field__mark" aria-hidden="true">
          {' '}
          *
        </span>
      </label>
      <select
        id={id}
        name="productType"
        required
        data-missing="Chọn phân loại của sản phẩm"
        defaultValue={defaultValue ?? ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <option value="">Chọn phân loại</option>
        {catalog.productTypes.map((type) => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
      </select>
      {error && (
        <small id={`${id}-error`} className="field__error">
          {error}
        </small>
      )}
    </div>
  )
}

function StockStatusSelect({
  value,
  onChange,
}: {
  value: StockStatus
  onChange: (value: StockStatus) => void
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>Tình trạng hàng</label>
      <select
        id={id}
        name="stockStatus"
        value={value}
        onChange={(event) => onChange(event.target.value as StockStatus)}
      >
        {(Object.keys(STOCK_STATUSES) as Array<StockStatus>).map((status) => (
          <option key={status} value={status}>
            {STOCK_STATUSES[status]}
          </option>
        ))}
      </select>
    </div>
  )
}

function productPhotos(fields: FormData) {
  return workshopPhotoUrls(String(fields.get('photos') ?? ''))
}

export function ProductForm({
  product,
  batches,
}: {
  product?: ArtisanProduct
  batches: Array<ProductionBatch>
}) {
  const pendingId = useRef<string | null>(null)
  const [stockStatus, setStockStatus] = useState<StockStatus>(
    product?.stockStatus ?? 'in-stock',
  )
  const [variants, setVariants] = useState(product?.variants ?? [])

  return (
    <WorkspaceForm
      action="product"
      label={product ? 'Lưu thay đổi' : 'Đăng sản phẩm'}
      describeError={(status) =>
        status === 423
          ? 'Sản phẩm còn đơn cũ đang giữ hàng. Hoàn tất, hủy hoặc từ chối các đơn đó trước khi chuyển sang quản lý kho theo bộ / phiên bản'
          : status === 409
            ? 'Giá hoặc kho vừa thay đổi (có thể có đơn mới). Tải lại trang để xem số lượng mới trước khi lưu'
            : status === 400
              ? 'Kiểm tra các ô bắt buộc và tên từng lựa chọn. Tên bộ / phiên bản không được trùng nhau'
              : 'Chưa lưu được sản phẩm. Kiểm tra quyền của xưởng rồi thử lại'
      }
      read={(fields) => {
        const id = product?.id ?? (pendingId.current ??= crypto.randomUUID())
        return {
          id,
          name: fields.get('name'),
          description: fields.get('description'),
          price: variants[0]?.price ?? Number(fields.get('price')),
          // Ảnh đầu tiên là ảnh bìa, các ảnh sau là ảnh phụ trong bộ ảnh.
          photoUrl: productPhotos(fields)[0] ?? '',
          galleryUrls: productPhotos(fields).slice(1),
          batchId: fields.get('batchId'),
          productType: fields.get('productType'),
          minOrder: Number(fields.get('minOrder')),
          leadTimeDays: fields.get('leadTimeDays')
            ? Number(fields.get('leadTimeDays'))
            : null,
          variants,
          stockVersion: product?.stockVersion,
          stockStatus: variants[0]?.stockStatus ?? fields.get('stockStatus'),
          stockQuantity: variants.length
            ? variants[0].stockQuantity
            : stockStatus === 'out-of-stock'
              ? 0
              : fields.get('stockQuantity')
                ? Number(fields.get('stockQuantity'))
                : null,
          hidden: fields.has('hidden'),
        }
      }}
      onSaved={(form) => {
        if (!product) {
          pendingId.current = null
          form.reset()
          setStockStatus('in-stock')
          setVariants([])
        }
      }}
    >
      <div className="artisan-form__pair">
        <WorkspaceField
          name="name"
          label="Tên sản phẩm"
          defaultValue={product?.name}
          required
          minLength={2}
          maxLength={120}
        />
        <WorkspaceField
          name="price"
          label="Giá bán mỗi sản phẩm (₫)"
          type="number"
          defaultValue={product?.price}
          required
          disabled={!!variants.length}
          min={1}
          max={MAX_UNIT_PRICE}
          step={1}
        />
      </div>
      {product?.moderationNote && (
        <p className="form-alert" role="alert">
          {product.resubmitted
            ? 'Đã gửi bản sửa, đang chờ Ban quản lý xem lại. '
            : 'Ban quản lý đã ẩn sản phẩm này. Sửa theo góp ý rồi lưu để gửi lại. '}
          Lý do: {product.moderationNote}
        </p>
      )}
      <ProductTypeSelect defaultValue={product?.productType ?? undefined} />
      <div className="artisan-form__pair">
        <WorkspaceField
          name="minOrder"
          label="Đặt tối thiểu (sản phẩm)"
          type="number"
          defaultValue={product?.minOrder ?? 1}
          required
          min={1}
          max={1_000_000}
          step={1}
        />
        <WorkspaceField
          name="leadTimeDays"
          label="Thời gian làm (ngày)"
          type="number"
          defaultValue={product?.leadTimeDays ?? ''}
          min={1}
          max={365}
          step={1}
        />
      </div>
      <fieldset className="product-base-stock" disabled={!!variants.length}>
        <div className="artisan-form__pair artisan-form__pair--stock">
          <StockStatusSelect value={stockStatus} onChange={setStockStatus} />
          <WorkspaceField
            name="stockQuantity"
            label="Số lượng sẵn có để bán"
            type="number"
            defaultValue={product?.stockQuantity ?? ''}
            required={stockStatus === 'in-stock'}
            disabled={stockStatus !== 'in-stock'}
            min={0}
            max={MAX_STOCK_QUANTITY}
            step={1}
            hint={
              stockStatus === 'in-stock'
                ? 'Số hàng còn có thể bán ngay. Tự trừ khi khách đặt mua, hoàn lại khi đơn bị hủy hoặc từ chối'
                : stockStatus === 'made-to-order'
                  ? 'Sản phẩm được làm sau khi có đơn, không tính vào hàng sẵn có'
                  : 'Sản phẩm đang tạm hết hàng'
            }
          />
        </div>
      </fieldset>
      <ProductVariantEditor variants={variants} onChange={setVariants} />
      <label className="workshop-hours__choice">
        <input type="checkbox" name="hidden" defaultChecked={product?.hidden} />
        Tạm ẩn khỏi cửa hàng (vẫn giữ trong khu làm việc)
      </label>
      <ImageUploader
        name="photos"
        label="Ảnh sản phẩm"
        max={MAX_PRODUCT_PHOTOS}
        defaultUrls={product ? [product.photoUrl, ...product.galleryUrls] : []}
        required
        hint="Ảnh đầu tiên là ảnh bìa; thêm ảnh nhiều góc, chi tiết men và đáy"
      />
      <WorkspaceField
        name="description"
        label="Mô tả sản phẩm"
        rows={3}
        defaultValue={product?.description}
        required
        maxLength={1200}
      />
      <BatchSelect
        batches={batches}
        defaultValue={
          product?.batchId ?? (batches.length === 1 ? batches[0].id : undefined)
        }
      />
    </WorkspaceForm>
  )
}
