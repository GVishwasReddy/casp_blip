// Titles and film polish over the 3D walk render (tools/walk). Every overlay is gone before the last
// second, so the final frame stays identical to the render and still hands off to the live 3D keychain.
import React from "react";
import {AbsoluteFill, Easing, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {CORAL, FONT} from "./Clasp";

const ramp = (f: number, from: number, to: number, a = 0, b = 1) =>
  interpolate(f, [from, to], [a, b], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.22, 1, 0.36, 1)});

const Line: React.FC<{from: number; to: number; lines: [string, string]}> = ({from, to, lines}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const tall = height > width;
  return (
    <AbsoluteFill style={{justifyContent: tall ? "flex-end" : "center", padding: tall ? "0 8% 22%" : "0 6%", opacity: ramp(f, to - 10, to, 1, 0)}}>
      <div style={{fontFamily: FONT, fontWeight: 700, fontSize: tall ? width * 0.082 : width * 0.044, lineHeight: 1.08, letterSpacing: "-0.035em", color: "#1E1A17"}}>
        {lines.map((text, i) => (
          <div key={text} style={{overflow: "hidden", paddingBottom: "0.08em"}}>
            <div style={{transform: `translateY(${ramp(f, from + i * 6, from + 18 + i * 6, 110, 0)}%)`, color: i ? CORAL : undefined}}>{text}</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const Walk: React.FC<{src: string; thing: string}> = ({src, thing}) => {
  const f = useCurrentFrame();
  const polish = ramp(f, 168, 205, 1, 0);
  const {width, height} = useVideoConfig();
  const tall = height > width;
  return (
    <AbsoluteFill style={{backgroundColor: "#FFFFFF"}}>
      <AbsoluteFill style={{transform: `scale(${ramp(f, 0, 150, 1.07, 1)})`}}>
        <OffthreadVideo src={staticFile(src)} muted />
      </AbsoluteFill>
      <AbsoluteFill style={{opacity: polish * 0.9, background: "linear-gradient(115deg, rgba(255,196,110,0.28), transparent 45%)", mixBlendMode: "multiply"}} />
      <AbsoluteFill style={{opacity: polish, background: "radial-gradient(ellipse at 55% 50%, transparent 52%, rgba(70,35,15,0.28))"}} />
      <AbsoluteFill style={{opacity: polish, background: tall ? "linear-gradient(0deg, rgba(255,255,255,0.96) 18%, rgba(255,255,255,0) 46%)" : "linear-gradient(90deg, rgba(255,255,255,0.92), rgba(255,255,255,0) 42%)"}} />
      <Line from={8} to={78} lines={["Same walk.", `Same ${thing}.`]} />
      <Line from={96} to={172} lines={["Something new", "is looking back."]} />
    </AbsoluteFill>
  );
};
