import React from "react";
import {AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {BG, CORAL, FONT, PipFace} from "./Clasp";
import {Ambient, Bloom} from "./Ambient";

// 8s at 30fps. The clip starts and ends on an empty stage: the parts fly
// back out over the last second, so the seam is clean.
const DUR = 240;
const S = 1.7; // device scale in the frame
const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

type Pose = {x: number; y: number; z: number; rx: number; ry: number; rz: number};

const outEase = (f: number) =>
  interpolate(f, [206, 236], [0, 1], {...clamp, easing: Easing.inOut(Easing.cubic)});

// Every part flies from its own pose (in body px / degrees) into place.
const Part: React.FC<{
  delay: number;
  from: Pose;
  z: number;
  children: React.ReactNode;
}> = ({delay, from, z, children}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame: Math.max(0, f - delay), fps, config: {damping: 26, stiffness: 80}});
  const out = outEase(f);
  const p = s * (1 - out);
  const q = 1 - p;
  const alpha = Math.min(1, s * 4) * (1 - out);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 660,
        height: 300,
        transformStyle: "preserve-3d",
        transform: `translate3d(${from.x * q}px, ${from.y * q}px, ${z + from.z * q}px) rotateX(${from.rx * q}deg) rotateY(${from.ry * q}deg) rotateZ(${from.rz * q}deg)`,
        opacity: alpha,
      }}
    >
      {children}
    </div>
  );
};

// PCB traces: deterministic orthogonal runs, drawn in during the PCB's flight.
const TRACES = Array.from({length: 24}, (_, i) => {
  const x0 = 24 + random("t0" + i) * 520;
  const y0 = 22 + random("t1" + i) * 184;
  const xm = Math.min(556, Math.max(12, x0 + (random("t2" + i) - 0.5) * 220));
  const y1 = Math.min(216, Math.max(12, y0 + (random("t3" + i) - 0.5) * 150));
  const x1 = Math.min(556, Math.max(12, xm + (random("t4" + i) - 0.5) * 120));
  return {d: `M${x0.toFixed(1)} ${y0.toFixed(1)} H${xm.toFixed(1)} V${y1.toFixed(1)} H${x1.toFixed(1)}`, x0, y0};
});

