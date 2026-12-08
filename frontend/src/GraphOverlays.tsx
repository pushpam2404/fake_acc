import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { Edge, Node} from './graphLayout';
import { getEdgeThreatLevel, getNodeColor } from './graphLayout';

export function EdgeTooltip({ edge }: { edge: Edge }) {
  const level = getEdgeThreatLevel(edge);
  const isOrganic = level === 'ORGANIC';
  const isCritical = level === 'CRITICAL';

  const border = isOrganic ? '1px solid #1f7a45' : isCritical ? '1px solid #b4232a' : '1px solid #9a5b06';
  const badgeBg = isOrganic ? 'rgba(31,122,69, 0.25)' : isCritical ? 'rgba(180,35,42, 0.25)' : 'rgba(154,91,6, 0.25)';
  const badgeColor = isOrganic ? '#86efac' : isCritical ? '#fca5a5' : '#fde68a';

  return (
    <div
      style={{
        position: 'absolute',
        top: '12px',
        left: '12px',
        background: 'rgba(31,27,22, 0.95)',
        border,
        borderRadius: '6px',
        padding: '8px 12px',
        fontSize: '0.75rem',
        color: '#fdfbf7',
        boxShadow: '0 6px 16px rgba(0,0,0,0.6)',
        pointerEvents: 'none',
        maxWidth: '320px',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          {isOrganic ? <CheckCircle2 size={13} color="#5fbf8a" /> : <ShieldAlert size={13} color="#e5686d" />}
          <span style={{ fontWeight: 600, fontSize: '0.8rem' }}>
            @{edge.source} ⟷ @{edge.target}
          </span>
        </div>
        <span
          style={{
            fontSize: '0.62rem',
            padding: '1px 5px',
            borderRadius: '3px',
            background: badgeBg,
            color: badgeColor,
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          {level}
        </span>
      </div>
      <div style={{ color: '#d6cfc2', fontSize: '0.72rem', marginTop: '2px', lineHeight: 1.35 }}>
        Relation: <span style={{ color: '#ffffff', fontWeight: 600 }}>{edge.reason}</span>
      </div>
    </div>
  );
}

export function NodeTooltip({ n }: { n: Node }) {
  const isHigh = n.risk_score > 70;
  const isMed = n.risk_score >= 30;

  return (
    <div
      style={{
        position: 'absolute',
        top: '12px',
        left: '12px',
        background: 'rgba(31,27,22, 0.95)',
        border: `1px solid ${getNodeColor(n.risk_score, n.type)}`,
        borderRadius: '6px',
        padding: '8px 12px',
        fontSize: '0.75rem',
        color: '#fdfbf7',
        boxShadow: '0 6px 16px rgba(0,0,0,0.6)',
        pointerEvents: 'none',
        minWidth: '220px',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
        <b style={{ color: '#ffffff', fontSize: '0.85rem' }}>{n.label}</b>
        <span
          style={{
            fontSize: '0.65rem',
            padding: '1px 6px',
            borderRadius: '3px',
            background: isHigh ? 'rgba(180,35,42, 0.25)' : isMed ? 'rgba(154,91,6, 0.25)' : 'rgba(31,122,69, 0.25)',
            color: isHigh ? '#fca5a5' : isMed ? '#fde68a' : '#86efac',
            fontWeight: 600,
          }}
        >
          {n.type.toUpperCase()}
        </span>
      </div>
      <div style={{ color: '#8a847a', fontSize: '0.7rem' }}>
        Role: <span style={{ color: '#e9e3d8', fontWeight: 500 }}>{n.role || 'Account'}</span>
      </div>
      <div style={{ display: 'flex', gap: '1rem', marginTop: '4px', fontSize: '0.7rem', color: '#d6cfc2' }}>
        <div>Risk: <b style={{ color: isHigh ? '#e5686d' : isMed ? '#e0a640' : '#5fbf8a' }}>{n.risk_score}%</b></div>
        <div>Centrality: <b className="mono">{n.centrality}</b></div>
      </div>
    </div>
  );
}

export function GraphLegend() {
  return (
    <div
      style={{
        display: 'flex',
        gap: '1.2rem',
        justifyContent: 'center',
        marginTop: '0.85rem',
        fontSize: '0.72rem',
        color: 'var(--text-secondary)',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <div style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#6f675c' }} />
        <span>Account under review</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <div style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#b4232a' }} />
        <span>Likely bot or sock puppet</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <div style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#9a5b06' }} />
        <span>Suspicious cluster</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <div style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#1f7a45' }} />
        <span>Likely real account</span>
      </div>
    </div>
  );
}
