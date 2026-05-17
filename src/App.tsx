import { useState, useMemo, useCallback } from 'react'
import type {
  CapacityInputs as CInputs,
  AttritionInputs as AInputs,
  SimulationRanges,
  SimulationResults,
} from './lib/types'
import { calculateCapacity } from './lib/capacity'
import { runSimulation } from './lib/monteCarlo'
import { SPEED_LABELS, type FlexSpeed } from './lib/flexibilityIndex'
import { calculateRisk, generateNarrative, type RiskAnalysis } from './lib/riskScore'

import NumberInput from './components/inputs/NumberInput'
import SliderInput from './components/inputs/SliderInput'
import RangeSlider from './components/inputs/RangeSlider'
import ResultCard from './components/results/ResultCard'
import RiskBadge from './components/results/RiskBadge'
import HistogramChart from './components/results/HistogramChart'
import QuantileTable from './components/results/QuantileTable'

function fmt(n: number): string { return Math.round(n).toLocaleString() }
function fmtDollars(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  return `$${Math.round(n).toLocaleString()}`
}

const SPEED_OPTIONS: FlexSpeed[] = ['minutes', 'hours', 'days', 'weeks', 'months']

export default function App() {
  // ── Capacity & Attrition ──
  const [capacity, setCapacity] = useState<CInputs>({
    workHours: 2080, callVolume: 12_000_000, aht: 520, shrinkage: 0.35, occupancy: 0.85,
  })
  const [attrition, setAttrition] = useState<AInputs>({
    annualAttrition: 0.5, trainingLengthWeeks: 8, trainingAttrition: 0.4,
    speedToProficiencyMonths: 6, day1AHTMultiplier: 2.0, salary: 50_000, onboardingCost: 3_500,
  })

  // ── Simulation ──
  const [ranges, setRanges] = useState<SimulationRanges>({
    volumeMin: -10, volumeMax: 10, ahtMin: -10, ahtMax: 10,
    shrinkMin: -10, shrinkMax: 10, occupancyMin: -10, occupancyMax: 10,
  })
  const [simResults, setSimResults] = useState<SimulationResults | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [budgetedStaff, setBudgetedStaff] = useState(0)
  const [hasRun, setHasRun] = useState(false)

  // ── Flex Capacity ──
  const [flexUpFTEs, setFlexUpFTEs] = useState(0)
  const [flexUpSpeed, setFlexUpSpeed] = useState<FlexSpeed>('days')
  const [flexDownFTEs, setFlexDownFTEs] = useState(0)
  const [flexDownSpeed, setFlexDownSpeed] = useState<FlexSpeed>('hours')

  // ── Scoring Weights ──
  const [capWeight, setCapWeight] = useState(0.5)
  const [flexWeight, setFlexWeight] = useState(0.5)
  const [showSettingsPanel, setShowSettingsPanel] = useState(false)
  const [showInfoPanel, setShowInfoPanel] = useState(false)

  // ── Derived ──
  const capacityResults = useMemo(() => calculateCapacity(capacity, attrition), [capacity, attrition])
  const activeBudget = budgetedStaff || Math.round(capacityResults.baseFTE)

  // ── Risk Analysis (the core algorithm) ──
  const risk: RiskAnalysis = useMemo(() => {
    if (!simResults) {
      return calculateRisk([], activeBudget, flexUpFTEs, flexUpSpeed, flexDownFTEs, flexDownSpeed, capWeight, flexWeight)
    }
    return calculateRisk(simResults.fteValues, activeBudget, flexUpFTEs, flexUpSpeed, flexDownFTEs, flexDownSpeed, capWeight, flexWeight)
  }, [simResults, activeBudget, flexUpFTEs, flexUpSpeed, flexDownFTEs, flexDownSpeed, capWeight, flexWeight])

  const narrative = useMemo(() => generateNarrative(risk, activeBudget), [risk, activeBudget])

  // ── Handlers ──
  const updateCap = useCallback(<K extends keyof CInputs>(key: K, value: CInputs[K]) => {
    setCapacity((prev) => ({ ...prev, [key]: value }))
  }, [])
  const updateAttr = useCallback(<K extends keyof AInputs>(key: K, value: AInputs[K]) => {
    setAttrition((prev) => ({ ...prev, [key]: value }))
  }, [])
  const updateRange = useCallback(<K extends keyof SimulationRanges>(key: K, value: number) => {
    setRanges((prev) => ({ ...prev, [key]: value }))
  }, [])

  const handleRunSim = useCallback(() => {
    setIsRunning(true)
    setTimeout(() => {
      const results = runSimulation(capacity, ranges, 10000)
      setSimResults(results)
      if (!hasRun) {
        const medianIdx = Math.floor(results.fteValues.length / 2)
        setBudgetedStaff(Math.round(results.fteValues[medianIdx]))
        setHasRun(true)
      }
      setIsRunning(false)
    }, 50)
  }, [capacity, ranges, hasRun])

  const ciFlexChecksum = Math.round((capWeight + flexWeight) * 100)

  return (
    <div className="min-h-screen bg-darker">
      {/* ═══════ Top Bar ═══════ */}
      <div className="border-b border-card-border bg-card/50 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-[1600px] mx-auto px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded bg-brand-500 flex items-center justify-center font-bold text-xs text-white">W</div>
            <div>
              <h1 className="text-sm font-bold text-white leading-tight">Risk-Rated Capacity Planner</h1>
              <p className="text-[9px] text-gray-500">WFM Labs</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-[8px] text-gray-500 uppercase">SL Risk</p>
              <p className="text-sm font-bold" style={{ color: risk.slGrade.color }}>{risk.slGrade.grade}</p>
            </div>
            <div className="text-center">
              <p className="text-[8px] text-gray-500 uppercase">Expense</p>
              <p className="text-sm font-bold" style={{ color: risk.expenseGrade.color }}>{risk.expenseGrade.grade}</p>
            </div>
            <div className="text-center px-3 py-1 rounded bg-brand-500/10 border border-brand-500/30">
              <p className="text-[8px] text-gray-400 uppercase">Risk Score</p>
              <p className="text-lg font-bold" style={{ color: risk.totalGrade.color }}>{risk.totalGrade.grade}</p>
            </div>
            <button onClick={() => setShowInfoPanel(true)} className="ml-2 w-6 h-6 rounded-full border border-gray-600 text-gray-500 hover:text-brand-400 hover:border-brand-400 transition-colors text-xs font-bold flex items-center justify-center" title="About this tool">?</button>
            <button onClick={() => setShowSettingsPanel(true)} className="text-gray-500 hover:text-brand-400 transition-colors text-lg" title="Scoring Settings">⚙</button>
          </div>
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto px-4 py-4">
        {/* ═══════ ZONE 1: Capacity Plan + Simulation ═══════ */}
        <div className="grid grid-cols-12 gap-4 mb-4">
          {/* Left: Inputs */}
          <div className="col-span-12 lg:col-span-3 space-y-3">
            <div className="bg-card rounded-lg border border-card-border overflow-hidden">
              <div className="bg-brand-500/20 border-b border-brand-500/30 px-3 py-1.5">
                <h2 className="text-[10px] font-bold text-brand-400 uppercase tracking-wider">Annual Workload</h2>
              </div>
              <div className="p-3">
                <NumberInput label="Work Hours" value={capacity.workHours} onChange={(v) => updateCap('workHours', v)} />
                <NumberInput label="Call Volume" value={capacity.callVolume} onChange={(v) => updateCap('callVolume', v)} />
                <SliderInput label="AHT (seconds)" value={capacity.aht} min={120} max={1200} step={10} onChange={(v) => updateCap('aht', v)} />
                <SliderInput label="Shrinkage" value={capacity.shrinkage} min={0.1} max={0.7} step={0.01} onChange={(v) => updateCap('shrinkage', v)} format="percent" />
                <SliderInput label="Occupancy" value={capacity.occupancy} min={0.5} max={1.0} step={0.01} onChange={(v) => updateCap('occupancy', v)} format="percent" />
              </div>
            </div>
            <div className="bg-card rounded-lg border border-card-border overflow-hidden">
              <div className="bg-brand-500/20 border-b border-brand-500/30 px-3 py-1.5">
                <h2 className="text-[10px] font-bold text-brand-400 uppercase tracking-wider">Turnover</h2>
              </div>
              <div className="p-3">
                <SliderInput label="Annual Attrition" value={attrition.annualAttrition} min={0} max={2.0} step={0.01} onChange={(v) => updateAttr('annualAttrition', v)} format="percent" />
                <SliderInput label="Training (weeks)" value={attrition.trainingLengthWeeks} min={0} max={24} step={1} onChange={(v) => updateAttr('trainingLengthWeeks', v)} />
                <SliderInput label="Training Attrition" value={attrition.trainingAttrition} min={0} max={1.0} step={0.01} onChange={(v) => updateAttr('trainingAttrition', v)} format="percent" />
                <SliderInput label="Speed to Prof. (mo)" value={attrition.speedToProficiencyMonths} min={1} max={18} step={1} onChange={(v) => updateAttr('speedToProficiencyMonths', v)} />
                <SliderInput label="Day 1 AHT Multiplier" value={attrition.day1AHTMultiplier} min={1.0} max={5.0} step={0.1} onChange={(v) => updateAttr('day1AHTMultiplier', v)} format="multiplier" />
              </div>
            </div>
            <div className="bg-card rounded-lg border border-card-border overflow-hidden">
              <div className="bg-brand-500/20 border-b border-brand-500/30 px-3 py-1.5">
                <h2 className="text-[10px] font-bold text-brand-400 uppercase tracking-wider">New Hire Costs</h2>
              </div>
              <div className="p-3">
                <NumberInput label="Annual Salary" value={attrition.salary} onChange={(v) => updateAttr('salary', v)} prefix="$" />
                <NumberInput label="Onboarding Cost" value={attrition.onboardingCost} onChange={(v) => updateAttr('onboardingCost', v)} prefix="$" />
              </div>
            </div>
          </div>

          {/* Center: Results + Histogram */}
          <div className="col-span-12 lg:col-span-6 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <ResultCard label="Base FTE Required" sublabel="without attrition" value={fmt(capacityResults.baseFTE)} icon="👥" />
              <ResultCard label="Total Budget FTEs" sublabel="w/ attrition" value={fmt(capacityResults.totalBudgetFTEs)} icon="👥" />
              <ResultCard label="Cost of Attrition" value={fmtDollars(capacityResults.totalCostOfAttrition)} icon="💰" accent />
            </div>
            <div className="grid grid-cols-4 gap-2">
              <ResultCard label="Base FTE Budget" value={fmtDollars(capacityResults.baseFTEBudget)} />
              <ResultCard label="Training Costs" value={fmtDollars(capacityResults.trainingCosts)} />
              <ResultCard label="Onboarding" value={fmtDollars(capacityResults.onboardingCosts)} />
              <ResultCard label="Speed to Prof." value={fmtDollars(capacityResults.speedToProficiencyCosts)} />
            </div>

            {simResults ? (
              <HistogramChart
                bins={simResults.histogram}
                cdfPoints={simResults.cdfPoints}
                budgetedStaff={activeBudget}
                mean={simResults.stats.mean}
                flexUp={flexUpFTEs}
                flexDown={flexDownFTEs}
              />
            ) : (
              <div className="bg-card rounded-lg border border-card-border p-12 text-center">
                <div className="text-4xl mb-3 opacity-30">📊</div>
                <p className="text-gray-400 text-sm font-medium mb-1">Ready to simulate</p>
                <p className="text-gray-500 text-xs max-w-sm mx-auto">Configure inputs, set simulation ranges and flex capacity, then run 10,000 scenarios.</p>
              </div>
            )}

            {/* Budgeted Staff slider */}
            {simResults && (
              <div className="bg-card rounded-lg border border-card-border p-3">
                <SliderInput label="Budgeted FTE" value={activeBudget} min={Math.floor(simResults.stats.min * 0.9)} max={Math.ceil(simResults.stats.max * 1.1)} step={1} onChange={setBudgetedStaff} />
              </div>
            )}

            {/* Scenario Coverage Bar */}
            {simResults && (
              <div className="bg-card rounded-lg border border-card-border p-4">
                <p className="text-xs font-semibold text-gray-200 mb-3">Scenario Coverage & Risk Exposure</p>
                <div className="flex h-8 rounded overflow-hidden mb-3">
                  <div className="bg-red-500/70 flex items-center justify-center text-[10px] font-bold text-white transition-all" style={{ width: `${Math.max(risk.residualSlRisk * 100, 1)}%` }}>
                    {risk.residualSlRisk > 0.05 && `${(risk.residualSlRisk * 100).toFixed(0)}%`}
                  </div>
                  <div className="bg-green-500/60 flex items-center justify-center text-[10px] font-bold text-white transition-all" style={{ width: `${Math.max(risk.effectiveCoverage * 100, 1)}%` }}>
                    {(risk.effectiveCoverage * 100).toFixed(0)}%
                  </div>
                  <div className="bg-blue-500/50 flex items-center justify-center text-[10px] font-bold text-white transition-all" style={{ width: `${Math.max(risk.residualExpenseRisk * 100, 1)}%` }}>
                    {risk.residualExpenseRisk > 0.05 && `${(risk.residualExpenseRisk * 100).toFixed(0)}%`}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="text-[10px] text-red-400 font-medium uppercase tracking-wider">Service Level Risk</p>
                    <p className="text-lg font-bold text-red-400">{(risk.residualSlRisk * 100).toFixed(1)}%</p>
                    <p className="text-[9px] text-gray-500">Demand exceeds budget + flex-up</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-green-400 font-medium uppercase tracking-wider">Effectively Covered</p>
                    <p className="text-lg font-bold text-green-400">{(risk.effectiveCoverage * 100).toFixed(1)}%</p>
                    <p className="text-[9px] text-gray-500">Budget + time-weighted flex</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-blue-400 font-medium uppercase tracking-wider">Expense Risk</p>
                    <p className="text-lg font-bold text-blue-400">{(risk.residualExpenseRisk * 100).toFixed(1)}%</p>
                    <p className="text-[9px] text-gray-500">Overstaffed beyond flex-down</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Sim Ranges → Flex Capacity → Run → Quantiles */}
          <div className="col-span-12 lg:col-span-3 space-y-3">
            {/* Simulation Ranges */}
            <div className="bg-card rounded-lg border border-card-border overflow-hidden">
              <div className="bg-brand-500/20 border-b border-brand-500/30 px-3 py-1.5">
                <h2 className="text-[10px] font-bold text-brand-400 uppercase tracking-wider">Simulation Ranges</h2>
              </div>
              <div className="p-3">
                <RangeSlider label="Volume" minVal={ranges.volumeMin} maxVal={ranges.volumeMax} rangeMin={-25} rangeMax={25} step={1} onMinChange={(v) => updateRange('volumeMin', v)} onMaxChange={(v) => updateRange('volumeMax', v)} />
                <RangeSlider label="AHT" minVal={ranges.ahtMin} maxVal={ranges.ahtMax} rangeMin={-25} rangeMax={25} step={1} onMinChange={(v) => updateRange('ahtMin', v)} onMaxChange={(v) => updateRange('ahtMax', v)} />
                <RangeSlider label="Shrinkage" minVal={ranges.shrinkMin} maxVal={ranges.shrinkMax} rangeMin={-25} rangeMax={25} step={1} onMinChange={(v) => updateRange('shrinkMin', v)} onMaxChange={(v) => updateRange('shrinkMax', v)} />
                <RangeSlider label="Occupancy" minVal={ranges.occupancyMin} maxVal={ranges.occupancyMax} rangeMin={-25} rangeMax={25} step={1} onMinChange={(v) => updateRange('occupancyMin', v)} onMaxChange={(v) => updateRange('occupancyMax', v)} />
              </div>
            </div>

            {/* Flex Capacity */}
            <div className="bg-card rounded-lg border border-teal-500/30 overflow-hidden">
              <div className="bg-teal-500/20 border-b border-teal-500/30 px-3 py-1.5">
                <h2 className="text-[10px] font-bold text-teal-400 uppercase tracking-wider">Flex Capacity</h2>
              </div>
              <div className="p-3 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[10px] text-red-400 font-medium">Flex Up (add staff)</p>
                    <span className="text-[10px] text-gray-500">{fmt(Math.round(risk.flexUpEffective))} effective</span>
                  </div>
                  <SliderInput label="" value={flexUpFTEs} min={0} max={Math.max(500, Math.round(activeBudget * 0.3))} step={5} onChange={setFlexUpFTEs} />
                  <select value={flexUpSpeed} onChange={(e) => setFlexUpSpeed(e.target.value as FlexSpeed)} className="w-full bg-[#0f1724] border border-gray-700 text-gray-300 text-xs py-1.5 px-2 rounded mt-1">
                    {SPEED_OPTIONS.map((s) => <option key={s} value={s}>Can activate in {SPEED_LABELS[s]}</option>)}
                  </select>
                </div>
                <div className="border-t border-card-border pt-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[10px] text-blue-400 font-medium">Flex Down (reduce staff)</p>
                    <span className="text-[10px] text-gray-500">{fmt(Math.round(risk.flexDownEffective))} effective</span>
                  </div>
                  <SliderInput label="" value={flexDownFTEs} min={0} max={Math.max(500, Math.round(activeBudget * 0.3))} step={5} onChange={setFlexDownFTEs} />
                  <select value={flexDownSpeed} onChange={(e) => setFlexDownSpeed(e.target.value as FlexSpeed)} className="w-full bg-[#0f1724] border border-gray-700 text-gray-300 text-xs py-1.5 px-2 rounded mt-1">
                    {SPEED_OPTIONS.map((s) => <option key={s} value={s}>Can reduce in {SPEED_LABELS[s]}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Run Simulation */}
            <button
              onClick={handleRunSim}
              disabled={isRunning}
              className={`w-full py-3 text-sm font-semibold text-white rounded transition-all ${isRunning ? 'bg-gray-600 cursor-wait' : 'bg-brand-500 hover:bg-brand-600 active:scale-[0.98]'}`}
            >
              {isRunning ? '⟳ Running Simulation...' : '▶ Run Simulation (10,000 scenarios)'}
            </button>

            {/* Quantile Table */}
            {simResults && <QuantileTable percentiles={simResults.percentiles} budgetedStaff={activeBudget} />}
          </div>
        </div>

        {/* ═══════ ZONE 2: Risk Dashboard ═══════ */}
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-12 lg:col-span-9">
            {/* Risk Grades — now 4 dimensions */}
            <div className="grid grid-cols-4 gap-3 mb-4">
              <RiskBadge label="Capacity" gradeInfo={risk.capacityGrade} score={risk.capacityPercentile} />
              <RiskBadge label="Service Level" gradeInfo={risk.slGrade} score={risk.slScore} />
              <RiskBadge label="Expense" gradeInfo={risk.expenseGrade} score={risk.expenseScore} />
              <RiskBadge label="Total Risk Score" gradeInfo={risk.totalGrade} score={risk.totalScore} large />
            </div>

            {/* Narrative + How It Works */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-card rounded-lg border border-brand-500/30 p-4">
                <p className="text-[10px] font-bold text-brand-400 uppercase tracking-wider mb-2">Risk Analysis</p>
                <p className="text-xs text-gray-300 leading-relaxed">{narrative}</p>
              </div>
              <div className="bg-card rounded-lg border border-card-border p-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">The Algorithm</p>
                <p className="text-[11px] text-gray-400 leading-relaxed mb-2">
                  <span className="text-brand-400 font-semibold">Capacity</span> = budget position in
                  the Monte Carlo distribution ({Math.round(risk.capacityPercentile * 100)}th percentile).
                </p>
                <p className="text-[11px] text-gray-400 leading-relaxed mb-2">
                  <span className="text-red-400 font-semibold">SL Risk</span> = upper tail scenarios
                  ({(risk.upperTailPct * 100).toFixed(0)}%) minus what flex-up covers at speed.
                  {flexUpFTEs > 0 && ` Your ${flexUpFTEs} FTEs × ${(flexUpSpeed === 'minutes' ? '100' : flexUpSpeed === 'hours' ? '90' : flexUpSpeed === 'days' ? '70' : flexUpSpeed === 'weeks' ? '40' : '10')}% speed = ${fmt(Math.round(risk.flexUpEffective))} effective.`}
                </p>
                <p className="text-[11px] text-gray-400 leading-relaxed">
                  <span className="text-blue-400 font-semibold">Expense Risk</span> = lower tail scenarios
                  ({(risk.lowerTailPct * 100).toFixed(0)}%) minus what flex-down covers at speed.
                  {flexDownFTEs > 0 && ` Your ${flexDownFTEs} FTEs × ${(flexDownSpeed === 'minutes' ? '100' : flexDownSpeed === 'hours' ? '90' : flexDownSpeed === 'days' ? '70' : flexDownSpeed === 'weeks' ? '40' : '10')}% speed = ${fmt(Math.round(risk.flexDownEffective))} effective.`}
                </p>
              </div>
            </div>

            {simResults && (
              <div className="grid grid-cols-6 gap-2 mt-3">
                <ResultCard label="Mean" value={fmt(simResults.stats.mean)} />
                <ResultCard label="Std Dev" value={simResults.stats.stdDev.toFixed(1)} />
                <ResultCard label="Min" value={fmt(simResults.stats.min)} />
                <ResultCard label="Max" value={fmt(simResults.stats.max)} />
                <ResultCard label="Skewness" value={simResults.stats.skewness.toFixed(2)} />
                <ResultCard label="CoV" value={(simResults.stats.coeffOfVariation * 100).toFixed(1) + '%'} />
              </div>
            )}
          </div>

          {/* Right: Grade Scale */}
          <div className="col-span-12 lg:col-span-3">
            <div className="bg-card rounded-lg border border-card-border p-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Rating Scale</p>
              <div className="space-y-1">
                {[
                  { grade: 'AAA', label: 'Optimal', range: '90-100%', color: '#047857' },
                  { grade: 'AA', label: 'Excellent', range: '80-89%', color: '#059669' },
                  { grade: 'A', label: 'Strong', range: '70-79%', color: '#10b981' },
                  { grade: 'BBB', label: 'Good', range: '60-69%', color: '#22c55e' },
                  { grade: 'BB', label: 'Satisfactory', range: '50-59%', color: '#22d3ee' },
                  { grade: 'B', label: 'Inadequate', range: '40-49%', color: '#0891b2' },
                  { grade: 'CCC', label: 'Poor', range: '30-39%', color: '#3b82f6' },
                  { grade: 'CC', label: 'Compromised', range: '20-29%', color: '#ef4444' },
                  { grade: 'D', label: 'Distressed', range: '10-19%', color: '#991b1b' },
                  { grade: 'D-', label: 'Critical', range: '<10%', color: '#7f1d1d' },
                ].map((g) => (
                  <div key={g.grade} className={`flex items-center justify-between text-[10px] px-1 py-0.5 rounded ${risk.totalGrade.grade === g.grade ? 'bg-brand-500/10' : ''}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-bold w-8" style={{ color: g.color }}>{g.grade}</span>
                      <span className="text-gray-400">{g.label}</span>
                    </div>
                    <span className="text-gray-500">{g.range}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-3 border-t border-card-border text-center">
          <p className="text-[9px] text-gray-600">WFM Labs calculators are for demonstration purposes only. <a href="https://wfmlabs.com" className="text-brand-500 hover:text-brand-400">wfmlabs.com</a></p>
        </div>
      </main>

      {/* ═══════ Settings Panel ═══════ */}
      {showSettingsPanel && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowSettingsPanel(false)} />
          <div className="relative ml-auto w-full max-w-md bg-darker border-l border-card-border overflow-y-auto">
            <div className="sticky top-0 bg-card border-b border-card-border px-4 py-3 flex items-center justify-between z-10">
              <div>
                <h2 className="text-sm font-bold text-white">Scoring Settings</h2>
                <p className="text-[10px] text-gray-400">Adjust capacity vs flexibility weighting</p>
              </div>
              <button onClick={() => setShowSettingsPanel(false)} className="text-gray-400 hover:text-white text-xl px-2">✕</button>
            </div>
            <div className="p-4 space-y-4">
              <div className="bg-card rounded-lg border border-card-border p-4">
                <p className="text-[10px] font-bold text-brand-400 uppercase tracking-wider mb-3">Risk Score Composition</p>
                <SliderInput label="Capacity Index Weight" value={capWeight} min={0} max={1} step={0.05} onChange={setCapWeight} format="percent" />
                <SliderInput label="Flexibility Index Weight" value={flexWeight} min={0} max={1} step={0.05} onChange={setFlexWeight} format="percent" />
                <p className={`text-[10px] font-medium ${ciFlexChecksum === 100 ? 'text-green-500' : 'text-red-400'}`}>
                  Checksum: {ciFlexChecksum}% {ciFlexChecksum === 100 ? '✓' : '(must = 100%)'}
                </p>
              </div>
              <div className="bg-card rounded-lg border border-card-border p-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Speed Multipliers</p>
                <p className="text-[10px] text-gray-500 mb-2">How much risk-mitigation credit each speed tier receives:</p>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between"><span className="text-green-400">Minutes</span><span className="text-gray-300">100% — full credit</span></div>
                  <div className="flex justify-between"><span className="text-green-300">Hours</span><span className="text-gray-300">90% — near-full credit</span></div>
                  <div className="flex justify-between"><span className="text-yellow-400">Days</span><span className="text-gray-300">70% — moderate credit</span></div>
                  <div className="flex justify-between"><span className="text-cyan-400">Weeks</span><span className="text-gray-300">40% — limited credit</span></div>
                  <div className="flex justify-between"><span className="text-red-400">Months</span><span className="text-gray-300">10% — minimal credit</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════ Info Panel ═══════ */}
      {showInfoPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowInfoPanel(false)} />
          <div className="relative w-full max-w-2xl max-h-[85vh] bg-darker border border-card-border rounded-lg overflow-y-auto mx-4">
            <div className="sticky top-0 bg-card border-b border-card-border px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-base font-bold text-white">WFM Labs Risk Score™</h2>
                <p className="text-[11px] text-gray-400">Understanding capacity risk in contact center operations</p>
              </div>
              <button onClick={() => setShowInfoPanel(false)} className="text-gray-400 hover:text-white text-xl px-2">✕</button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <p className="text-sm text-gray-300 leading-relaxed">
                  The WFM Labs Risk Score™ is a framework designed to quantify the operational risk
                  embedded within your capacity plans. It provides leaders with an indicator that balances
                  service level protection, employee satisfaction, and cost control — translating workforce
                  planning complexity into an executive-friendly risk rating.
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-wider mb-2">How It Works</h3>
                <p className="text-[11px] text-gray-400 leading-relaxed mb-3">
                  This tool combines two core methodologies to assess risk:
                </p>
                <div className="space-y-3">
                  <div className="bg-card rounded border border-card-border p-3">
                    <p className="text-xs font-semibold text-white mb-1">Monte Carlo Simulation</p>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      Models 10,000 potential demand scenarios by varying contact volume, average handle time,
                      shrinkage, and occupancy within the ranges you specify. This reveals the full spectrum
                      of staffing outcomes — not just the average. A plan built to the mean only covers
                      ~50% of scenarios; variance is where risk lives.
                    </p>
                  </div>
                  <div className="bg-card rounded border border-card-border p-3">
                    <p className="text-xs font-semibold text-white mb-1">Time-Weighted Flexibility Index</p>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      Measures your organization's ability to flex staffing up or down — and critically,
                      <span className="text-teal-400"> how fast</span>. Adding 100 FTEs in minutes (via AI, VTO, or overflow)
                      provides far more risk protection than 100 FTEs in months (via new hires). Speed is
                      the multiplier that makes flexibility real.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-wider mb-2">Two Dimensions of Risk</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-red-500/10 border border-red-500/20 rounded p-3">
                    <p className="text-xs font-semibold text-red-400 mb-1">Service Level Risk</p>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      When demand exceeds your capacity and you can't staff up fast enough, customers wait.
                      This is the upper tail of the distribution — scenarios where your budget isn't enough.
                      Flex-up speed determines how much of this tail you can cover.
                    </p>
                  </div>
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded p-3">
                    <p className="text-xs font-semibold text-blue-400 mb-1">Expense Risk</p>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      When demand drops below your budget and you can't reduce staff fast enough, you carry
                      labor costs with nothing to show for it. This is the lower tail. Flex-down speed
                      (VTO, schedule cuts, BPO reduction) determines how much waste you can avoid.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-wider mb-2">The Rating Scale</h3>
                <p className="text-[11px] text-gray-400 leading-relaxed mb-3">
                  Risk grades range from AAA (Optimal) to D- (Critical), modeled after credit rating agencies.
                  The total score is a weighted combination of your capacity position and your time-weighted
                  flexibility. Both dimensions matter — a strong budget with no flex can still carry risk,
                  and great flexibility can partially offset a tight budget.
                </p>
                <div className="bg-card rounded border border-card-border p-3">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                    <div className="flex justify-between"><span style={{ color: '#047857' }} className="font-bold">AAA</span><span className="text-gray-400">Optimal — lowest risk, highest coverage</span></div>
                    <div className="flex justify-between"><span style={{ color: '#059669' }} className="font-bold">AA</span><span className="text-gray-400">Excellent — very well managed</span></div>
                    <div className="flex justify-between"><span style={{ color: '#10b981' }} className="font-bold">A</span><span className="text-gray-400">Strong — solid foundation</span></div>
                    <div className="flex justify-between"><span style={{ color: '#22c55e' }} className="font-bold">BBB</span><span className="text-gray-400">Good — some room for improvement</span></div>
                    <div className="flex justify-between"><span style={{ color: '#22d3ee' }} className="font-bold">BB</span><span className="text-gray-400">Satisfactory — sub-optimal</span></div>
                    <div className="flex justify-between"><span style={{ color: '#0891b2' }} className="font-bold">B</span><span className="text-gray-400">Inadequate — significant gaps</span></div>
                    <div className="flex justify-between"><span style={{ color: '#3b82f6' }} className="font-bold">CCC</span><span className="text-gray-400">Poor — high operational risk</span></div>
                    <div className="flex justify-between"><span style={{ color: '#ef4444' }} className="font-bold">CC</span><span className="text-gray-400">Compromised — immediate attention</span></div>
                    <div className="flex justify-between"><span style={{ color: '#991b1b' }} className="font-bold">D</span><span className="text-gray-400">Distressed — near failure</span></div>
                    <div className="flex justify-between"><span style={{ color: '#7f1d1d' }} className="font-bold">D-</span><span className="text-gray-400">Critical — immediate intervention</span></div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-wider mb-2">Quick Start</h3>
                <ol className="text-[11px] text-gray-400 leading-relaxed space-y-1.5 list-decimal list-inside">
                  <li><span className="text-gray-300 font-medium">Enter your workload</span> — annual work hours, call volume, AHT, shrinkage, and occupancy</li>
                  <li><span className="text-gray-300 font-medium">Set turnover parameters</span> — attrition rate, training length, speed to proficiency</li>
                  <li><span className="text-gray-300 font-medium">Configure simulation ranges</span> — how much could each input vary? (±10% is a common starting point)</li>
                  <li><span className="text-gray-300 font-medium">Set your flex capacity</span> — how many FTEs can you add or remove, and how fast?</li>
                  <li><span className="text-gray-300 font-medium">Run the simulation</span> — generates 10,000 scenarios and scores your risk</li>
                  <li><span className="text-gray-300 font-medium">Adjust the budget slider</span> — watch how moving your budget line changes risk exposure</li>
                </ol>
              </div>

              <div className="border-t border-card-border pt-4 text-center">
                <p className="text-[10px] text-gray-500">
                  Learn more at{' '}
                  <a href="https://wfmlabs.com" target="_blank" rel="noopener noreferrer" className="text-brand-400 hover:text-brand-300">
                    wfmlabs.com
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
