import React from "react";

export const CORAL = "#FF6B57";
export const INK = "#0b0b0c";
export const BG = "#0b0b0c";
export const FONT =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

export type FaceState = {
  open?: number; // eye openness: 0 closed .. 1 open
  wide?: number; // eye size multiplier
  smile?: number; // mouth curve: 0 flat .. 1 big smile
  happyEyes?: boolean; // ^ ^ arcs
  o?: boolean; // round mouth
};

// Blip: a coral blob with dark ink features, all plain SVG shapes.
export const PipFace: React.FC<FaceState> = ({
  open = 1,
  wide = 1,
  smile = 0.5,
  happyEyes = false,
  o = false,
}) => {
  const ry = 11 * wide * Math.max(open, 0.08);
  const rx = 8 * wide;
  const mouthY = 104 + 10 * smile;
  return (
    <svg viewBox="0 0 240 160" width="100%" height="100%" style={{overflow: "visible"}}>
      <ellipse cx={120} cy={82} rx={76} ry={66} fill={CORAL} />
      <ellipse cx={80} cy={100} rx={11} ry={7} fill="#FF9A8A" opacity={0.55} />
      <ellipse cx={160} cy={100} rx={11} ry={7} fill="#FF9A8A" opacity={0.55} />
      {happyEyes ? (
        <>
          <path d="M86 82 Q96 66 106 82" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
          <path d="M134 82 Q144 66 154 82" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx={96} cy={78} rx={rx} ry={ry} fill={INK} />
          <ellipse cx={144} cy={78} rx={rx} ry={ry} fill={INK} />
        </>
      )}
      {o ? (
        <ellipse cx={120} cy={108} rx={5.5} ry={7} fill={INK} />
      ) : (
        <path
          d={`M106 100 Q120 ${mouthY} 134 100`}
          stroke={INK}
          strokeWidth={5}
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
