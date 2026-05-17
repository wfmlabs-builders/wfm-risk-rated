import { useMemo } from 'react'
import { Chart } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  BarController,
  LineElement,
  LineController,
  PointElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'
import annotationPlugin from 'chartjs-plugin-annotation'
import type { HistogramBin } from '../../lib/types'

ChartJS.register(
  CategoryScale, LinearScale,
  BarElement, BarController,
  LineElement, LineController, PointElement,
  Tooltip, Legend, Filler, annotationPlugin
)

interface Props {
  bins: HistogramBin[]
  cdfPoints: { x: number; y: number }[]
  budgetedStaff: number
  mean: number
  flexUp: number
  flexDown: number
}

export default function HistogramChart({ bins, cdfPoints, budgetedStaff, mean, flexUp, flexDown }: Props) {
  const chartData = useMemo(() => {
    const labels = bins.map((b) => Math.round((b.binStart + b.binEnd) / 2).toString())
    const totalCount = bins.reduce((sum, b) => sum + b.count, 0)

    const cdfByBin = bins.map((b) => {
      const mid = (b.binStart + b.binEnd) / 2
      const closest = cdfPoints.reduce((best, p) =>
        Math.abs(p.x - mid) < Math.abs(best.x - mid) ? p : best
      )
      return closest.y
    })

    // Color: left of budget-flexDown = red (SL risk), budget zone = green, right of budget+flexUp = blue/gray (expense risk)
    const lowerBound = budgetedStaff - flexDown
    const upperBound = budgetedStaff + flexUp
    const bgColors = bins.map((b) => {
      const mid = (b.binStart + b.binEnd) / 2
      if (mid < lowerBound) return 'rgba(239, 68, 68, 0.6)' // red — SL risk
      if (mid > upperBound) return 'rgba(59, 130, 246, 0.5)' // blue — expense risk
      return 'rgba(34, 197, 94, 0.6)' // green — covered
    })

    return {
      labels,
      datasets: [
        {
          type: 'bar' as const,
          label: 'Scenarios',
          data: bins.map((b) => b.count / totalCount),
          backgroundColor: bgColors,
          borderColor: bgColors.map((c) => c.replace(/[\d.]+\)$/, '0.9)')),
          borderWidth: 1,
          yAxisID: 'y',
        },
        {
          type: 'line' as const,
          label: 'Cumulative %',
          data: cdfByBin,
          borderColor: '#9ca3af',
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
          yAxisID: 'y1',
        },
      ],
    }
  }, [bins, cdfPoints, budgetedStaff, flexUp, flexDown])

  // Find the label index closest to budgeted staff for annotation
  const budgetLabelIdx = useMemo(() => {
    let closest = 0
    let minDist = Infinity
    bins.forEach((b, i) => {
      const mid = (b.binStart + b.binEnd) / 2
      const dist = Math.abs(mid - budgetedStaff)
      if (dist < minDist) { minDist = dist; closest = i }
    })
    return closest
  }, [bins, budgetedStaff])

  const meanLabelIdx = useMemo(() => {
    let closest = 0
    let minDist = Infinity
    bins.forEach((b, i) => {
      const mid = (b.binStart + b.binEnd) / 2
      const dist = Math.abs(mid - mean)
      if (dist < minDist) { minDist = dist; closest = i }
    })
    return closest
  }, [bins, mean])

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: 'index' as const },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a2332',
          titleColor: '#f3f4f6',
          bodyColor: '#9ca3af',
          borderColor: '#2a3444',
          borderWidth: 1,
        },
        annotation: {
          annotations: {
            budgetLine: {
              type: 'line' as const,
              xMin: budgetLabelIdx,
              xMax: budgetLabelIdx,
              borderColor: '#22c55e',
              borderWidth: 2,
              borderDash: [6, 3],
              label: {
                display: true,
                content: `Budget: ${Math.round(budgetedStaff)}`,
                position: 'start' as const,
                backgroundColor: 'rgba(34, 197, 94, 0.9)',
                color: '#fff',
                font: { size: 10, family: 'Montserrat', weight: 'bold' as const },
                padding: 4,
              },
            },
            meanLine: {
              type: 'line' as const,
              xMin: meanLabelIdx,
              xMax: meanLabelIdx,
              borderColor: '#22d3ee',
              borderWidth: 2,
              borderDash: [3, 3],
              label: {
                display: true,
                content: `Mean: ${Math.round(mean)}`,
                position: 'end' as const,
                backgroundColor: 'rgba(251, 191, 36, 0.9)',
                color: '#000',
                font: { size: 10, family: 'Montserrat', weight: 'bold' as const },
                padding: 4,
              },
            },
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: 'FTE Required', color: '#9ca3af', font: { size: 11, family: 'Montserrat' } },
          ticks: { color: '#6b7280', font: { size: 9 }, maxRotation: 45 },
          grid: { display: false },
        },
        y: {
          position: 'left' as const,
          title: { display: true, text: 'Density', color: '#9ca3af', font: { size: 11, family: 'Montserrat' } },
          ticks: { color: '#6b7280', font: { size: 9 } },
          grid: { color: 'rgba(55, 65, 81, 0.3)' },
        },
        y1: {
          position: 'right' as const,
          title: { display: true, text: 'Cumulative %', color: '#9ca3af', font: { size: 11, family: 'Montserrat' } },
          min: 0,
          max: 1,
          ticks: { color: '#6b7280', font: { size: 9 } },
          grid: { display: false },
        },
      },
    }),
    [budgetLabelIdx, meanLabelIdx, budgetedStaff, mean]
  )

  return (
    <div className="bg-card rounded-lg border border-card-border p-4">
      <div className="flex justify-between items-center mb-1">
        <p className="text-xs font-semibold text-gray-200">Monte Carlo Simulation — 10,000 Scenarios</p>
      </div>
      {/* Legend */}
      <div className="flex gap-4 mb-2 text-[10px]">
        <span className="flex items-center gap-1"><span className="w-3 h-2 rounded-sm bg-red-500/60 inline-block" /> Service Level Risk</span>
        <span className="flex items-center gap-1"><span className="w-3 h-2 rounded-sm bg-green-500/60 inline-block" /> Covered by Flex</span>
        <span className="flex items-center gap-1"><span className="w-3 h-2 rounded-sm bg-blue-500/50 inline-block" /> Expense Risk</span>
        <span className="flex items-center gap-1"><span className="w-3 h-1 bg-yellow-400 inline-block" /> Mean</span>
        <span className="flex items-center gap-1"><span className="w-3 h-1 bg-green-500 inline-block border-dashed" /> Budget</span>
      </div>
      <div className="h-72">
        <Chart type="bar" data={chartData} options={options} />
      </div>
    </div>
  )
}
