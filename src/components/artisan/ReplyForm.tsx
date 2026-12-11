import { MAX_UNIT_PRICE } from '#/lib/artisan'
import type { ArtisanQuote } from '#/lib/artisan'
import { WorkspaceField, WorkspaceForm } from './workspace-form'

export function ReplyForm({ quote }: { quote: ArtisanQuote }) {
  return (
    <WorkspaceForm
      action="quote"
      label={quote.reply ? 'Cập nhật phản hồi' : 'Gửi phản hồi'}
      read={(fields) => ({
        id: quote.id,
        message: fields.get('message'),
        unitPrice: fields.get('price') ? Number(fields.get('price')) : null,
      })}
    >
      <WorkspaceField
        name="message"
        label="Nội dung phản hồi"
        rows={3}
        defaultValue={quote.reply?.message}
        required
        maxLength={1200}
      />
      <WorkspaceField
        name="price"
        label="Đơn giá chào (₫/sản phẩm, không bắt buộc)"
        type="number"
        min={1}
        max={MAX_UNIT_PRICE}
        step={1}
        defaultValue={quote.reply?.unitPrice ?? undefined}
      />
    </WorkspaceForm>
  )
}
