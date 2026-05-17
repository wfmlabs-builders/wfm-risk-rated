import type { CapacityInputs, AttritionInputs, CapacityResults } from './types'

export function calculateCapacity(
  cap: CapacityInputs,
  attr: AttritionInputs
): CapacityResults {
  const { workHours, callVolume, aht, shrinkage, occupancy } = cap
  const {
    annualAttrition,
    trainingLengthWeeks,
    trainingAttrition,
    speedToProficiencyMonths,
    day1AHTMultiplier,
    salary,
    onboardingCost,
  } = attr

  // Base FTE Required = Calls * AHT / 3600 / WorkHours / Occupancy / (1 - Shrinkage)
  const baseFTE =
    callVolume > 0 && workHours > 0 && occupancy > 0 && shrinkage < 1
      ? (callVolume * aht) / 3600 / workHours / occupancy / (1 - shrinkage)
      : 0

  // Proficiency curve
  const initialProficiency = Math.min(1 / day1AHTMultiplier, 1)
  const proficiencyStep =
    speedToProficiencyMonths > 0 ? (1 - initialProficiency) / speedToProficiencyMonths : 0

  const learningCurve: { month: number; aht: number }[] = []
  const proficiencies: number[] = []

  for (let month = 1; month <= 12; month++) {
    const prof = Math.min(initialProficiency + proficiencyStep * (month - 1), 1)
    proficiencies.push(prof)
    learningCurve.push({
      month,
      aht: prof > 0 ? aht / prof : aht * day1AHTMultiplier,
    })
  }

  // Average proficiency over the full 12-month period (matching Excel logic)
  // The STP months control how fast the ramp reaches 1.0, but the average
  // is always computed across all 12 months to represent annualized impact
  const avgProficiency =
    proficiencies.length > 0
      ? proficiencies.reduce((a, b) => a + b, 0) / proficiencies.length
      : 1

  const fteToReplace = baseFTE * annualAttrition
  const fteToReplaceWithSTP =
    avgProficiency > 0 ? fteToReplace / avgProficiency : fteToReplace
  const proficiencyFTEs = fteToReplaceWithSTP - fteToReplace

  const newHiresWithAttrition =
    trainingAttrition < 1
      ? fteToReplaceWithSTP / (1 - trainingAttrition)
      : fteToReplaceWithSTP

  const trainingFTEs =
    (newHiresWithAttrition * trainingLengthWeeks) / 52 -
    ((newHiresWithAttrition - fteToReplaceWithSTP) * trainingLengthWeeks) / 2 / 52

  const totalBudgetFTEs = baseFTE + trainingFTEs + proficiencyFTEs

  const trainingCosts = trainingFTEs * salary
  const onboardingCosts = onboardingCost * fteToReplace
  const speedToProficiencyCosts = proficiencyFTEs * salary
  const totalCostOfAttrition = trainingCosts + onboardingCosts + speedToProficiencyCosts

  const baseFTEBudget = baseFTE * salary
  const totalFTEBudget = baseFTEBudget + totalCostOfAttrition

  const attritionCostPerReplacement =
    fteToReplaceWithSTP > 0 ? totalCostOfAttrition / fteToReplaceWithSTP : 0
  const attritionPctOfBudget =
    totalFTEBudget > 0 ? totalCostOfAttrition / totalFTEBudget : 0

  return {
    baseFTE,
    fteToReplace,
    fteToReplaceWithSTP,
    trainingFTEs,
    proficiencyFTEs,
    newHiresWithAttrition,
    totalBudgetFTEs,
    baseFTEBudget,
    totalFTEBudget,
    totalCostOfAttrition,
    trainingCosts,
    onboardingCosts,
    speedToProficiencyCosts,
    attritionCostPerReplacement,
    attritionPctOfBudget,
    learningCurve,
  }
}

/** Calculate base FTE only (used by Monte Carlo per-iteration) */
export function calculateBaseFTE(
  callVolume: number,
  aht: number,
  workHours: number,
  occupancy: number,
  shrinkage: number
): number {
  if (callVolume <= 0 || workHours <= 0 || occupancy <= 0 || shrinkage >= 1) return 0
  return (callVolume * aht) / 3600 / workHours / occupancy / (1 - shrinkage)
}
