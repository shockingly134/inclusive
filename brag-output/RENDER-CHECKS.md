# Revised logo insert checks

## Animation and voice

The updated HyperFrames composition passed the strict browser check with zero errors and zero warnings. The extra heading is absent from the HTML and final-frame snapshot. The original logo and tagline remain unchanged. The spoken introduction uses local Kokoro af_heart at speed 0.95, matching the narrator voice used for the opening. Its 5.099-second WAV starts at source time 3.9 seconds (final-cut time 2.9 seconds).

## Timing

The editable HyperFrames source retains its original ten-second clock. The final export takes source seconds 1 through 10, preserving all remaining animation timing. The final clip has 270 frames at 30 fps, 1920 by 1080, and a nine-second audio track. No replacement poster frame is inserted. The original delivered video is preserved as inclusiwe-logo-reveal-v1.mp4.

## Reproduction

Build and check composition/index.html, render the master as logo-master-v2.mp4, then run node export-cut.mjs inside composition/. The export script produces the nine-second clip, the current-file copies, the poster and a contact sheet from the rendered video.

No app source was changed and no commit was made.
