interface Props {
  label: string
  abbreviation: string
  value: number
  onChange: (v: number) => void
}

const LABELS: Record<number, { text: string; color: string }> = {
  [-2]: { text: 'Strongly Reduces', color: 'text-red-400' },
  [-1]: { text: 'Reduces', color: 'text-red-300' },
  [0]: { text: 'Neutral', color: 'text-gray-400' },
  [1]: { text: 'Increases', color: 'text-green-400' },
  [2]: { text: 'Strongly Increases', color: 'text-green-300' },
}

export default function LikertSlider({ label, abbreviation, value, onChange }: Props) {
  const info = LABELS[value] ?? LABELS[0]

  return (
    <div className="mb-2">
      <div className="flex justify-between items-center mb-0.5">
        <span className="text-[11px] text-gray-300">
          {abbreviation}: {label}
        </span>
        <span className={`text-[10px] font-semibold ${info.color}`}>{info.text}</span>
      </div>
      <input
        type="range"
        min={-2}
        max={2}
        step={1}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="w-full"
      />
    </div>
  )
}
