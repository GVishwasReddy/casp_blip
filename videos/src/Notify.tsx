import React from "react";
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {BG, CORAL, ClaspDevice, FONT, PipFace} from "./Clasp";
import {Ambient, Bloom} from "./Ambient";

// 7s at 30fps. Starts and ends calm: the banner slides out before the seam.
const DUR = 210;
const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

// Phone 200..640 and device 895..1720 leave equal 200px margins in the 1920 frame.
const PHONE = {left: 200, top: 90, width: 440, height: 900};
const DEV = {x: 1307.5, y: 540, scale: 1.25};
const TRACK = {x1: 640, x2: 895, y: 540};
const TRACK_LEN = TRACK.x2 - TRACK.x1;
const LINE = `M${TRACK.x1} ${TRACK.y} L${TRACK.x2} ${TRACK.y}`;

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
            r={6 + 40 * e}
            fill="none"
            stroke={CORAL}
            strokeWidth={2}
            opacity={(1 - t / 34) * 0.9}
          />
        );
      })}
    </>
  );
};

export const Notify: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Banner pops in with a spring, then slides out before the loop point.
  const inS = spring({frame: Math.max(0, f - 18), fps, config: {damping: 14, stiffness: 150}});
  const outE = interpolate(f, [172, 196], [0, 1], {...clamp, easing: Easing.in(Easing.cubic)});
  const bannerY = (1 - inS) * -50 - outE * 120;
  const bannerA = Math.min(1, inS * 2.5) * (1 - outE);
  const bannerScale = 0.94 + 0.06 * inS;

  // Coral pulse travels phone -> Clasp along the track (dash start position, px).
  const pulseP = interpolate(f, [44, 84], [-60, TRACK_LEN + 10], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });

  // Alert: Blip shrinks and slides left, the message appears beside it, then all settles.
  const alert = interpolate(f, [80, 92, 150, 168], [0, 1, 1, 0], clamp);
  const tw = f - 84;
  const pulseOn = f >= 44 && f <= 84 ? 1 : 0;
  const wiggle = tw > 0 && tw < 60 ? 7 * Math.exp(-tw / 14) * Math.sin((2 * Math.PI * tw) / 11) : 0;
  const pingT = (f % 30) / 30;

  const face = {
    wide: 1 + 0.35 * alert,
    o: alert > 0.5,
    smile: 0.6 * (1 - alert),
  };
  // Blip centre moves from x=308 to x=150 on the 616px screen while scaling to 0.6.
  // Text fades before Blip slides back, so they never overlap.
  const textA = interpolate(f, [91, 100, 136, 146], [0, 1, 1, 0], clamp);
  const blipShift = -158 * alert;
  const blipScale = 1 - 0.4 * alert;

  return (
    <AbsoluteFill style={{background: BG, overflow: "hidden", fontFamily: FONT}}>
      <Bloom loop={DUR} boost={alert * 0.6} />
      <Ambient loop={DUR} />

      {/* phone */}
      <div
        style={{
          position: "absolute",
          left: PHONE.left,
          top: PHONE.top,
          width: PHONE.width,
          height: PHONE.height,
          boxSizing: "border-box",
          borderRadius: 60,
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
            borderRadius: 48,
            background:
              "radial-gradient(circle at 72% 88%, rgba(255,107,87,0.28), rgba(255,107,87,0) 55%), linear-gradient(176deg, #2b1a2e 0%, #43223a 40%, #5e2c3d 74%, #3a1d2b 100%)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: 14,
              width: 120,
              height: 34,
              marginLeft: -60,
              borderRadius: 20,
              background: "#050506",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 150,
              textAlign: "center",
              fontSize: 26,
              fontWeight: 500,
              color: "rgba(245,245,247,0.78)",
              letterSpacing: 0.2,
            }}
          >
            Thursday, 10 December
          </div>
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 186,
              textAlign: "center",
              fontSize: 124,
              fontWeight: 300,
              lineHeight: 1,
              letterSpacing: -3,
              color: "#f5f5f7",
            }}
          >
            8:42
          </div>
          <div
            style={{
              position: "absolute",
              left: 14,
              right: 14,
              top: 372,
              boxSizing: "border-box",
              padding: "18px 20px",
              borderRadius: 28,
              background: "rgba(40,36,44,0.92)",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.09), 0 18px 40px rgba(0,0,0,0.35)",
              transform: `translateY(${bannerY}px) scale(${bannerScale})`,
              opacity: bannerA,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 22,
                fontWeight: 600,
                color: "rgba(245,245,247,0.6)",
              }}
            >
              <span>Messages</span>
              <span>now</span>
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#f5f5f7",
                fontSize: 32,
                fontWeight: 600,
                whiteSpace: "nowrap",
                letterSpacing: -0.3,
              }}
            >
              Mom: are you home?
            </div>
          </div>
        </div>
      </div>

      {/* Bluetooth track (dotted) and travelling pulse */}
      <svg
        style={{position: "absolute", left: 0, top: 0}}
        width={1920}
        height={1080}
        viewBox="0 0 1920 1080"
      >
        <path
          d={LINE}
          fill="none"
          stroke="rgba(255,107,87,0.5)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`0.1 11`}
        />
        <path
          d={LINE}
          fill="none"
          stroke={CORAL}
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={`46 ${TRACK_LEN}`}
          strokeDashoffset={-pulseP}
          opacity={0.25 * pulseOn}
        />
        <path
          d={LINE}
          fill="none"
          stroke={CORAL}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`46 ${TRACK_LEN}`}
          strokeDashoffset={-pulseP}
          opacity={pulseOn}
        />
        <Rings start={44} x={TRACK.x1} y={TRACK.y} />
        <Rings start={82} x={TRACK.x2} y={TRACK.y} />
      </svg>

      {/* Clasp on the right */}
      <div
        style={{
          position: "absolute",
          left: DEV.x,
          top: DEV.y,
          width: 0,
          height: 0,
          transform: `rotate(${wiggle}deg) translateX(${wiggle * 1.2}px)`,
        }}
      >
        <div style={{position: "absolute", left: -330, top: -150, transform: `scale(${DEV.scale})`}}>
          <ClaspDevice
            face={
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  transform: `translateX(${blipShift}px) scale(${blipScale})`,
                }}
              >
                <PipFace {...face} />
              </div>
            }
            overlay={
              <>
                {alert > 0.05 ? (
                  <div style={{position: "absolute", left: 208, top: 48, width: 22, height: 22, opacity: Math.max(0, (alert - 0.7) / 0.3)}}>
                    <div style={{position: "absolute", inset: 0, borderRadius: "50%", background: CORAL}} />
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
                ) : null}
                <div
                  style={{
                    position: "absolute",
                    left: 230,
                    right: 16,
                    top: 0,
                    bottom: 0,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    opacity: textA,
                    color: "#f5f5f7",
                    fontFamily: FONT,
                    whiteSpace: "nowrap",
                  }}
                >
                  <div style={{fontSize: 52, fontWeight: 700, lineHeight: 1.1, color: CORAL}}>Mom</div>
                  <div style={{fontSize: 44, fontWeight: 500, lineHeight: 1.2, opacity: 0.9}}>are you home?</div>
                </div>
              </>
            }
          >
            {/* grey keyring tab joining the ring to the body */}
            <div
              style={{
                position: "absolute",
                left: 323,
                top: -12,
                width: 14,
                height: 24,
                borderRadius: 4,
                background: "#8e8e93",
              }}
            />
          </ClaspDevice>
        </div>
      </div>
    </AbsoluteFill>
  );
};
