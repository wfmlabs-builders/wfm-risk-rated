import type { PercentileEntry } from '../../lib/types'

interface Props {
  percentiles: PercentileEntry[]
  budgetedStaff: number
}

export default function QuantileTable({ percentiles, budgetedStaff }: Props) {
  const spread = percentiles.length > 0
    ? percentiles[percentiles.length - 1].fte - percentiles[0].fte
    : 1

  return (
    <div className="bg-card rounded-lg border border-card-border p-4">
      <p className="text-xs font-semibold text-gray-200 mb-2">Quantile Table</p>
      <div className="max-h-60 overflow-y-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left py-1 text-gray-400 font-medium">Quantile</th>
              <th className="text-right py-1 text-gray-400 font-medium">FTE</th>
            </tr>
          </thead>
          <tbody>
            {percentiles.map((p) => {
              const isNear = Math.abs(p.fte - budgetedStaff) < spread * 0.03
              return (
                <tr
                  key={p.percentile}
                  className={`border-b border-gray-800 ${isNear ? 'bg-brand-500/10' : ''}`}
                >
                  <td className="py-1 text-gray-400">{Math.round(p.percentile * 100)}%</td>
                  <td className={`py-1 text-right font-medium ${isNear ? 'text-brand-400' : 'text-gray-200'}`}>
                    {Math.round(p.fte).toLocaleString()}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
