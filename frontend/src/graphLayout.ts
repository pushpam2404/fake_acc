export interface Node {
  id: string;
  label: string;
  type: string;
  role?: string;
  risk_score: number;
  centrality: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
}

export interface Edge {
  source: string;
  target: string;
  reason: string;
}

export interface GraphData {
  nodes: Array<Node>;
  edges: Array<Edge>;
  density?: number;
  clique_count?: number;
}

export const CANVAS_WIDTH = 720;
export const CANVAS_HEIGHT = 460;
const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = CANVAS_HEIGHT / 2;

/** Place the target in the middle, orbit the rest around it, then relax overlaps and edge springs. */
export function layoutNodes(data: GraphData): Array<Node> {
  const rawNodes = [...data.nodes];
  const targetIdx = rawNodes.findIndex((n) => n.type === 'target');
  const otherNodes = rawNodes.filter((_, idx) => idx !== targetIdx);

  const initializedNodes: Array<Node> = [];

  // Target node at center
  if (targetIdx !== -1) {
    initializedNodes.push({
      ...rawNodes[targetIdx],
      x: CENTER_X,
      y: CENTER_Y,
      vx: 0,
      vy: 0,
    });
  }

  // Distribute other nodes in an aesthetic orbit
  const numOthers = otherNodes.length;
  const baseRadius = 145;

  otherNodes.forEach((node, i) => {
    const angle = (i / numOthers) * 2 * Math.PI - Math.PI / 2;
    const radialOffset = (i % 2 === 0 ? 25 : -25) + (node.centrality || 0) * 30;
    const r = baseRadius + radialOffset;

    initializedNodes.push({
      ...node,
      x: CENTER_X + Math.cos(angle) * r,
      y: CENTER_Y + Math.sin(angle) * r,
      vx: 0,
      vy: 0,
    });
  });

  // Run initial physics relaxation
  for (let iter = 0; iter < 70; iter++) {
    for (let i = 0; i < initializedNodes.length; i++) {
      for (let j = i + 1; j < initializedNodes.length; j++) {
        const n1 = initializedNodes[i];
        const n2 = initializedNodes[j];
        const dx = n1.x - n2.x;
        const dy = n1.y - n2.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1.0;
        const minDist = 100;

        if (dist < minDist) {
          const overlap = (minDist - dist) / dist;
          const fx = dx * overlap * 0.45;
          const fy = dy * overlap * 0.45;

          if (n1.type !== 'target') {
            n1.x += fx;
            n1.y += fy;
          }
          if (n2.type !== 'target') {
            n2.x -= fx;
            n2.y -= fy;
          }
        }
      }
    }

    data.edges.forEach((edge) => {
      const s = initializedNodes.find((n) => n.id === edge.source);
      const t = initializedNodes.find((n) => n.id === edge.target);
      if (s && t) {
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1.0;
        const desiredDist = 135;
        const spring = (dist - desiredDist) * 0.04;

        const fx = (dx / dist) * spring;
        const fy = (dy / dist) * spring;

        if (s.type !== 'target') {
          s.x += fx;
          s.y += fy;
        }
        if (t.type !== 'target') {
          t.x -= fx;
          t.y -= fy;
        }
      }
    });

    initializedNodes.forEach((node) => {
      node.x = Math.max(50, Math.min(CANVAS_WIDTH - 50, node.x));
      node.y = Math.max(45, Math.min(CANVAS_HEIGHT - 45, node.y));
    });
  }

  return initializedNodes;
}

/** One auto-arrange tick: push overlapping nodes apart and pull linked ones toward a rest length. */
export function relaxStep(prev: Array<Node>, edges: Array<Edge>, draggingId: string | null): Array<Node> {
  const next = prev.map((n) => ({ ...n }));

  for (let i = 0; i < next.length; i++) {
    for (let j = i + 1; j < next.length; j++) {
      const n1 = next[i];
      const n2 = next[j];
      const dx = n1.x - n2.x;
      const dy = n1.y - n2.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1.0;
      const minDist = 110;

      if (dist < minDist) {
        const overlap = (minDist - dist) / dist;
        const fx = dx * overlap * 0.25;
        const fy = dy * overlap * 0.25;

        if (n1.id !== draggingId) {
          n1.x = Math.max(45, Math.min(CANVAS_WIDTH - 45, n1.x + fx));
          n1.y = Math.max(45, Math.min(CANVAS_HEIGHT - 45, n1.y + fy));
        }
        if (n2.id !== draggingId) {
          n2.x = Math.max(45, Math.min(CANVAS_WIDTH - 45, n2.x - fx));
          n2.y = Math.max(45, Math.min(CANVAS_HEIGHT - 45, n2.y - fy));
        }
      }
    }
  }

  edges.forEach((edge) => {
    const s = next.find((n) => n.id === edge.source);
    const t = next.find((n) => n.id === edge.target);
    if (s && t) {
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1.0;
      const desiredDist = 130;
      const spring = (dist - desiredDist) * 0.025;

      const fx = (dx / dist) * spring;
      const fy = (dy / dist) * spring;

      if (s.id !== draggingId) {
        s.x = Math.max(45, Math.min(CANVAS_WIDTH - 45, s.x + fx));
        s.y = Math.max(45, Math.min(CANVAS_HEIGHT - 45, s.y + fy));
      }
      if (t.id !== draggingId) {
        t.x = Math.max(45, Math.min(CANVAS_WIDTH - 45, t.x - fx));
        t.y = Math.max(45, Math.min(CANVAS_HEIGHT - 45, t.y - fy));
      }
    }
  });

  return next;
}

export const getNodeColor = (risk: number, type: string) => {
  if (type === 'target') { return '#6f675c'; } // Violet for target subject
  if (risk > 70) { return '#b4232a'; } // Crimson Red for confirmed bots
  if (risk >= 30) { return '#9a5b06'; } // Amber for suspicious nodes
  return '#1f7a45'; // Emerald Green for genuine humans
};

export const getEdgeThreatLevel = (edge: Edge): 'CRITICAL' | 'SUSPICIOUS' | 'ORGANIC' => {
  const reason = edge.reason.toLowerCase();
  if (reason.includes('subnet') || reason.includes('honeypot') || reason.includes('fingerprint') || reason.includes('botnet') || reason.includes('retweet ring')) {
    return 'CRITICAL';
  }
  if (reason.includes('high-frequency') || reason.includes('anomaly') || reason.includes('engagement circle') || reason.includes('promoter')) {
    return 'SUSPICIOUS';
  }
  return 'ORGANIC';
};
