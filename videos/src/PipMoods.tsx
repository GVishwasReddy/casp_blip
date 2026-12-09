import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {BG, CORAL, FONT, ClaspDevice, FaceState, PipFace} from "./Clasp";

// 9s at 30fps: three 3s beats (happy, sleepy, alert).
const BEAT = 90;
const CAPTIONS = ["Happy", "Sleepy", "Alert"];

export const PipMoods: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const beat = Math.min(2, Math.floor(frame / BEAT));
  const lf = frame - beat * BEAT;
  const captionIn = interpolate(lf, [0, 12], [0, 1], {extrapolateRight: "clamp"});

  let deviceY = 0;
  let face: FaceState = {};
  let overlay: React.ReactNode = null;
  let zs: React.ReactNode = null;

  if (beat === 0) {
    // Happy: the device hops, eyes arc into smiles.
    const hop = Math.abs(Math.sin((Math.PI * lf) / 24)) * Math.max(0.3, 1 - lf / 90);
    deviceY = -hop * 60;
    face = {happyEyes: true, smile: 1};
  } else if (beat === 1) {
    // Sleepy: eyes close, device settles, z's float up.
    const close = spring({frame: Math.max(0, lf - 6), fps, config: {damping: 200}});
    deviceY = 6 * close;
    face = {open: 1 - close, smile: 0.1};
    zs = [0, 1, 2].map((i) => {
      const t = lf - (30 + i * 18);
      if (t < 0) return null;
      const p = Math.min(1, t / 60);
      const opacity = interpolate(p, [0, 0.2, 0.8, 1], [0, 1, 1, 0]);
      return (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 480 + i * 26 + Math.sin(p * Math.PI) * 10,
            top: 30 - p * 120,
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: 34 + i * 12,
            color: "#f5f5f7",
            opacity,
          }}
        >
          z
        </div>
      );
    });
  } else {
    // Alert: wide eyes, round mouth, notification dot pings.
    const s = spring({frame: lf, fps, config: {damping: 200}});
    face = {wide: 1 + 0.35 * s, o: true, smile: 0};
    const dotIn = spring({frame: Math.max(0, lf - 4), fps, config: {damping: 12}});
    const pingT = (lf % 30) / 30;
    overlay = (
      <div style={{position: "absolute", right: 40, top: 34, width: 22, height: 22}}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: CORAL,
            transform: `scale(${dotIn})`,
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
    );
  }

  return (
    <AbsoluteFill style={{background: BG, overflow: "hidden", fontFamily: FONT}}>
      <div style={{position: "absolute", left: "50%", top: "46%", width: 0, height: 0}}>
        <div
          style={{
            position: "absolute",
            left: -330,
            top: -150,
            transform: `translateY(${deviceY}px) scale(1.9)`,
          }}
        >
          <ClaspDevice face={<PipFace {...face} />} overlay={overlay}>
            {zs}
          </ClaspDevice>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 110,
          textAlign: "center",
          fontSize: 34,
          fontWeight: 500,
          letterSpacing: -0.3,
          color: "#ffffff",
          opacity: captionIn,
        }}
      >
        {CAPTIONS[beat]}
      </div>
    </AbsoluteFill>
  );
};
