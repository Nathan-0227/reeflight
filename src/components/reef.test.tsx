// @vitest-environment jsdom
// 礁畫面的冒煙測試：能正常顯示、不會壞掉
import { describe, expect, it, afterEach } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { Reef, type ReefCoralView } from './Reef'
import { coralGeometry } from './coral'

afterEach(cleanup)

const coral = (over: Partial<ReefCoralView> = {}): ReefCoralView => ({
  key: 'a',
  seed: 'a',
  shape: 'branch',
  color: 'pink',
  segments: 5,
  brightness: 2,
  bleach: 0,
  petrified: false,
  name: '運動',
  currentStreak: 3,
  longestStreak: 5,
  ...over,
})

describe('珊瑚形狀', () => {
  it.each(['branch', 'fan', 'brain', 'tube'])('%s：多長一節時，舊的節不會改變', (shape) => {
    const a = coralGeometry(shape, 'seed-1', 7)
    const b = coralGeometry(shape, 'seed-1', 8)
    expect(b.parts).toHaveLength(8)
    expect(b.parts.slice(0, 7)).toEqual(a.parts)
  })
  it('同一個種子每次都長得一樣', () => {
    expect(coralGeometry('fan', 'x', 10)).toEqual(coralGeometry('fan', 'x', 10))
  })
})

describe('<Reef />', () => {
  it('空的礁顯示提示文字', () => {
    const { getByText } = render(<Reef corals={[]} fish={0} glow={0} emptyHint="建立第一個習慣" />)
    expect(getByText('建立第一個習慣')).toBeTruthy()
  })

  it('畫出珊瑚和魚，點一下珊瑚看到詳細資料', () => {
    const { getByRole, container, getByText } = render(
      <Reef corals={[coral(), coral({ key: 'b', seed: 'b', name: null, currentStreak: null, longestStreak: null })]} fish={3} glow={2} />,
    )
    expect(getByRole('img').getAttribute('aria-label')).toContain('2 群珊瑚')
    const groups = container.querySelectorAll('g.cursor-pointer')
    fireEvent.click(groups[0])
    expect(getByText(/目前連勝 3 天/)).toBeTruthy()
    fireEvent.click(groups[1])
    expect(getByText(/神秘珊瑚/)).toBeTruthy()
  })
})
