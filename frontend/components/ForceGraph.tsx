"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { GraphData, GraphNode } from "@/lib/types";
import { NODE_COLORS } from "./graphColors";
import styles from "./panels.module.css";

interface Props {
  data: GraphData;
  onOpenPasal: (nomor: string) => void;
}

const LINK_COLORS: Record<string, string> = {
  MERUJUK_KE: "#0078c1",
  BAGIAN_DARI: "#a5b7c5",
  MENGATUR: "#ffa200",
};

function colorOf(node: GraphNode): string {
  if (node.type === "Pasal") return node.requested ? NODE_COLORS.requested : NODE_COLORS.Pasal;
  return NODE_COLORS[node.type];
}

export default function ForceGraph({ data, onOpenPasal }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // The library mutates nodes and links (adds x/y, swaps ids for objects), so give it copies.
  const graph = useMemo(
    () => ({ nodes: data.nodes.map((n) => ({ ...n })), links: data.links.map((l) => ({ ...l })) }),
    [data],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className={styles.graphCanvas}>
      {size.width > 0 && (
        <ForceGraph2D
          graphData={graph}
          width={size.width}
          height={size.height}
          backgroundColor="#f4f7fa"
          nodeLabel={(n) => {
            const node = n as GraphNode;
            return node.judul ? `${node.label}: ${node.judul}` : node.label;
          }}
          linkColor={(l) => LINK_COLORS[(l as { type: string }).type] ?? "#a5b7c5"}
          linkWidth={(l) => ((l as { type: string }).type === "MERUJUK_KE" ? 2 : 1)}
          linkDirectionalArrowLength={5}
          linkDirectionalArrowRelPos={1}
          cooldownTicks={120}
          onNodeClick={(n) => {
            const node = n as GraphNode;
            if (node.type === "Pasal" && node.nomor) onOpenPasal(node.nomor);
          }}
          nodeCanvasObject={(n, ctx, scale) => {
            const node = n as GraphNode & { x: number; y: number };
            const radius = node.type === "Pasal" && node.requested ? 9 : node.type === "Bab" ? 7 : 6;
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
            ctx.fillStyle = colorOf(node);
            ctx.fill();
            if (node.requested) {
              ctx.lineWidth = 2.5;
              ctx.strokeStyle = "#ffffff";
              ctx.stroke();
            }
            const fontSize = Math.max(11 / scale, 3);
            ctx.font = `${node.requested ? 700 : 500} ${fontSize}px "Work Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = "#233d80";
            ctx.fillText(node.label, node.x, node.y + radius + 2);
          }}
          nodePointerAreaPaint={(n, color, ctx) => {
            const node = n as GraphNode & { x: number; y: number };
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(node.x, node.y, 11, 0, 2 * Math.PI);
            ctx.fill();
          }}
        />
      )}
    </div>
  );
}
