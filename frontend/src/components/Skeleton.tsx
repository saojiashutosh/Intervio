/** Placeholder shapes shown while something loads, sized like what will replace them so nothing jumps when it arrives.
 *  The shimmer is CSS only and stops when motion is reduced. Screen readers hear `label` once (role=status). */
type Kind = 'page' | 'list' | 'panel' | 'workspace' | 'card'

const Line = ({ w, h }: { w: string; h?: number }) => <span className="skel-block skel-line" style={{ width: w, height: h }} />

export function Skeleton({ kind = 'page', label = 'Loading…' }: { kind?: Kind; label?: string }) {
  return (
    <div className={`skel skel-${kind}`} role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {kind === 'page' && (
          <>
            <Line w="38%" h={14} /><Line w="72%" h={34} /><Line w="92%" /><Line w="80%" />
            <div className="skel-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel-block skel-card" />)}</div>
          </>
        )}
        {kind === 'list' && (
          <>
            <Line w="40%" h={30} /><Line w="85%" />
            {Array.from({ length: 3 }, (_, i) => <span key={i} className="skel-block skel-card wide" />)}
          </>
        )}
        {kind === 'workspace' && (
          <>
            <Line w="25%" h={14} /><Line w="55%" h={32} />
            <span className="skel-block skel-card wide" /><span className="skel-block skel-editor" />
          </>
        )}
        {kind === 'card' && <span className="skel-block skel-card wide" />}
        {kind === 'panel' && <span className="skel-block skel-panel" />}
      </div>
    </div>
  )
}
