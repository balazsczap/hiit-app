# HIIT Trainer

A lightweight, zero-dependency HIIT interval timer for desktop and mobile browsers.

## Features

- **Flexible Intervals & Supersets**: Configurable work/rest durations, exercises per superset, number of supersets, rest between supersets, and startup countdown.
- **Web Audio Cues**: Synthesized 3-beat countdown (`3, 2, 1`) before every transition plus distinct start chimes for Work, Exercise Rest, Superset Rest, and Workout Complete (with vibration on supported phones).
- **Mobile & Desktop Friendly**: Responsive layout, circular countdown ring, Screen Wake Lock support, and desktop keyboard shortcuts (`Space`, `←`, `→`, `M`).
- **Offline & Zero Build Step**: Pure HTML, CSS, and JavaScript with settings saved in `localStorage`.

## Running Locally

Open `index.html` directly in a browser, or serve the folder locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
