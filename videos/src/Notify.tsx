import React from "react";
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {BG, CORAL, ClaspDevice, FONT, PipFace} from "./Clasp";
import {Ambient, Bloom} from "./Ambient";

// 7s at 30fps. Starts and ends calm: the banner slides out before the seam.
const DUR = 210;
const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

const PHONE = {left: 290, top: 170, width: 360, height: 740};
const DEV = {x: 1330, y: 540, scale: 1.25};
const LINE = "M652 540 L912 540";

// Expanding Bluetooth pulse rings from a point, staggered.
const Rings: React.FC<{start: number; x: number; y: number}> = ({start, x, y}) => {
  const f = useCurrentFrame();
  return (
    <>
      {[0, 1, 2].map((k) => {
        const t = f - start - k * 11;
        if (t < 0 || t > 34) return null;
        const e = 1 - Math.pow(1 - t / 34, 3);
        return (
          <circle
            key={k}
            cx={x}
            cy={y}
            r={6 + 46 * e}
            fill="none"
            stroke={CORAL}
            strokeWidth={1.5}
            opacity={(1 - t / 34) * 0.8}
          />
        );
      })}
    </>
  );
};

export const Notify: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Banner slides in from above, then out before the loop point.
  const inS = spring({frame: Math.max(0, f - 18), fps, config: {damping: 26, stiffness: 80}});
  const outE = interpolate(f, [172, 196], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const bannerY = -(1 - inS) * 120 - outE * 120;
  const bannerA = Math.min(1, inS * 3) * (1 - outE);

  // Coral pulse travels phone -> Clasp.
  const head = interpolate(f, [44, 84], [0, 1.25], {...clamp, easing: Easing.inOut(Easing.cubic)});

  // Alert: Blip goes wide-eyed with a ping dot, the device wiggles, then settles.
  const alert = interpolate(f, [80, 92, 150, 168], [0, 1, 1, 0], clamp);
  const tw = f - 84;
  const wiggle = tw > 0 && tw < 60 ? 7 * Math.exp(-tw / 14) * Math.sin((2 * Math.PI * tw) / 11) : 0;
  const pingT = (f % 30) / 30;

  const face = {
    wide: 1 + 0.35 * alert,
    o: alert > 0.5,
    smile: 0.6 * (1 - alert),
  };

  return (
    <AbsoluteFill style={{background: BG, overflow: "hidden", fontFamily: FONT}}>
      <Bloom loop={DUR} boost={alert * 0.6} />
      <Ambient loop={DUR} />

      {/* phone silhouette */}
      <div
        style={{
          position: "absolute",
          left: PHONE.left,
          top: PHONE.top,
          width: PHONE.width,
          height: PHONE.height,
          boxSizing: "border-box",
          borderRadius: 56,
          background: "#111113",
          border: "1.5px solid #2e2e33",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 12,
            top: 12,
            right: 12,
            bottom: 12,
            borderRadius: 46,
            background: "#000",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: 14,
              width: 104,
              height: 28,
              marginLeft: -52,
              borderRadius: 20,
              background: "#111113",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 120,
              textAlign: "center",
              fontSize: 76,
              fontWeight: 300,
              letterSpacing: -2,
              color: "#f5f5f7",
              opacity: 0.92,
            }}
          >
            8:42
          </div>
          <div
            style={{
              position: "absolute",
              left: 14,
              right: 14,
              top: 26,
              height: 88,
              boxSizing: "border-box",
              borderRadius: 24,
              background: "rgba(44,44,48,0.94)",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "0 16px",
              transform: `translateY(${bannerY}px)`,
              opacity: bannerA,
            }}
          >
            <div
              style={{
                flex: "0 0 44px",
                height: 44,
                borderRadius: "50%",
                background: CORAL,
                color: "#1d1d1f",
                fontWeight: 700,
                fontSize: 22,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              M
            </div>
            <div
              style={{
                color: "#f5f5f7",
                fontSize: 22,
                fontWeight: 600,
                whiteSpace: "nowrap",
                letterSpacing: -0.2,
              }}
            >
              Mom: are you home?
            </div>
          </div>
        </div>
      </div>

      {/* Bluetooth track and travelling pulse */}
      <svg
        style={{position: "absolute", left: 0, top: 0}}
        width={1920}
        height={1080}
        viewBox="0 0 1920 1080"
      >
        <path d={LINE} pathLength={1} fill="none" stroke="rgba(255,107,87,0.16)" strokeWidth={1.5} />
        <path
          d={LINE}
          pathLength={1}
          fill="none"
          stroke={CORAL}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray="0.25 2"
          strokeDashoffset={0.25 - head}
        />
        <Rings start={44} x={652} y={540} />
        <Rings start={82} x={912} y={540} />
      </svg>

      {/* Clasp on the right */}
      <div style={{position: "absolute", left: DEV.x, top: DEV.y, width: 0, height: 0, transform: `rotate(${wiggle}deg) translateX(${wiggle * 1.2}px)`}}>
        <div style={{position: "absolute", left: -330, top: -150, transform: `scale(${DEV.scale})`}}>
          <ClaspDevice
            face={<PipFace {...face} />}
            overlay={
              alert > 0.05 ? (
                <div style={{position: "absolute", right: 40, top: 34, width: 22, height: 22, opacity: alert}}>
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "50%",
                      background: CORAL,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "50%",
                      border: `3px solid ${CORAL}`,
                      transform: `scale(${1 + 1.8 * pingT})`,
                      opacity: 1 - pingT,
                    }}
                  />
                </div>
              ) : null
            }
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
