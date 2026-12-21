import { templateCapacityPercent } from '../adminRules'

interface TemplateCapacityGaugeProps {
  count: number
  limit: number
}

export const TemplateCapacityGauge = ({ count, limit }: TemplateCapacityGaugeProps) => {
  const percent = templateCapacityPercent(count, limit)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-sm text-zinc-300">
        <span>Template registry capacity</span>
        <span>
          {count} / {limit} ({percent}%)
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Template registry capacity"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={count}
        aria-valuetext={`${count} of ${limit} templates registered`}
        className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
      >
        <div className="h-full bg-blue-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
