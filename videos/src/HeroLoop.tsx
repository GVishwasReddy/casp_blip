import React from "react";
import {AbsoluteFill, interpolate, useCurrentFrame} from "remotion";
import {BG, ClaspDevice, PipFace} from "./Clasp";

// 6s at 30fps. Every motion is periodic over the duration (or a bell that
// is zero at both ends), so the last frame flows back into the first.
const T = 180;

export const HeroLoop: React.FC = () => {
  const frame = useCurrentFrame();
  const phase = (2 * Math.PI * frame) / T;

  const ry = 12 * Math.sin(phase);
  const rx = 3 * Math.sin(2 * phase);
  const float = -14 * Math.sin(phase);
  const smile = 0.5 + 0.5 * Math.sin(phase);
  const blink = interpolate(frame, [96, 100, 104], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const glow = Math.pow(Math.sin((Math.PI * frame) / T), 2) * 0.45;

  return (
    <AbsoluteFill style={{background: BG, overflow: "hidden"}}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1400,
          height: 900,
          transform: "translate(-50%, -50%)",
          background: `radial-gradient(closest-side, rgba(255,107,87,${glow}), rgba(255,107,87,0))`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 0,
          height: 0,
          perspective: 1800,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: -330,
            top: -150,
            transformStyle: "preserve-3d",
            transform: `translateY(${float}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.9)`,
          }}
        >
          <ClaspDevice face={<PipFace open={1 - blink} smile={smile} />} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
