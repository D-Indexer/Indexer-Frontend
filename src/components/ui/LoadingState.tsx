interface LoadingStateProps {
  label?: string
  minHeight?: string
}

export const LoadingState = ({ label = 'Loading…', minHeight }: LoadingStateProps) => {
  return (
    <div
      className="loading-state"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-min-height={minHeight}
    >
      <span className="loading-state__spinner" aria-hidden="true" />
      {label}
    </div>
  )
}
