export interface Placement { share: number, gaps: number }
interface Sheet { width: number, height: number, gap: number }

const TALLEST = 1.4
const LOOSE_ROW_COST = 0.4
const LONE_ROW = 1.25

/** Breaks photos into rows of near-equal height. A last row that cannot fill the width keeps the height of the row above it. */
export function justify(ratios: number[], { width, height, gap }: Sheet): Placement[] {
  const sum = (from: number, to: number) => ratios.slice(from, to).reduce((total, ratio) => total + ratio, 0)
  const filledHeight = (from: number, to: number) => (width - (to - from - 1) * gap) / sum(from, to)
  const isLoose = (from: number, to: number) => filledHeight(from, to) > height * TALLEST
  const cost = (from: number, to: number) => {
    if (isLoose(from, to)) return to === ratios.length ? LOOSE_ROW_COST : Infinity
    return Math.log(filledHeight(from, to) / height) ** 2
  }

  const best = [{ cost: 0, from: 0 }]
  for (let to = 1; to <= ratios.length; to++)
    best[to] = Array.from({ length: to }, (_, from) => ({ cost: best[from].cost + cost(from, to), from })).reduce((a, b) => b.cost < a.cost ? b : a)

  const rows: [number, number][] = []
  for (let to = ratios.length; to > 0; to = best[to].from) rows.unshift([best[to].from, to])

  return rows.flatMap(([from, to], index) => {
    if (!isLoose(from, to)) return ratios.slice(from, to).map(ratio => ({ share: ratio / sum(from, to), gaps: to - from - 1 }))
    const rowHeight = index ? filledHeight(...rows[index - 1]) : height * LONE_ROW
    return ratios.slice(from, to).map(ratio => ({ share: ratio * rowHeight / width, gaps: 0 }))
  })
}
