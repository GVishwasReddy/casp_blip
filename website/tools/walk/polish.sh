#!/bin/sh
# Remotion pass over the 3D render. Run after `node tools/walk/render.mjs`. Output: tools/walk/out/*-final.mp4
set -e
cd "$(dirname "$0")/../../videos"
O=../tools/walk/out
for n in walk walk-tall keys keys-tall; do
  npx remotion render src/walk-index.tsx $n $O/$n-raw.mp4 --public-dir=$O --crf=18 --image-format=png --color-space=bt709 --log=error
  # short GOP so scroll scrubbing can seek to any frame
  # Remotion's video decode shifts colour by ~2 levels, so dissolve back to the untouched render for the handoff frames
  ffmpeg -v error -y -i $O/$n-raw.mp4 -i $O/$n.mp4 -filter_complex "[0:v]settb=AVTB,fps=30[a];[1:v]trim=7,setpts=PTS-STARTPTS,settb=AVTB,fps=30[b];[a][b]xfade=transition=fade:duration=0.5:offset=7" -c:v libx264 -preset slow -crf 25 -g 2 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 -movflags +faststart -an $O/$n-final.mp4
  rm $O/$n-raw.mp4
done
