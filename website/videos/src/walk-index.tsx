// Separate entry so the walk video does not touch Root.tsx. See tools/walk/polish.sh.
import React from "react";
import {Composition, registerRoot} from "remotion";
import {Walk} from "./Walk";

registerRoot(() => (
  <>
    {(["walk", "walk-tall", "keys", "keys-tall"] as const).map((id) => (
      <Composition key={id} id={id} component={Walk} durationInFrames={240} fps={30} width={id.endsWith("tall") ? 720 : 1600} height={id.endsWith("tall") ? 1280 : 900} defaultProps={{src: `${id}.mp4`, thing: id.startsWith("keys") ? "keys" : "bag"}} />
    ))}
  </>
));
