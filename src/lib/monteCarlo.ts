import type {
  CapacityInputs,
  SimulationRanges,
  SimulationResults,
  SimulationStats,
  PercentileEntry,
  HistogramBin,
} from './types'
import { calculateBaseFTE } from './capacity'

/** Sample from a triangular distribution */
function triangularSample(min: number, mode: number, max: number): number {
  if (min >= max) return mode
  const u = Math.random()
  const fc = (mode - min) / (max - min)
  if (u < fc) {
    return min + Math.sqrt(u * (max - min) * (mode - min))
  }
  return max - Math.sqrt((1 - u) * (max - min) * (max - mode))
}

/** Apply a percentage range to a base value */
function applyRange(base: number, minPct: number, maxPct: number): [number, number, number] {
  const lo = base * (1 + minPct / 100)
  const hi = base * (1 + maxPct / 100)
  return [lo, base, hi]
}

/** Clamp occupancy/shrinkage to valid [0,1] range */
function clampRate(min: number, mode: number, max: number): [number, number, number] {
  return [
    Math.max(0.01, Math.min(0.99, min)),
    Math.max(0.01, Math.min(0.99, mode)),
    Math.max(0.01, Math.min(0.99, max)),
  ]
}

export function runSimulation(
  inputs: CapacityInputs,
  ranges: SimulationRanges,
  iterations: number = 10000
): SimulationResults {
  const fteValues: number[] = new Array(iterations)

  for (let i = 0; i < iterations; i++) {
    const [volMin, volMode, volMax] = applyRange(inputs.callVolume, ranges.volumeMin, ranges.volumeMax)
    const [ahtMin, ahtMode, ahtMax] = applyRange(inputs.aht, ranges.ahtMin, ranges.ahtMax)

    const shrinkBase = inputs.shrinkage
    const [sMin, sMode, sMax] = clampRate(
      shrinkBase * (1 + ranges.shrinkMin / 100),
      shrinkBase,
      shrinkBase * (1 + ranges.shrinkMax / 100)
    )

    const occBase = inputs.occupancy
    // For occupancy, negative range means LOWER occupancy (more agents needed)
    const [oMin, oMode, oMax] = clampRate(
      occBase * (1 + ranges.occupancyMin / 100),
      occBase,
      occBase * (1 + ranges.occupancyMax / 100)
    )

    const vol = triangularSample(volMin, volMode, volMax)
    const ahtSample = triangularSample(ahtMin, ahtMode, ahtMax)
    const shrink = triangularSample(sMin, sMode, sMax)
    const occ = triangularSample(oMin, oMode, oMax)

    fteValues[i] = calculateBaseFTE(vol, ahtSample, inputs.workHours, occ, shrink)
  }

  fteValues.sort((a, b) => a - b)

  const stats = computeStats(fteValues)
  const percentiles = computePercentiles(fteValues)
  const histogram = computeHistogram(fteValues)
  const cdfPoints = computeCDF(fteValues)

  return { fteValues, stats, percentiles, histogram, cdfPoints }
}

function computeStats(sorted: number[]): SimulationStats {
  const n = sorted.length
  const mean = sorted.reduce((a, b) => a + b, 0) / n
  const variance = sorted.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n
  const stdDev = Math.sqrt(variance)

  const m3 = sorted.reduce((sum, v) => sum + ((v - mean) / stdDev) ** 3, 0) / n
  const m4 = sorted.reduce((sum, v) => sum + ((v - mean) / stdDev) ** 4, 0) / n

  return {
    mean,
    stdDev,
    min: sorted[0],
    max: sorted[n - 1],
    skewness: m3,
    kurtosis: m4,
    coeffOfVariation: mean > 0 ? stdDev / mean : 0,
  }
}

function computePercentiles(sorted: number[]): PercentileEntry[] {
  const pcts = [0.01, 0.03, 0.05, 0.08, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35,
    0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85,
    0.90, 0.92, 0.95, 0.97, 0.99]
  return pcts.map((p) => ({
    percentile: p,
    fte: sorted[Math.min(Math.floor(p * sorted.length), sorted.length - 1)],
  }))
}

function computeHistogram(sorted: number[], binCount: number = 25): HistogramBin[] {
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  const binWidth = (max - min) / binCount

  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => ({
    binStart: min + i * binWidth,
    binEnd: min + (i + 1) * binWidth,
    count: 0,
  }))

  for (const val of sorted) {
    const idx = Math.min(Math.floor((val - min) / binWidth), binCount - 1)
    bins[idx].count++
  }

  return bins
}

function computeCDF(sorted: number[]): { x: number; y: number }[] {
  const n = sorted.length
  const step = Math.max(1, Math.floor(n / 100))
  const points: { x: number; y: number }[] = []
  for (let i = 0; i < n; i += step) {
    points.push({ x: sorted[i], y: (i + 1) / n })
  }
  if (points[points.length - 1]?.x !== sorted[n - 1]) {
    points.push({ x: sorted[n - 1], y: 1 })
  }
  return points
}

/** Look up the percentile for a given FTE value in the simulation */
export function lookupPercentile(fteValues: number[], budgetedStaff: number): number {
  let count = 0
  for (const v of fteValues) {
    if (v <= budgetedStaff) count++
    else break // sorted, so we can break early
  }
  return count / fteValues.length
}
