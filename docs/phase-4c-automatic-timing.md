# Automatic timing

`planCreativeTiming` uses the preset duration, the segment count and a measured spoken length when one is passed in. The customer does not set milliseconds.

A following spoken line is a J-cut with a 0.25 second lead, matching the existing free J-cut. A previous line with no next line is marked as an L-cut in the plan, and `lCutExecutedInPlanner` stays false. The comedy planner was not changed and still does not return an L-cut for the garden scene.

A local FFmpeg fixture rendered a J-cut and an L-cut overlap. Each file was about 4 seconds, stereo, and not a 600 second track. That proves the fixture. It is not a customer export.