export const Assemble: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const ph = (2 * Math.PI * f) / DUR;

  // Snap pulse: bloom swells and a coral sweep crosses the glass.
  const boost = interpolate(f, [66, 82, 100], [0, 1, 0], clamp);
  const sweepX = interpolate(f, [64, 100], [-14, 114], clamp);
  const sweepA = interpolate(f, [64, 78, 100], [0, 0.9, 0], clamp);

  // Screen boots, Blip opens its eyes and smiles.
  const boot = interpolate(f, [84, 100], [0, 1], clamp);
  const scanY = interpolate(f, [84, 100], [-6, 262], clamp);
  const scanA = interpolate(f, [84, 92, 100], [0, 0.9, 0], clamp);
  const open = interpolate(f, [96, 120], [0.06, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const smile = interpolate(f, [116, 148], [0.1, 1], {...clamp, easing: Easing.out(Easing.cubic)});

  // Ring swings in last, then a damped pendulum.
  const ringS = spring({frame: Math.max(0, f - 132), fps, config: {damping: 12, stiffness: 120}});
  const ringOut = outEase(f);
  const ringDrop = (1 - ringS) * -300;
  const ringA = Math.min(1, ringS * 3) * (1 - ringOut);
  const tSwing = Math.max(0, f - 170);
  const swing = 24 * Math.exp(-tSwing / 22) * Math.sin((2 * Math.PI * tSwing) / 46);

  const tiltY = -14 + 6 * Math.sin(ph);
  const tiltX = 4 + 2 * Math.sin(ph);
  const floatY = 6 * Math.sin(ph);

  return (
    <AbsoluteFill style={{background: BG, overflow: "hidden", fontFamily: FONT}}>
      <Bloom loop={DUR} boost={boost} />
      <Ambient loop={DUR} />

      <div style={{position: "absolute", left: "50%", top: "50%", width: 0, height: 0, perspective: 2600}}>
        <div
          style={{
            position: "absolute",
            left: -330,
            top: -150,
            width: 660,
            height: 300,
            transformStyle: "preserve-3d",
            transform: `translateY(${floatY}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${S})`,
          }}
        >
          {/* back shell */}
          <Part delay={0} z={-36} from={{x: -900, y: -420, z: -700, rx: 60, ry: -70, rz: -25}}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: 70,
                background: "linear-gradient(160deg, #2c2c31 0%, #151517 60%, #0f0f11 100%)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 0 rgba(0,0,0,0.4)",
              }}
            />
            {[
              [26, 26],
              [612, 26],
              [26, 246],
              [612, 246],
            ].map(([x, y], i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: x - 6,
                  top: y - 6,
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "#0a0a0b",
                  boxShadow: "inset 0 1px 1px rgba(255,255,255,0.12)",
                }}
              />
            ))}
          </Part>

          {/* battery */}
          <Part delay={7} z={-18} from={{x: 820, y: 360, z: -450, rx: -50, ry: 80, rz: 30}}>
            <div
              style={{
                position: "absolute",
                left: 70,
                top: 104,
                width: 520,
                height: 92,
                borderRadius: 18,
                background: "linear-gradient(90deg, #2a2a2f, #1b1b1f)",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
              }}
            />
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: 70 + (520 / 5) * i,
                  top: 116,
                  width: 1,
                  height: 68,
                  background: "rgba(255,255,255,0.08)",
                }}
              />
            ))}
          </Part>

          {/* PCB with trace lines */}
          <Part delay={13} z={-2} from={{x: 0, y: 760, z: 300, rx: 75, ry: 0, rz: 14}}>
            <div
              style={{
                position: "absolute",
                left: 46,
                top: 36,
                width: 568,
                height: 228,
                borderRadius: 22,
                background: "#10231b",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
              }}
            />
            <svg
              style={{position: "absolute", left: 46, top: 36}}
              width={568}
              height={228}
              viewBox="0 0 568 228"
            >
              {TRACES.map((t, i) => {
                const draw = interpolate(f, [34 + (i % 8), 56 + (i % 8)], [0, 1], clamp);
                return (
                  <g key={i}>
                    <path
                      d={t.d}
                      pathLength={1}
                      fill="none"
                      stroke={i % 3 === 0 ? CORAL : "#4f8a72"}
                      strokeOpacity={i % 3 === 0 ? 0.7 : 0.6}
                      strokeWidth={1.6}
                      strokeDasharray="1 1"
                      strokeDashoffset={1 - draw}
                    />
                    <circle cx={t.x0} cy={t.y0} r={2.6} fill="#d7e8df" opacity={draw} />
                  </g>
                );
              })}
              <rect x={300} y={70} width={62} height={38} rx={4} fill="none" stroke="#6b7f76" strokeWidth={1.4} />
              <rect x={120} y={140} width={46} height={30} rx={4} fill="none" stroke="#6b7f76" strokeWidth={1.4} />
            </svg>
          </Part>

          {/* screen */}
          <Part delay={20} z={14} from={{x: -760, y: 420, z: 520, rx: -60, ry: 60, rz: -18}}>
            <div
              style={{
                position: "absolute",
                left: 22,
                top: 22,
                width: 616,
                height: 256,
                borderRadius: 50,
                background: "#0d0d0f",
                overflow: "hidden",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: 250,
                  height: 167,
                  transform: "translate(-50%, -50%)",
                }}
              >
                <PipFace open={open} smile={smile} />
              </div>
              <div style={{position: "absolute", inset: 0, background: "#000", opacity: 1 - boot}} />
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: scanY,
                  height: 3,
                  background: CORAL,
                  opacity: scanA,
                }}
              />
            </div>
          </Part>

          {/* glass + bezel */}
          <Part delay={27} z={34} from={{x: 900, y: -480, z: 820, rx: 70, ry: -40, rz: 22}}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: 70,
                border: "22px solid #111113",
                boxSizing: "border-box",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 22,
                top: 22,
                width: 616,
                height: 256,
                borderRadius: 50,
                background: "linear-gradient(115deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 38%)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: 70,
                background: `linear-gradient(90deg, transparent ${sweepX - 14}%, rgba(255,107,87,0.5) ${sweepX}%, transparent ${sweepX + 14}%)`,
                opacity: sweepA,
              }}
            />
          </Part>

          {/* ring on a damped pendulum, pivot at the top of the body */}
          <div
            style={{
              position: "absolute",
              left: 330,
              top: -70,
              width: 0,
              height: 0,
              opacity: ringA,
              transform: `translateY(${ringDrop}px) rotateZ(${swing}deg)`,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: -4,
                top: -44,
                width: 8,
                height: 46,
                borderRadius: 4,
                background: "#8e8e93",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: -24,
                top: 0,
                width: 48,
                height: 48,
                boxSizing: "border-box",
                borderRadius: "50%",
                border: "7px solid #8e8e93",
              }}
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
