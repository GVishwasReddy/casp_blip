import React from "react";

export const CORAL = "#FF6B57";
export const INK = "#0b0b0c";
export const BG = "#0b0b0c";
const EYE = "#f5f5f7";
export const FONT =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

export type FaceState = {
  open?: number; // eye openness: 0 closed .. 1 open
  wide?: number; // eye size multiplier
  smile?: number; // mouth curve: 0 flat .. 1 big smile
  happyEyes?: boolean; // ^ ^ arcs
  o?: boolean; // round mouth
};

// Blip, drawn like the site's 3D face (src/scene/pip-face.js): white eyes and a coral mouth on the dark screen.
export const PipFace: React.FC<FaceState> = ({
  open = 1,
  wide = 1,
  smile = 0.5,
  happyEyes = false,
  o = false,
}) => {
  const grow = 1 + (wide - 1) * 0.4; // big eyes: a full "wide" would crowd the mouth
  const ry = 47 * grow * Math.max(open, 0.04);
  const rx = 36 * grow;
  const pupil = 13.5 * (o ? 0.75 : 1);
  return (
    <svg viewBox="0 0 240 160" width="100%" height="100%" style={{overflow: "visible"}}>
      <defs>
        <radialGradient id="blip-glow">
          <stop offset="0%" stopColor={CORAL} stopOpacity={0.2} />
          <stop offset="100%" stopColor={CORAL} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={120} cy={80} rx={190} ry={110} fill="url(#blip-glow)" />
      {[44, 196].map((x) =>
        happyEyes ? (
          <path key={x} d={`M${x - 24} 78 Q${x} 44 ${x + 24} 78`} stroke={EYE} strokeWidth={10} fill="none" strokeLinecap="round" />
        ) : (
          <React.Fragment key={x}>
            <ellipse cx={x} cy={73} rx={rx} ry={ry} fill={EYE} />
            {ry > 8 && <ellipse cx={x} cy={73} rx={pupil} ry={Math.min(pupil, ry)} fill={INK} />}
          </React.Fragment>
        ),
      )}
      {o ? (
        <circle cx={120} cy={138} r={8} fill="none" stroke={CORAL} strokeWidth={6} />
      ) : (
        <path
          d={`M100 136 Q120 ${136 + 27 * smile} 140 136`}
          stroke={CORAL}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

// The Clasp keychain: 660x300 body (66:30), screen inset, ring on top.
// `overlay` sits on the screen, `children` sit on the body in device coords.
export const ClaspDevice: React.FC<{
  face: React.ReactNode;
  overlay?: React.ReactNode;
  children?: React.ReactNode;
}> = ({face, overlay, children}) => (
  <div
    style={{
      position: "relative",
      width: 660,
      height: 300,
      borderRadius: 70,
      background: "linear-gradient(160deg, #3a3a3e 0%, #1d1d20 55%, #151517 100%)",
      boxShadow:
        "inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 0 rgba(0,0,0,0.4), 0 50px 90px rgba(0,0,0,0.6)",
    }}
  >
    <div
      style={{
        position: "absolute",
        left: 306,
        top: -54,
        width: 48,
        height: 48,
        boxSizing: "border-box",
        borderRadius: "50%",
        border: "7px solid #8e8e93",
      }}
    />
    <div
      style={{
        position: "absolute",
        inset: 22,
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
        {face}
      </div>
      {overlay}
    </div>
    {children}
  </div>
);
