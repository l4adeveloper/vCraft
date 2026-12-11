import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isWorkshopOpen, parseWorkshopOpeningHours } from '#/lib/workshop-hours'

const weekdays = {
  days: [1, 2, 3, 4, 5],
  opensAt: '08:00',
  closesAt: '17:00',
  appointmentOnly: false,
}

describe('isWorkshopOpen (giờ Việt Nam)', () => {
  it('mở trong khung giờ của ngày đón khách', () => {
    assert.equal(isWorkshopOpen(weekdays, { day: 2, time: '09:30' }), true)
    assert.equal(isWorkshopOpen(weekdays, { day: 2, time: '17:00' }), false)
    assert.equal(isWorkshopOpen(weekdays, { day: 7, time: '09:30' }), false)
  })
  it('xử lý khung giờ qua nửa đêm', () => {
    const night = {
      days: [5],
      opensAt: '20:00',
      closesAt: '02:00',
      appointmentOnly: false,
    }
    assert.equal(isWorkshopOpen(night, { day: 5, time: '23:00' }), true)
    assert.equal(isWorkshopOpen(night, { day: 6, time: '01:00' }), true)
    assert.equal(isWorkshopOpen(night, { day: 6, time: '03:00' }), false)
  })
  it('xưởng chỉ đón theo hẹn không bao giờ hiện là đang mở', () => {
    assert.equal(
      isWorkshopOpen(
        { ...weekdays, appointmentOnly: true },
        { day: 2, time: '09:30' },
      ),
      false,
    )
  })
})

describe('parseWorkshopOpeningHours', () => {
  it('trả undefined với dữ liệu sai kiểu', () => {
    assert.equal(parseWorkshopOpeningHours('8h'), undefined)
  })
})
