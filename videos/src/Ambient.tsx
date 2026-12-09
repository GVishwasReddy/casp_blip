import React from "react";
import {AbsoluteFill, random, useCurrentFrame} from "remotion";

// Shared backdrop: a breathing coral bloom and drifting dust motes.
// Everything is periodic over `loop` frames so the clip seams cleanly.

const MOTES = Array.from({length: 46}, (_, i) => ({
  x: random("mx" + i) * 1920,
  y: random("my" + i) * 1080,
  size: 2 + random("ms" + i) * 4,
  depth: random("md" + i),
  k: 1 + Math.floor(random("mk" + i) * 2),
  phase: random("mp" + i) * Math.PI * 2,
}));

export const Bloom: React.FC<{loop: number; boost?: number}> = ({loop, boost = 0}) => {
  const f = useCurrentFrame();
  const ph = (2 * Math.PI * f) / loop;
  const a = 0.2 + 0.05 * Math.sin(ph) + boost * 0.28;
  const s = 1 + 0.035 * Math.sin(ph) + boost * 0.08;
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1500,
          height: 900,
          transform: `translate(-50%, -50%) scale(${s})`,
          background: `radial-gradient(closest-side, rgba(255,107,87,${a}), rgba(255,107,87,0))`,
        }}
      />
    </AbsoluteFill>
  );
};

export const Ambient: React.FC<{loop: number}> = ({loop}) => {
  const f = useCurrentFrame();
  const ph = (2 * Math.PI * f) / loop;
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      {MOTES.map((m, i) => {
        const x = m.x + 46 * (0.5 + 0.5 * m.depth) * Math.sin(ph * m.k + m.phase);
        const y = m.y + 34 * Math.cos(ph * m.k + m.phase * 0.7);
        const blur = m.depth * 2.4;
        const op = 0.2 + 0.45 * (1 - m.depth);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - m.size / 2,
              top: y - m.size / 2,
              width: m.size,
              height: m.size,
              borderRadius: "50%",
              background: "#f5f5f7",
              opacity: op,
              filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : undefined,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
