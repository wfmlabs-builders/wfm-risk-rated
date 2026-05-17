import type { GradeInfo } from './types'
import type { FlexSpeed } from './flexibilityIndex'

// ── Speed Factors ──
const SPEED_FACTORS: Record<FlexSpeed, number> = {
  minutes: 1.0,
  hours: 0.90,
  days: 0.70,
  weeks: 0.40,
  months: 0.10,
}

// ── Grade Table ──
const GRADE_TABLE: GradeInfo[] = [
  { grade: 'AAA', rating: 'Optimal', capacityDesc: 'Covers 90-100% of scenarios', flexibilityDesc: 'Unrivaled flexibility', narrative: 'The highest level of performance in both capacity and flexibility, indicating top-tier operational efficiency and the lowest level of risk.', color: '#047857' },
  { grade: 'AA', rating: 'Excellent', capacityDesc: 'Covers 80-89% of scenarios', flexibilityDesc: 'Superior flexibility', narrative: 'Excellent capacity and flexibility, suggesting a very well-managed operation with minor room for improvement.', color: '#059669' },
  { grade: 'A', rating: 'Strong', capacityDesc: 'Covers 70-79% of scenarios', flexibilityDesc: 'High flexibility', narrative: 'Good capacity and flexibility with some room for improvement, indicating a solid operational foundation.', color: '#10b981' },
  { grade: 'BBB', rating: 'Good', capacityDesc: 'Covers 60-69% of scenarios', flexibilityDesc: 'Consistent flexibility', narrative: 'Adequate capacity and/or flexibility. More significant improvements are needed to balance risks effectively.', color: '#22c55e' },
  { grade: 'BB', rating: 'Satisfactory', capacityDesc: 'Covers 50-59% of scenarios', flexibilityDesc: 'Moderate flexibility', narrative: 'Sub-optimal capacity and/or flexibility. Clear need for improvement in the management of operational risk.', color: '#22d3ee' },
  { grade: 'B', rating: 'Inadequate', capacityDesc: 'Covers 40-49% of scenarios', flexibilityDesc: 'Limited flexibility', narrative: 'Weak capacity and flexibility management. Significant efforts are needed to improve risk balance.', color: '#0891b2' },
  { grade: 'CCC', rating: 'Poor', capacityDesc: 'Covers 30-39% of scenarios', flexibilityDesc: 'Restricted flexibility', narrative: 'Very weak rating. Under-resourced and lacking flexibility, posing high operational risk.', color: '#3b82f6' },
  { grade: 'CC', rating: 'Compromised', capacityDesc: 'Covers 20-29% of scenarios', flexibilityDesc: 'Constrained flexibility', narrative: 'Extremely weak rating. Severe capacity and flexibility issues requiring immediate attention.', color: '#ef4444' },
  { grade: 'D', rating: 'Distressed', capacityDesc: 'Covers 10-19% of scenarios', flexibilityDesc: 'Scarce flexibility', narrative: 'Critical risk. Imminent risk of significant operational disruption.', color: '#991b1b' },
  { grade: 'D-', rating: 'Critical', capacityDesc: 'Covers less than 10% of scenarios', flexibilityDesc: 'Minimal flexibility', narrative: 'Extreme risk level. Immediate intervention is necessary.', color: '#7f1d1d' },
]

export function scoreToGrade(score: number): GradeInfo {
  const pct = score * 100
  if (pct >= 90) return GRADE_TABLE[0]
  if (pct >= 80) return GRADE_TABLE[1]
  if (pct >= 70) return GRADE_TABLE[2]
  if (pct >= 60) return GRADE_TABLE[3]
  if (pct >= 50) return GRADE_TABLE[4]
  if (pct >= 40) return GRADE_TABLE[5]
  if (pct >= 30) return GRADE_TABLE[6]
  if (pct >= 20) return GRADE_TABLE[7]
  if (pct >= 10) return GRADE_TABLE[8]
  return GRADE_TABLE[9]
}

