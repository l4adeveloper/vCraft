import { motion } from 'motion/react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight } from '#/components/ui/Icon'
import { Reveal } from '#/components/ui/Reveal'
import { SectionTitle } from '#/components/ui/SectionTitle'
import { UploadedPhoto } from '#/components/ui/UploadedPhoto'
import { cx, formatNumber, pad2 } from '#/lib/format'
import { DUR, EASE_OUT, IN_VIEW, STAGGER } from '#/lib/motion'
import { useReducedMotion } from '#/lib/motionPref'
import { formatWorkshopHours } from '#/lib/workshop-hours'
import { useExplore } from '#/state/explore'
import type { ShowcaseWorkshop } from '#/lib/artisan'

const EXCERPT_LENGTH = 160

/** Đoạn đầu lịch sử xưởng, cắt ở ranh giới từ. */
function excerpt(text: string) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= EXCERPT_LENGTH) return clean
  const cut = clean.slice(0, EXCERPT_LENGTH)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:]$/, '')}…`
}

/**
 * Mỗi xưởng đã được duyệt một thẻ: ảnh xưởng, tên, đoạn lịch sử, loại sản phẩm
 * nhận làm và hai thao tác rõ ràng. Trên điện thoại các thẻ xếp thành hàng vuốt
 * ngang để không phải cuộn dài.
 */
export function Keepers({ workshops }: { workshops: Array<ShowcaseWorkshop> }) {
  const { showOnMap } = useExplore()
  const navigate = useNavigate()
  const reduced = useReducedMotion()

  return (
    <section className="keepers" id="artisans" aria-labelledby="keepers-title">
      <div className="shell">
        <header className="keepers__head">
          <SectionTitle
            id="keepers-title"
            lines={[
              <>Ghé thăm những nếp xưởng</>,
              <>
                <em>giữ trọn hồn nghề</em>
              </>,
            ]}
          />
          <Reveal delay={0.1}>
            <p className="keepers__hint">
              Những xưởng gốm nổi bật đã qua thẩm định. Khám phá sản phẩm ngay
              trên trang, hoặc lưu chỉ đường trên bản đồ để ghé thăm trực tiếp
            </p>
          </Reveal>
        </header>

        {workshops.length === 0 ? (
          <p className="empty">Chưa có xưởng nào được duyệt</p>
        ) : (
          <motion.ul
            className="keepers__list"
            initial="hidden"
            whileInView="show"
            viewport={IN_VIEW}
            variants={{
              hidden: {},
              show: { transition: { staggerChildren: STAGGER + 0.04 } },
            }}
          >
            {workshops.map((workshop, index) => {
              const hours = formatWorkshopHours(workshop.openingHours)
              const badge = workshop.experience
                ? { tone: 'open', label: 'Có trải nghiệm' }
                : workshop.openingHours?.appointmentOnly
                  ? { tone: 'appointment', label: 'Đón khách theo hẹn' }
                  : null
              return (
                <motion.li
                  key={workshop.id}
                  data-reveal
                  className="keeper"
                  // Bấm đâu trên thẻ cũng mở trang xưởng; liên kết ở tên là điểm vào cho bàn phím.
                  onClick={() =>
                    void navigate({
                      to: '/workshops/$id',
                      params: { id: workshop.id },
                    })
                  }
                  variants={{
                    hidden: { opacity: 0, y: 36 },
                    show: {
                      opacity: 1,
                      y: 0,
                      transition: reduced
                        ? { duration: 0 }
                        : { duration: DUR.scene, ease: EASE_OUT },
                    },
                  }}
                >
                  <div className="keeper__visual">
                    {workshop.photoUrl ? (
                      <UploadedPhoto
                        url={workshop.photoUrl}
                        alt=""
                        sizes="(min-width: 64rem) 25vw, (min-width: 48rem) 50vw, 80vw"
                      />
                    ) : (
                      <span className="photo photo--missing" aria-hidden="true">
                        <svg viewBox="0 0 120 150">
                          <path d="M44 14h32M48 14c0 14-22 26-22 58 0 30 14 54 34 54s34-24 34-54c0-32-22-44-22-58" />
                          <path d="M34 62c16 8 36 8 52 0" />
                        </svg>
                      </span>
                    )}
                    <span className="keeper__no">{pad2(index + 1)}</span>
                    {badge && (
                      <span
                        className={cx(
                          'status',
                          'keeper__status',
                          `status--${badge.tone}`,
                        )}
                      >
                        {badge.label}
                      </span>
                    )}
                    <div className="keeper__title">
                      <h3 className="keeper__name">
                        <Link
                          to="/workshops/$id"
                          params={{ id: workshop.id }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {workshop.name}
                        </Link>
                      </h3>
                      <p>
                        {workshop.productCount
                          ? `${formatNumber(workshop.productCount)} sản phẩm đang chào bán`
                          : 'Chưa đăng sản phẩm'}
                      </p>
                    </div>
                    <span className="keeper__cue" aria-hidden="true">
                      <ArrowUpRight size={20} />
                    </span>
                  </div>

                  <div className="keeper__body">
                    <p className="keeper__role">
                      {workshop.productTypes.length
                        ? `Nhận làm ${workshop.productTypes.join(', ').toLowerCase()}`
                        : 'Xưởng gốm Bát Tràng'}
                      {hours ? ` · ${hours}` : ''}
                    </p>
                    <p className="keeper__quote">{excerpt(workshop.history)}</p>
                    <div className="keeper__actions">
                      <span className="keeper__open" aria-hidden="true">
                        Xem sản phẩm
                        <ArrowRight size={16} />
                      </span>
                      {workshop.hasLocation ? (
                        <button
                          type="button"
                          className="keeper__visit"
                          onClick={(event) => {
                            event.stopPropagation()
                            showOnMap(workshop.id)
                          }}
                        >
                          Ghé thăm xưởng
                        </button>
                      ) : null}
                    </div>
                  </div>
                </motion.li>
              )
            })}
          </motion.ul>
        )}

        <div className="keepers__foot">
          <p className="keepers__note">
            Thông tin, ảnh và lịch sử xưởng do chính các hộ cung cấp trong hồ sơ
            xưởng
          </p>
          <Link className="link-arrow" to="/workshops">
            Xem tất cả các hộ
            <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  )
}
