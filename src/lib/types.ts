// ── Capacity Plan Inputs ──

export interface CapacityInputs {
  workHours: number          // annual work hours per agent
  callVolume: number         // annual call volume
  aht: number                // average handle time in seconds (tenure AHT)
  shrinkage: number          // 0-1
  occupancy: number          // 0-1
}

export interface AttritionInputs {
  annualAttrition: number    // 0-2 (can exceed 100%)
  trainingLengthWeeks: number
  trainingAttrition: number  // 0-1
  speedToProficiencyMonths: number
  day1AHTMultiplier: number  // e.g. 2.0 = 2x tenure AHT
  salary: number
  onboardingCost: number
}

// ── Monte Carlo Config ──

export interface SimulationRanges {
  volumeMin: number          // % deviation, e.g. -10
  volumeMax: number          // % deviation, e.g. +10
  ahtMin: number
  ahtMax: number
  shrinkMin: number
  shrinkMax: number
  occupancyMin: number
  occupancyMax: number
}

export interface SimulationStats {
  mean: number
  stdDev: number
  min: number
  max: number
  skewness: number
  kurtosis: number
  coeffOfVariation: number
}

export interface PercentileEntry {
  percentile: number
  fte: number
}

export interface HistogramBin {
  binStart: number
  binEnd: number
  count: number
}

export interface SimulationResults {
  fteValues: number[]        // sorted array of all simulated FTEs
  stats: SimulationStats
  percentiles: PercentileEntry[]
  histogram: HistogramBin[]
  cdfPoints: { x: number; y: number }[]
}

// ── Capacity Calculation Results ──

export interface CapacityResults {
  baseFTE: number
  fteToReplace: number
  fteToReplaceWithSTP: number
  trainingFTEs: number
  proficiencyFTEs: number
  newHiresWithAttrition: number
  totalBudgetFTEs: number
  baseFTEBudget: number
  totalFTEBudget: number
  totalCostOfAttrition: number
  trainingCosts: number
  onboardingCosts: number
  speedToProficiencyCosts: number
  attritionCostPerReplacement: number
  attritionPctOfBudget: number
  learningCurve: { month: number; aht: number }[]
}

// ── Flexibility Index (Time-Based Model) ──

export interface FlexDimensionScore {
  totalFTE: number
  effectiveFTE: number
  speedWeightedScore: number  // 0-1
  channels: import('./flexibilityIndex').FlexChannel[]
}

export interface FlexibilityResults {
  flexUp: FlexDimensionScore
  flexDown: FlexDimensionScore
  weightedScore: number       // 0-100
  indexValue: number           // 0-1
}

// ── Risk Rating ──

export type LetterGrade = 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC' | 'CC' | 'D' | 'D-'

export interface GradeInfo {
  grade: LetterGrade
  rating: string
  capacityDesc: string
  flexibilityDesc: string
  narrative: string
  color: string
}

export interface RiskRating {
  capacityIndex: number      // 0-1 (percentile from MC sim)
  capacityGrade: GradeInfo
  flexibilityIndex: number   // 0-1
  flexibilityGrade: GradeInfo
  totalScore: number         // 0-1
  totalGrade: GradeInfo
  capacityWeight: number
  flexibilityWeight: number
}

// ── App State ──

export interface AppState {
  capacity: CapacityInputs
  attrition: AttritionInputs
  ranges: SimulationRanges
  budgetedStaff: number
  capacityWeight: number     // 0-1
  flexibilityWeight: number  // 0-1
  simulationRun: boolean
}