// ══════════════════════════════════════════════════
// CORE ALGORITHM: Multi-dimensional risk scoring
// ══════════════════════════════════════════════════
//
// The distribution from MC simulation represents all possible demand scenarios.
// Budget position splits it into:
//   - Upper tail (demand > budget) = Service Level risk
//   - Lower tail (demand < budget) = Expense risk
//
// Flex capacity mitigates tail risk, but TIME governs how much credit you get:
//   - Flex-up in minutes = full SL risk mitigation
//   - Flex-up in months = almost no mitigation (damage done before you react)
//
// Same logic applies to flex-down and expense risk.
//
// The algorithm computes:
//   1. Raw capacity percentile (where budget sits)
//   2. Effective SL coverage = flex-up FTEs × speed_factor, as % of upper tail
//   3. Effective expense coverage = flex-down FTEs × speed_factor, as % of lower tail
//   4. SL Risk Score = how protected you are on the upside
//   5. Expense Risk Score = how protected you are on the downside
//   6. Total Risk Score = weighted combination
//

export interface RiskAnalysis {
  // Capacity dimension
  capacityPercentile: number       // 0-1: where budget sits in distribution
  capacityGrade: GradeInfo

  // Service level dimension
  upperTailPct: number             // % of scenarios above budget
  flexUpEffective: number          // speed-weighted FTEs
  slCoverage: number               // 0-1: what fraction of upper tail is covered
  residualSlRisk: number           // 0-1: remaining SL risk
  slScore: number                  // 0-1: SL protection score
  slGrade: GradeInfo

  // Expense dimension
  lowerTailPct: number             // % of scenarios below budget
  flexDownEffective: number        // speed-weighted FTEs
  expenseCoverage: number          // 0-1: what fraction of lower tail is covered
  residualExpenseRisk: number      // 0-1: remaining expense risk
  expenseScore: number             // 0-1: expense protection score
  expenseGrade: GradeInfo

  // Combined
  totalScore: number
  totalGrade: GradeInfo
  effectiveCoverage: number        // % of all scenarios effectively handled
}

export function calculateRisk(
  sortedFTEs: number[],
  budgetedStaff: number,
  flexUpFTEs: number,
  flexUpSpeed: FlexSpeed,
  flexDownFTEs: number,
  flexDownSpeed: FlexSpeed,
  capWeight: number,
  flexWeight: number,
): RiskAnalysis {
  const n = sortedFTEs.length
  if (n === 0) {
    const defaultGrade = scoreToGrade(0.5)
    return {
      capacityPercentile: 0.5, capacityGrade: defaultGrade,
      upperTailPct: 0.5, flexUpEffective: 0, slCoverage: 0, residualSlRisk: 0.5, slScore: 0.5, slGrade: defaultGrade,
      lowerTailPct: 0.5, flexDownEffective: 0, expenseCoverage: 0, residualExpenseRisk: 0.5, expenseScore: 0.5, expenseGrade: defaultGrade,
      totalScore: 0.5, totalGrade: defaultGrade, effectiveCoverage: 0.5,
    }
  }

  // 1. Capacity percentile
  let belowBudget = 0
  for (const v of sortedFTEs) {
    if (v <= budgetedStaff) belowBudget++
    else break
  }
  const capacityPercentile = belowBudget / n

  // 2. Upper tail (SL risk)
  const upperTailPct = 1 - capacityPercentile
  // How much of the upper tail can flex-up cover?
  const flexUpSpeedFactor = SPEED_FACTORS[flexUpSpeed]
  const flexUpEffective = flexUpFTEs * flexUpSpeedFactor

  // Count scenarios actually covered by flex-up
  const flexUpCeiling = budgetedStaff + flexUpEffective
  let coveredByFlexUp = 0
  for (const v of sortedFTEs) {
    if (v > budgetedStaff && v <= flexUpCeiling) coveredByFlexUp++
  }
  const slCoverage = upperTailPct > 0
    ? coveredByFlexUp / (upperTailPct * n)
    : (flexUpFTEs > 0 ? 1.0 : 0)

  const residualSlRisk = upperTailPct * (1 - slCoverage)

  // SL Score: capacity coverage + flex-up mitigation of the gap
  const slScore = capacityPercentile + (upperTailPct * slCoverage)

  // 3. Lower tail (Expense risk)
  const lowerTailPct = capacityPercentile // scenarios where demand < budget = overstaffed

  const flexDownSpeedFactor = SPEED_FACTORS[flexDownSpeed]
  const flexDownEffective = flexDownFTEs * flexDownSpeedFactor

  const flexDownFloor = budgetedStaff - flexDownEffective
  let coveredByFlexDown = 0
  for (const v of sortedFTEs) {
    if (v < budgetedStaff && v >= flexDownFloor) coveredByFlexDown++
  }
  const expenseCoverage = lowerTailPct > 0
    ? coveredByFlexDown / (lowerTailPct * n)
    : (flexDownFTEs > 0 ? 1.0 : 0)

  const residualExpenseRisk = lowerTailPct * (1 - expenseCoverage)

  // Expense Score: how much of the lower tail can you shed costs for?
  const expenseScore = (1 - lowerTailPct) + (lowerTailPct * expenseCoverage)

  // 4. Combined
  // Effective coverage: scenarios where you're either correctly staffed OR can flex to handle it
  const effectiveCoverage = 1 - residualSlRisk - residualExpenseRisk

  // Flexibility component = average of SL and expense protection
  const flexScore = (slCoverage + expenseCoverage) / 2

  // Total = weighted capacity + weighted flexibility
  const totalScore = capacityPercentile * capWeight + flexScore * flexWeight

  return {
    capacityPercentile,
    capacityGrade: scoreToGrade(capacityPercentile),
    upperTailPct,
    flexUpEffective,
    slCoverage,
    residualSlRisk,
    slScore,
    slGrade: scoreToGrade(slScore),
    lowerTailPct,
    flexDownEffective,
    expenseCoverage,
    residualExpenseRisk,
    expenseScore,
    expenseGrade: scoreToGrade(expenseScore),
    totalScore,
    totalGrade: scoreToGrade(totalScore),
    effectiveCoverage,
  }
}

