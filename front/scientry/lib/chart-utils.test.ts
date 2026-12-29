import { expect, it } from "vitest"
import { bucketStatsByMonth } from "./chart-utils"

it("counts dates per month, also without zeros, and shows empty months as 0", () => {
  const points = bucketStatsByMonth({ "2024-1-5": 1, "2024-01-20": 2, "2024-10-3": 1, "2024-11-04 00:00:00": 1, "No Entry": 9 })
  expect(points.map((p) => p.count)).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1])
  expect(points[0]).toEqual({ month: "2024-01", label: "Jan 2024", count: 3 })
})
