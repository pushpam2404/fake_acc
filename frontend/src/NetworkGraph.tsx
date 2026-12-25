import React, { useEffect, useState, useRef, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Cpu, Play, Move } from 'lucide-react';
import type { Edge, GraphData, Node} from './graphLayout';
import { CANVAS_WIDTH, CANVAS_HEIGHT, layoutNodes, relaxStep } from './graphLayout';
import { GraphScene } from './GraphScene';
import { EdgeTooltip, GraphLegend, NodeTooltip } from './GraphOverlays';

interface NetworkGraphProps {
  data: GraphData;
  /** The scanned account's form, for drawing the target node. */
  targetRadii?: Array<number> | null;
}

export function NetworkGraph({ data }: NetworkGraphProps) {
  const [nodes, setNodes] = useState<Array<Node>>([]);
  const [hoveredEdge, setHoveredEdge] = useState<Edge | null>(null);
  const [hoveredNode, setHoveredNode] = useState<Node | null>(null);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingNodeRef = useRef<string | null>(null);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const width = CANVAS_WIDTH;
  const height = CANVAS_HEIGHT;
  const centerX = width / 2;
  const centerY = height / 2;

  // Exact screen-to-SVG viewBox coordinate transformation
  const getSvgCoordinates = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current) { return { x: centerX, y: centerY }; }
    const pt = svgRef.current.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) { return { x: centerX, y: centerY }; }
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }, [centerX, centerY]);

  // Initialize node constellation
  // Initialize node constellation
  const initializeGraph = useCallback(() => {
    if (!data || !data.nodes || !data.nodes.length) { return; }

    setNodes(layoutNodes(data));
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, [data]);

  useEffect(() => {
    initializeGraph();
  }, [initializeGraph]);

  // Smooth auto-arrange relaxation tick
  const runPhysicsTick = useCallback(() => {
    setNodes((prev) => relaxStep(prev, data.edges, draggingNodeRef.current));
  }, [data.edges]);

  const handleAutoArrange = () => {
    setIsSimulating(true);
    let count = 0;
    const interval = setInterval(() => {
      runPhysicsTick();
      count++;
      if (count > 25) {
        clearInterval(interval);
        setIsSimulating(false);
      }
    }, 25);
  };

  // Node Drag Handler (Uses exact SVG matrix transform for 1:1 tracking)
  const handlePointerDownNode = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    e.preventDefault();
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) { return; }

    draggingNodeRef.current = nodeId;
    const svgCoords = getSvgCoordinates(e.clientX, e.clientY);
    dragOffsetRef.current = {
      x: svgCoords.x - node.x,
      y: svgCoords.y - node.y,
    };
    setSelectedNode(node);

    // Capture pointer events on the window for smooth dragging outside element bounds
    const handleWindowPointerMove = (ev: PointerEvent) => {
      if (!draggingNodeRef.current) { return; }
      const coords = getSvgCoordinates(ev.clientX, ev.clientY);
      const newX = coords.x - dragOffsetRef.current.x;
      const newY = coords.y - dragOffsetRef.current.y;

      setNodes((prev) =>
        prev.map((n) =>
          n.id === draggingNodeRef.current
            ? {
                ...n,
                x: Math.max(25, Math.min(width - 25, newX)),
                y: Math.max(25, Math.min(height - 25, newY)),
              }
            : n
        )
      );
    };

    const handleWindowPointerUp = () => {
      draggingNodeRef.current = null;
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
  };

  // Background Pan Handler
  const handlePointerDownCanvas = (e: React.PointerEvent) => {
    if (draggingNodeRef.current) { return; }
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX - pan.x,
      y: e.clientY - pan.y,
    };
    setSelectedNode(null);

    const handleWindowPanMove = (ev: PointerEvent) => {
      setPan({
        x: ev.clientX - panStartRef.current.x,
        y: ev.clientY - panStartRef.current.y,
      });
    };

    const handleWindowPanUp = () => {
      setIsPanning(false);
      window.removeEventListener('pointermove', handleWindowPanMove);
      window.removeEventListener('pointerup', handleWindowPanUp);
      window.removeEventListener('pointercancel', handleWindowPanUp);
    };

    window.addEventListener('pointermove', handleWindowPanMove);
    window.addEventListener('pointerup', handleWindowPanUp);
    window.addEventListener('pointercancel', handleWindowPanUp);
  };

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.min(1.8, Math.max(0.6, z + delta)));
  };

  const tooltipNode = hoveredNode || selectedNode;

  return (
    <div
      className="network-graph-container"
      style={{
        margin: '1.25rem 0',
        padding: '1.1rem',
        border: '1px solid var(--border-default)',
        borderRadius: '8px',
        background: 'var(--bg-card)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
      }}
    >
      {/* Header Info */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.85rem',
          flexWrap: 'wrap',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Cpu size={16} color="#6f675c" />
          <h4
            style={{
              margin: 0,
              fontSize: '0.85rem',
              color: 'var(--text-primary)',
              fontWeight: 600,
            }}
          >
            Coordinated Threat Network Topology
          </h4>
        </div>

        {/* Metrics Badges & Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              gap: '0.5rem',
              fontSize: '0.72rem',
              color: 'var(--text-secondary)',
              background: 'rgba(31,27,22, 0.04)',
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-default)',
            }}
          >
            <div>
              Density: <span className="mono" style={{ fontWeight: 600 }}>{data.density ?? 0.0}</span>
            </div>
            <div>•</div>
            <div>
              Cliques: <span className="mono" style={{ fontWeight: 600 }}>{data.clique_count ?? 1}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              type="button"
              onClick={handleAutoArrange}
              disabled={isSimulating}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '4px',
                padding: '3px 7px',
                fontSize: '0.72rem',
                color: 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                cursor: 'pointer',
              }}
              title="Auto-arrange network layout"
            >
              <Play size={10} color="#6f675c" /> Auto-Arrange
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '4px',
                padding: '3px 6px',
                cursor: 'pointer',
              }}
              title="Zoom in"
            >
              <ZoomIn size={12} />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '4px',
                padding: '3px 6px',
                cursor: 'pointer',
              }}
              title="Zoom out"
            >
              <ZoomOut size={12} />
            </button>
            <button
              type="button"
              onClick={initializeGraph}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-default)',
                borderRadius: '4px',
                padding: '3px 6px',
                cursor: 'pointer',
              }}
              title="Reset layout"
            >
              <RotateCcw size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Cyber Canvas */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: `${height}px`,
          background: 'radial-gradient(ellipse at center, #1f1b16 0%, #080d1a 100%)',
          borderRadius: '8px',
          overflow: 'hidden',
          border: '1px solid #2b2620',
          cursor: isPanning ? 'grabbing' : 'grab',
          userSelect: 'none',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDownCanvas}
        onWheel={handleWheel}
      >
        <GraphScene
          svgRef={svgRef}
          nodes={nodes}
          edges={data.edges}
          hoveredEdge={hoveredEdge}
          hoveredNode={hoveredNode}
          selectedNode={selectedNode}
          pan={pan}
          zoom={zoom}
          onHoverEdge={setHoveredEdge}
          onHoverNode={setHoveredNode}
          onNodePointerDown={handlePointerDownNode}
        />

        {/* Hover/Selected Edge Tooltip Card — Positioned neatly at top-left so it never covers bottom nodes */}
        {hoveredEdge && !hoveredNode && <EdgeTooltip edge={hoveredEdge} />}

        {/* Hover / Selected Node Tooltip Card */}
        {tooltipNode && <NodeTooltip n={tooltipNode} />}


        {/* Interaction Hint */}
        <div
          style={{
            position: 'absolute',
            bottom: '8px',
            right: '10px',
            fontSize: '0.65rem',
            color: '#6f675c',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <Move size={10} /> Drag any node to reposition • Drag canvas to pan
        </div>
      </div>

      <GraphLegend />
    </div>
  );
}