// Legacy wrapper for compatibility
export function calculateRiskRating(
  capacityPercentile: number,
  flexibilityIndex: number,
  capacityWeight: number,
  flexibilityWeight: number
): { capacityIndex: number; capacityGrade: GradeInfo; flexibilityIndex: number; flexibilityGrade: GradeInfo; totalScore: number; totalGrade: GradeInfo; capacityWeight: number; flexibilityWeight: number } {
  const totalScore = capacityPercentile * capacityWeight + flexibilityIndex * flexibilityWeight
  return {
    capacityIndex: capacityPercentile,
    capacityGrade: scoreToGrade(capacityPercentile),
    flexibilityIndex,
    flexibilityGrade: scoreToGrade(flexibilityIndex),
    totalScore,
    totalGrade: scoreToGrade(totalScore),
    capacityWeight,
    flexibilityWeight,
  }
}

export function generateNarrative(analysis: RiskAnalysis, budgetedStaff: number): string {
  const { totalGrade, capacityPercentile, flexUpEffective, flexDownEffective, effectiveCoverage, residualSlRisk, residualExpenseRisk } = analysis
  const capPct = Math.round(capacityPercentile * 100)
  const effCovPct = Math.round(effectiveCoverage * 100)

  let n = `Your overall risk rating is ${totalGrade.grade} — ${totalGrade.rating}. `
  n += `With ${Math.round(budgetedStaff)} budgeted FTEs, your capacity covers ${capPct}% of simulated scenarios. `

  if (flexUpEffective > 0 || flexDownEffective > 0) {
    n += `After accounting for time-weighted flexibility (${Math.round(flexUpEffective)} effective flex-up, ${Math.round(flexDownEffective)} effective flex-down), your effective coverage rises to ${effCovPct}%. `
  }

  if (residualSlRisk > 0.15) {
    n += `Service level risk remains elevated at ${Math.round(residualSlRisk * 100)}% — ${residualSlRisk > 0.3 ? 'significant investment in rapid flex-up capability (overtime, BPO, AI) would substantially reduce exposure' : 'improving flex-up speed or capacity would help'}. `
  }

  if (residualExpenseRisk > 0.15) {
    n += `Expense risk sits at ${Math.round(residualExpenseRisk * 100)}% — ${residualExpenseRisk > 0.3 ? 'without rapid flex-down mechanisms (VTO, schedule cuts), you carry significant labor cost exposure when demand drops' : 'faster flex-down options would reduce carrying costs'}. `
  }

  if (residualSlRisk <= 0.1 && residualExpenseRisk <= 0.1) {
    n += `Both service level and expense risks are well-managed. `
  }

  return n
}

export function getGradeTable(): GradeInfo[] {
  return GRADE_TABLE
}
