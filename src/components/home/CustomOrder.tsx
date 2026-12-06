import { Link } from '@tanstack/react-router'
import { ArrowRight } from '#/components/ui/Icon'
import { Reveal } from '#/components/ui/Reveal'
import { SectionTitle } from '#/components/ui/SectionTitle'
import { WheelMark } from '#/components/ui/WheelMark'
import { useExplore } from '#/state/explore'
import { useSessionRole } from '#/state/session'

const WAYS = [
  {
    key: 'retail',
    name: 'Mua lẻ',
    terms: 'Giá niêm yết · thanh toán khi nhận hàng',
    steps: [
      'Chọn sản phẩm và số lượng, trong phạm vi hàng xưởng còn',
      'Xưởng xác nhận đơn và hẹn ngày giao',
      'Theo dõi tiến độ, nhận hàng rồi thanh toán',
    ],
    fit: 'Một bộ ấm chén, vài chiếc bình làm quà, đồ dùng cho gia đình',
  },
  {
    key: 'wholesale',
    name: 'Đặt sỉ, làm theo yêu cầu',
    terms: 'Xưởng phù hợp chào giá · bạn so sánh rồi chọn',
    steps: [
      'Gửi số lượng, hạn giao và yêu cầu riêng như in logo, chọn men, đóng hộp',
      'Các xưởng nhận làm loại sản phẩm đó gửi đơn giá và ngày hoàn thành',
      'Chọn một xưởng hoặc chấp nhận phương án BQL chia đơn cho nhiều xưởng, rồi theo dõi từng phần đến khi giao',
    ],
    fit: 'Nhà hàng, khách sạn, quà tặng doanh nghiệp, sự kiện',
  },
] as const

const AFTER = [
  {
    title: 'Biết rõ ai làm',
    text: 'Mỗi sản phẩm gắn với một xưởng và một lô có nhật ký, quét mã QR là xem lại',
  },
  {
    title: 'Thấy đơn đang ở đâu',
    text: 'Xưởng cập nhật từng công đoạn kèm ảnh ngay trong tài khoản của bạn',
  },
  {
    title: 'Được báo khi có thay đổi',
    text: 'Chuông thông báo báo khi xưởng xác nhận, chào giá, cập nhật hay giao hàng',
  },
]

/**
 * Hai cách mua trên vCraft: mua lẻ ở giá niêm yết hoặc gửi yêu cầu báo giá sỉ.
 * Cả hai cùng kết thúc ở chỗ khách theo dõi tiến độ trong tài khoản.
 */
export function CustomOrder() {
  const { open } = useExplore()
  const isBuyer = useSessionRole() === 'customer'

  return (
    <section
      className="custom"
      id="custom-orders"
      aria-labelledby="custom-title"
    >
      <WheelMark className="custom__wheel" />
      <div className="shell">
        <header className="custom__head">
          <SectionTitle
            id="custom-title"
            eyebrow="Cách mua"
            lines={[
              <>Mua một chiếc,</>,
              <>
                <em>hay đặt cả nghìn</em>
              </>,
            ]}
          />
          <Reveal delay={0.1}>
            <p className="lead">
              Mỗi sản phẩm mua được theo hai cách. Bạn chọn xưởng hoặc nhận
              phương án chia đơn từ Ban quản lý, và theo dõi đến khi nhận hàng
            </p>
          </Reveal>
        </header>

        <div className="custom__ways">
          {WAYS.map((way, index) => (
            <Reveal
              key={way.key}
              className="custom__way"
              delay={0.1 + index * 0.08}
            >
              <p className="custom__way-no">0{index + 1}</p>
              <h3>{way.name}</h3>
              <p className="custom__terms">{way.terms}</p>
              <ol className="custom__steps">
                {way.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="custom__fit">
                <span>Phù hợp</span> {way.fit}
              </p>
              <div className="custom__actions">
                {way.key === 'retail' ? (
                  <Link className="btn btn--primary" to="/products">
                    Xem sản phẩm
                    <ArrowRight />
                  </Link>
                ) : isBuyer ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => open({ type: 'quote' })}
                  >
                    Gửi yêu cầu báo giá
                    <ArrowRight />
                  </button>
                ) : (
                  <Link className="btn btn--primary" to="/login">
                    Đăng nhập để gửi yêu cầu
                    <ArrowRight />
                  </Link>
                )}
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.2}>
          <ul className="custom__after" aria-label="Sau khi đặt">
            {AFTER.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  )
}
