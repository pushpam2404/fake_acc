import React from 'react';
import type { Edge, Node} from './graphLayout';
import { CANVAS_WIDTH, CANVAS_HEIGHT, getEdgeThreatLevel, getNodeColor } from './graphLayout';

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = CANVAS_HEIGHT / 2;

interface GraphSceneProps {
  svgRef: React.RefObject<SVGSVGElement>;
  nodes: Array<Node>;
  edges: Array<Edge>;
  hoveredEdge: Edge | null;
  hoveredNode: Node | null;
  selectedNode: Node | null;
  pan: { x: number; y: number };
  zoom: number;
  onHoverEdge: (edge: Edge | null) => void;
  onHoverNode: (node: Node | null) => void;
  onNodePointerDown: (e: React.PointerEvent, nodeId: string) => void;
}

/** The SVG canvas: radar rings, edges and draggable nodes. */
export function GraphScene({
  svgRef, nodes, edges, hoveredEdge, hoveredNode, selectedNode, pan, zoom,
  onHoverEdge, onHoverNode, onNodePointerDown,
}: GraphSceneProps) {
  return (
    <svg
      ref={svgRef}
      width="100%"
      height="100%"
      viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
      style={{
        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        transformOrigin: 'center center',
        overflow: 'visible',
        pointerEvents: 'auto',
      }}
    >
      <defs>
        <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6f675c" stopOpacity="0.12" />
          <stop offset="60%" stopColor="#5e554a" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#6f675c" stopOpacity="0" />
        </radialGradient>

        <filter id="threatGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="targetAura" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Radar Circles */}
      <circle cx={CENTER_X} cy={CENTER_Y} r={75} fill="none" stroke="#2b2620" strokeWidth="1" strokeDasharray="3 3" />
      <circle cx={CENTER_X} cy={CENTER_Y} r={155} fill="none" stroke="#2b2620" strokeWidth="1" strokeDasharray="4 4" />
      <circle cx={CENTER_X} cy={CENTER_Y} r={230} fill="none" stroke="#1f1b16" strokeWidth="1" />
      <circle cx={CENTER_X} cy={CENTER_Y} r={155} fill="url(#radarGlow)" />

      {/* Crosshair Center Lines */}
      <line x1={CENTER_X - 260} y1={CENTER_Y} x2={CENTER_X + 260} y2={CENTER_Y} stroke="#2b2620" strokeWidth="0.8" opacity="0.3" />
      <line x1={CENTER_X} y1={CENTER_Y - 190} x2={CENTER_X} y2={CENTER_Y + 190} stroke="#2b2620" strokeWidth="0.8" opacity="0.3" />

      {/* Render Graph Edges */}
      {edges.map((edge, idx) => {
        const sourceNode = nodes.find((n) => n.id === edge.source);
        const targetNode = nodes.find((n) => n.id === edge.target);

        if (!sourceNode || !targetNode) { return null; }

        const isHovered = hoveredEdge === edge;
        const isHighlighted =
          (hoveredNode && (hoveredNode.id === edge.source || hoveredNode.id === edge.target)) ||
          (selectedNode && (selectedNode.id === edge.source || selectedNode.id === edge.target));

        const threatLevel = getEdgeThreatLevel(edge);
        const isCIB = threatLevel === 'CRITICAL';
        const isOrganic = threatLevel === 'ORGANIC';

        let strokeColor = '#3d362e';
        if (isHovered) {
          strokeColor = isOrganic ? '#5fbf8a' : isCIB ? '#f43f5e' : '#e0a640';
        } else if (isHighlighted) {
          strokeColor = isOrganic ? '#1f7a45' : isCIB ? '#b4232a' : '#9a5b06';
        } else if (isCIB) {
          strokeColor = 'rgba(180,35,42, 0.45)';
        } else if (isOrganic) {
          strokeColor = 'rgba(52, 211, 153, 0.25)';
        }

        return (
          <g key={`edge-${idx}`}>
            <line
              x1={sourceNode.x}
              y1={sourceNode.y}
              x2={targetNode.x}
              y2={targetNode.y}
              stroke={strokeColor}
              strokeWidth={isHovered ? 3.5 : isHighlighted ? 2.5 : isCIB ? 1.6 : 1.2}
              strokeDasharray={isCIB ? '4 3' : undefined}
              opacity={isHovered || isHighlighted ? 1 : 0.7}
              onMouseEnter={() => onHoverEdge(edge)}
              onMouseLeave={() => onHoverEdge(null)}
              style={{ cursor: 'pointer', transition: 'stroke 0.2s, stroke-width 0.2s' }}
            />
          </g>
        );
      })}

      {/* Render Graph Nodes — Every node is draggable */}
      {nodes.map((node) => {
        const isTarget = node.type === 'target';
        const radius = isTarget ? 16 : 10 + (node.centrality * 10);
        const color = getNodeColor(node.risk_score, node.type);
        const isHovered = hoveredNode?.id === node.id;
        const isSelected = selectedNode?.id === node.id;
        const isHighRisk = node.risk_score > 70;

        return (
          <g
            key={`node-${node.id}`}
            onPointerDown={(e) => onNodePointerDown(e, node.id)}
            onMouseEnter={() => onHoverNode(node)}
            onMouseLeave={() => onHoverNode(null)}
            style={{ cursor: 'grab' }}
          >
            {/* Outer animated halo for target node */}
            {isTarget && (
              <circle
                cx={node.x}
                cy={node.y}
                r={radius + 9}
                fill="none"
                stroke="#6f675c"
                strokeWidth="1.5"
                opacity="0.5"
                strokeDasharray="4 3"
                style={{ animation: 'spin 12s linear infinite' }}
              />
            )}

            {/* Threat pulse halo for high-risk bot nodes */}
            {isHighRisk && !isTarget && (
              <circle
                cx={node.x}
                cy={node.y}
                r={radius + 6}
                fill="none"
                stroke="#b4232a"
                strokeWidth="1.2"
                opacity="0.6"
              />
            )}

            {/* Primary Node Circle */}
            <circle
              cx={node.x}
              cy={node.y}
              r={radius}
              fill={color}
              stroke={isSelected ? '#ffffff' : isHovered ? '#fdfbf7' : '#1f1b16'}
              strokeWidth={isSelected ? 3 : isHovered ? 2.5 : 2}
              filter={isTarget ? 'url(#targetAura)' : isHighRisk ? 'url(#threatGlow)' : undefined}
            />

            {/* Node Pill Label Backdrop */}
            <rect
              x={node.x - (node.label.length * 3.3 + 9)}
              y={node.y + radius + 4}
              width={node.label.length * 6.6 + 18}
              height={16}
              rx={4}
              fill="rgba(31,27,22, 0.9)"
              stroke={isTarget ? '#6f675c' : isHighRisk ? '#b4232a' : '#3d362e'}
              strokeWidth={isTarget || isSelected ? '1' : '0.7'}
            />

            {/* Node Label Text */}
            <text
              x={node.x}
              y={node.y + radius + 16}
              textAnchor="middle"
              fill="#fdfbf7"
              fontSize="8.5px"
              fontFamily="ui-monospace, monospace"
              fontWeight={isTarget ? '700' : '500'}
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
