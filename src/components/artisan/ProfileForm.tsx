import { useContext, useId, useState } from 'react'
import { MAX_EXPERIENCE_LENGTH, MAX_WORKSHOP_PHOTOS } from '#/lib/artisan'
import { useCatalog } from '#/lib/use-catalog'
import { VISIT_DAYS } from '#/lib/workshop-hours'
import { FieldErrors } from './field-errors'
import { ImageUploader } from './ImageUploader'
import { WorkshopLocationField } from './WorkshopLocationField'
import {
  readWorkshopOpeningHours,
  workshopPhotoUrls,
} from './workspace-validation'
import type { WorkshopProfile } from '#/lib/artisan'
import type { WorkshopOpeningHours } from '#/lib/workshop-hours'
import { WorkspaceField, WorkspaceForm } from './workspace-form'

function WorkshopHoursFields({
  hours,
}: {
  hours: WorkshopOpeningHours | null
}) {
  const error = useContext(FieldErrors).visitDays
  const errorId = useId()

  return (
    <fieldset className="workshop-hours">
      <legend>Giờ đón khách</legend>
      <small>Để trống ngày và giờ nếu xưởng chưa có lịch cố định</small>
      <fieldset
        className="workshop-hours__days"
        aria-describedby={error ? errorId : undefined}
      >
        <legend>Ngày đón khách</legend>
        {VISIT_DAYS.map(({ day, label }) => (
          <label key={day} className="workshop-hours__choice">
            <input
              type="checkbox"
              name="visitDays"
              value={day}
              defaultChecked={hours?.days.includes(day)}
            />
            {label}
          </label>
        ))}
        {error && (
          <small id={errorId} className="field__error">
            {error}
          </small>
        )}
      </fieldset>
      <div className="artisan-form__pair">
        <WorkspaceField
          name="opensAt"
          type="time"
          label="Mở cửa từ"
          defaultValue={hours?.opensAt ?? ''}
        />
        <WorkspaceField
          name="closesAt"
          type="time"
          label="Đóng cửa lúc"
          defaultValue={hours?.closesAt ?? ''}
        />
      </div>
      <label className="workshop-hours__choice">
        <input
          type="checkbox"
          name="appointmentOnly"
          defaultChecked={hours?.appointmentOnly}
        />
        Chỉ đón khách theo hẹn
      </label>
    </fieldset>
  )
}

/** Loại sản phẩm xưởng nhận làm: dùng để gửi yêu cầu báo giá đến đúng xưởng. */
function ProductTypesField({ selected }: { selected: Array<string> }) {
  const hintId = useId()
  const catalog = useCatalog()
  return (
    <fieldset
      className="workshop-hours product-types"
      aria-describedby={hintId}
    >
      <legend>Loại sản phẩm xưởng nhận làm</legend>
      <small id={hintId}>
        Khách gửi yêu cầu báo giá loại nào, xưởng nhận làm loại đó sẽ nhận được
        yêu cầu. Sản phẩm xưởng đã đăng cũng được tính
      </small>
      <div className="workshop-hours__days">
        {[
          ...catalog.productTypes,
          // Loại đã bỏ khỏi danh mục nhưng xưởng còn chọn: vẫn hiện để bỏ chọn được.
          ...selected.filter((type) => !catalog.productTypes.includes(type)),
        ].map((type) => (
          <label key={type} className="workshop-hours__choice">
            <input
              type="checkbox"
              name="productTypes"
              value={type}
              defaultChecked={selected.includes(type)}
            />
            {type}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function ProfileForm({ profile }: { profile: WorkshopProfile | null }) {
  const [location, setLocation] = useState(profile?.location ?? null)

  return (
    <WorkspaceForm
      action="profile"
      label="Lưu hồ sơ xưởng"
      read={(fields) => ({
        name: fields.get('name'),
        history: fields.get('history'),
        photoUrls: workshopPhotoUrls(String(fields.get('photos') ?? '')),
        certificates: fields.get('certificates'),
        productTypes: fields.getAll('productTypes'),
        experience: fields.get('experience'),
        location,
        openingHours: readWorkshopOpeningHours(fields),
      })}
    >
      {profile?.moderationNote && (
        <p className="form-alert" role="alert">
          {profile.resubmitted
            ? 'Đã gửi bản sửa, đang chờ Ban quản lý xem lại. '
            : 'Ban quản lý đã tạm ẩn xưởng khỏi trang công khai. Sửa hồ sơ theo góp ý rồi lưu để gửi lại. '}
          Lý do: {profile.moderationNote}
        </p>
      )}
      <WorkspaceField
        name="name"
        label="Tên xưởng hoặc hộ gia đình"
        defaultValue={profile?.name}
        required
        minLength={2}
        maxLength={120}
      />
      <WorkspaceField
        name="history"
        label="Lịch sử gia đình và nghề"
        rows={5}
        defaultValue={profile?.history}
        required
        maxLength={2000}
      />
      <ProductTypesField selected={profile?.productTypes ?? []} />
      <WorkshopLocationField location={location} onChange={setLocation} />
      <WorkshopHoursFields hours={profile?.openingHours ?? null} />
      <WorkspaceField
        name="experience"
        label="Trải nghiệm cho khách"
        rows={2}
        defaultValue={profile?.experience}
        maxLength={MAX_EXPERIENCE_LENGTH}
        hint="Không bắt buộc. Ví dụ: tự nặn và vẽ men một chiếc cốc, khoảng 2 giờ. Hiện trên bản đồ làng nghề"
      />
      <ImageUploader
        name="photos"
        label="Hình ảnh xưởng"
        max={MAX_WORKSHOP_PHOTOS}
        defaultUrls={profile?.photoUrls}
        hint="Không bắt buộc"
      />
      <WorkspaceField
        name="certificates"
        label="Chứng nhận chất lượng"
        rows={3}
        defaultValue={profile?.certificates}
        maxLength={1200}
        hint="Ghi tên chứng nhận, đơn vị cấp, số hiệu và ngày cấp nếu có"
      />
    </WorkspaceForm>
  )
}
