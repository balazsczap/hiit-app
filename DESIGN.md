# Design System — HIIT Trainer

## Aesthetic Direction
**Braun / Dieter Rams Hardware Utility** (inspired by Braun ET66, AB1, and Swiss industrial instruments).
Prioritizes legibility from across a room, tactile clarity, and zero decorative clutter.

## Strict Constraints
- **No gradients, no radial glows, no glassmorphism/backdrop-blur, no drop shadows.**
- **No floating nested cards** — structure is defined by flat `1px` hairlines and intentional whitespace.
- **No emoji UI icons** — use crisp `1.5px` stroke inline SVGs or plain typography.
- **No pill badges** — use sharp `2px–4px` corners and flat segmented controls.
- **No marketing fluff** — labels are terse, functional instrument markings.

## Color Tokens
- Canvas: `#F3F2EC` (warm stone)
- Face / Surface: `#FAF9F5` (off-white)
- Recessed Well: `#E8E6DD`
- Primary Ink: `#171715`
- Muted Ink: `#66645C`
- Hairline Border: `#D1CEC2`
- Signal Startup / Primary Action: `#D9531E` (Braun orange)
- Signal Work: `#C8321E` (signal red)
- Signal Exercise Rest: `#1E6B7B` (deep slate teal)
- Signal Superset Rest: `#2E4785` (industrial cobalt)
- Signal Complete: `#266B41` (instrument green)

## Typography
- UI / Labels: `IBM Plex Sans` (fallback: Helvetica Neue, sans-serif)
- Digits / Readouts / Markings: `IBM Plex Mono` (fallback: ui-monospace, Menlo, monospace) with `tabular-nums`
- Micro-labels: uppercase, `0.72rem`, `letter-spacing: 0.08em`
