import type { FlexibilityResults } from './types'

// ── Time-to-Flex Scoring ──
// How quickly can you actually mobilize capacity changes?

export type FlexSpeed = 'minutes' | 'hours' | 'days' | 'weeks' | 'months'

export interface FlexChannel {
  id: string
  name: string
  description: string
  fteCapacity: number     // how many FTEs this channel can provide
  speed: FlexSpeed        // how quickly
  enabled: boolean
}

// Time factor: how much credit you get based on speed
// Minutes = full credit, months = almost none (risk persists until you can act)
const SPEED_FACTORS: Record<FlexSpeed, number> = {
  minutes: 1.0,
  hours: 0.90,
  days: 0.70,
  weeks: 0.40,
  months: 0.10,
}

export const SPEED_LABELS: Record<FlexSpeed, string> = {
  minutes: 'Minutes',
  hours: 'Hours',
  days: 'Days',
  weeks: 'Weeks',
  months: 'Months',
}

// ── Default Flex-Up Channels (Service Level Protection) ──
export const DEFAULT_FLEX_UP_CHANNELS: FlexChannel[] = [
  { id: 'overtime', name: 'Overtime', description: 'Extend shifts for existing agents', fteCapacity: 0, speed: 'hours', enabled: true },
  { id: 'bpo_overflow', name: 'BPO / Overflow', description: 'Route to outsourced or overflow partner', fteCapacity: 0, speed: 'days', enabled: true },
  { id: 'cross_trained', name: 'Cross-Trained Agents', description: 'Redeploy agents from other queues or skills', fteCapacity: 0, speed: 'hours', enabled: true },
  { id: 'remote_pool', name: 'Remote / Gig Pool', description: 'Activate remote or on-demand workers', fteCapacity: 0, speed: 'days', enabled: true },
  { id: 'ai_automation', name: 'AI / Automation', description: 'Activate chatbots, IVR deflection, self-service', fteCapacity: 0, speed: 'minutes', enabled: true },
  { id: 'backoffice_to_front', name: 'Backoffice → Frontline', description: 'Shift backoffice staff to handle contacts', fteCapacity: 0, speed: 'hours', enabled: true },
  { id: 'new_hires', name: 'New Hire Pipeline', description: 'Recruit and train new agents', fteCapacity: 0, speed: 'months', enabled: true },
]

// ── Default Flex-Down Channels (Expense Protection) ──
export const DEFAULT_FLEX_DOWN_CHANNELS: FlexChannel[] = [
  { id: 'vto', name: 'Voluntary Time Off (VTO)', description: 'Offer agents voluntary time off', fteCapacity: 0, speed: 'minutes', enabled: true },
  { id: 'schedule_adjust', name: 'Schedule Adjustments', description: 'Shorten shifts, remove split shifts', fteCapacity: 0, speed: 'days', enabled: true },
  { id: 'front_to_backoffice', name: 'Frontline → Backoffice', description: 'Redeploy agents to backoffice tasks', fteCapacity: 0, speed: 'hours', enabled: true },
  { id: 'training_pull', name: 'Training / Coaching', description: 'Pull agents into training during low volume', fteCapacity: 0, speed: 'hours', enabled: true },
  { id: 'bpo_reduction', name: 'BPO Volume Reduction', description: 'Reduce outsourced volume allocation', fteCapacity: 0, speed: 'days', enabled: true },
  { id: 'reduced_hours', name: 'Reduced Hours / Part-Time', description: 'Cut hours for part-time or flex staff', fteCapacity: 0, speed: 'weeks', enabled: true },
  { id: 'natural_attrition', name: 'Natural Attrition', description: 'Freeze hiring and let attrition reduce headcount', fteCapacity: 0, speed: 'months', enabled: true },
]

// ── Scoring Engine ──

export interface FlexDimensionScore {
  totalFTE: number           // sum of all channel FTEs
  effectiveFTE: number       // FTEs weighted by speed factor
  speedWeightedScore: number // 0-1: effectiveFTE / riskExposureFTE
  channels: FlexChannel[]
}

function scoreFlexDimension(
  channels: FlexChannel[],
  riskExposureFTE: number
): FlexDimensionScore {
  const enabledChannels = channels.filter((c) => c.enabled)
  const totalFTE = enabledChannels.reduce((sum, c) => sum + c.fteCapacity, 0)

  // Weight each channel's FTE by its speed factor
  const effectiveFTE = enabledChannels.reduce(
    (sum, c) => sum + c.fteCapacity * SPEED_FACTORS[c.speed],
    0
  )

  // Score: what fraction of the risk exposure can you effectively cover?
  // Capped at 1.0 (can't get more than full coverage credit)
  const speedWeightedScore = riskExposureFTE > 0
    ? Math.min(effectiveFTE / riskExposureFTE, 1.0)
    : totalFTE > 0 ? 1.0 : 0.5  // if no risk exposure, having flex is still good

  return { totalFTE, effectiveFTE, speedWeightedScore, channels }
}

export function calculateFlexibility(
  flexUpChannels: FlexChannel[],
  flexDownChannels: FlexChannel[],
  slRiskFTEs: number,      // FTEs of SL exposure (scenarios above budget)
  expenseRiskFTEs: number,  // FTEs of expense exposure (scenarios below budget)
): FlexibilityResults {
  const flexUp = scoreFlexDimension(flexUpChannels, slRiskFTEs)
  const flexDown = scoreFlexDimension(flexDownChannels, expenseRiskFTEs)

  // Combined flexibility = average of both dimensions
  const indexValue = (flexUp.speedWeightedScore + flexDown.speedWeightedScore) / 2

  return {
    flexUp,
    flexDown,
    weightedScore: indexValue * 100,
    indexValue,
  }
}

export function getSpeedFactor(speed: FlexSpeed): number {
  return SPEED_FACTORS[speed]
}
