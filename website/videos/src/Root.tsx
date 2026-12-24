import React from "react";
import {Composition} from "remotion";
import {HeroLoop} from "./HeroLoop";
import {PipMoods} from "./PipMoods";
import {Assemble} from "./Assemble";
import {Notify} from "./Notify";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="hero-loop" component={HeroLoop} durationInFrames={180} fps={30} width={1920} height={1080} />
      <Composition id="pip-moods" component={PipMoods} durationInFrames={270} fps={30} width={1920} height={1080} />
      <Composition id="assemble" component={Assemble} durationInFrames={240} fps={30} width={1920} height={1080} />
      <Composition id="notify" component={Notify} durationInFrames={210} fps={30} width={1920} height={1080} />
    </>
  );
};
