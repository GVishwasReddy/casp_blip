# Clasp AI video status (A9)

Date checked: 2026-12-09

## What was checked on this machine

- Environment variables: the name-only filter (gemini, google, veo, openai, sora, higgsfield, replicate, fal, runway, kling, hailuo, minimax) matched nothing. No key or token name for a video service is set in this shell. Values were never read or printed.
- Skills in `~/.claude/skills`: the `seedance-*` skills (ai-avatar, before-after, course-promo, faceless-channel, luxury-aesthetic, personal-brand, podcast-visual, saas-launch, testimonial-story, viral-hook) and `video-generation` are present. These are prompt-writing and wrappers. No CLI or working API client was confirmed for Higgsfield or Veo, and no free or included-tier key was found.
- `public/videos/` was empty before this task. Nothing was generated.

## What was done

- `docs/ai-video-prompts.md`: prompt pack for three clips (ai-hero-reveal, ai-in-hand, ai-coral-notify), each in Seedance 2.0 (Higgsfield) and Google Veo 3.1 forms, with negative notes and the 66 x 30 mm slab proportion.
- No video was generated. The attempt rule was not met: no working key for a free or included tier and no confirmed callable CLI.

## What remains for the user to run

1. Pick a provider and make its access available in the shell. Names only, values stay out of the repo:
   - Google Veo 3.1: `GEMINI_API_KEY` or `GOOGLE_API_KEY` (Gemini API key with Veo access).
   - Higgsfield (Seedance 2.0): its own key variable, set by the Higgsfield account, if it offers an API.
2. Render the three clips from the prompt pack, 2-3 takes each, and check for stray text.
3. Save as `public/videos/ai-hero-reveal.mp4`, `ai-in-hand.mp4`, `ai-coral-notify.mp4`, with matching `-poster.jpg` files.
4. Confirm the page's `<video>` tags reference those paths.

Open items: whether the user's Higgsfield or Google account includes video credits. Not verified here.
