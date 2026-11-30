# Nightglow

**Live app: https://luxytree.github.io/NightGlow/**

A calm night light for your phone. Soft colors, a lava-lamp glow, a sleep timer that fades everything out gently, and background sounds (rain, ocean, fan, brown/pink/white noise) to fall asleep to.

It is an installable web app (PWA): open it in Safari, tap **Share → Add to Home Screen**, and it runs full screen like a regular app, works offline, and remembers your settings.

## Features

- **Light effects:** Solid, Lava (animated metaball lava lamp), Breathe (slow pulse), Candle (gentle flicker)
- **Color:** 9 night-friendly presets, including a "Sleep red" that is easiest on your eyes, plus a custom color picker
- **Brightness:** 2% to 100%, on top of the phone's own brightness
- **Lava controls:** presets (Classic, Calm, Bubbly, Giant, Galaxy), movement styles (Rise & fall, Float, Bubbles, Orbit), blob count, size, speed, optional wax pools along the edges, and background color
- **Sleep timer:** 15 min to 2 h. Optionally fade out the light, the sound, or both over the last 30 s to 10 min (or no fade). When it ends the screen goes black and the phone locks itself normally
- **Gentle fade-in** every time the light turns on
- **Background sound:** rain, thunderstorm, ocean, campfire, bubbling lava, fan, and brown/pink/white noise, all generated live with the Web Audio API, so there are no audio files and nothing to license
- **Keeps the screen on** with the Screen Wake Lock API
- **Offline** via a service worker, and settings saved on the device

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step, no dependencies, about 30 KB total.

- The lava lamp is a metaball field computed on a tiny 72-pixel-wide canvas and scaled up with a CSS blur. That keeps it smooth while using very little battery.
- Sounds are noise buffers (white, pink via Paul Kellet's filter, brown via integrated noise) shaped with biquad filters and a slow LFO for ocean swells.
- `navigator.audioSession.type = "playback"` lets sound play even when the iPhone's silent switch is on.

## Run it locally

Any static file server works. With Python installed on Windows:

```
cd nightglow
python -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly also works, minus offline support.)

## Publish free with GitHub Pages

1. Create a free GitHub account and a new **public** repository named `nightglow`.
2. On the repository page, choose **Add file → Upload files** and drag in everything from this folder (keep the `icons` folder).
3. Go to **Settings → Pages**, set Source to **Deploy from a branch**, pick `gh-pages` (or `main`) and `/ (root)`, then Save.
4. After a minute the app is live at `https://<your-username>.github.io/<repo-name>/`.
5. Open that link in Safari on your iPhone and tap **Share → Add to Home Screen**.

When you change a file later, bump `VERSION` in `sw.js` so phones pick up the update.

## Tips for using it as a night light

- In iPhone **Settings → Display & Brightness**, turn brightness down too. The app's brightness is applied on top of that, so together they go very dim.
- If the screen still locks on its own, set **Auto-Lock** to Never while you use it, or update to the latest iOS.
- Keep the phone plugged in overnight.

## Possible next steps

- Wrap it with Capacitor to publish on the App Store (needs a Mac and the $99/year Apple Developer Program).
- Sunrise alarm that slowly fades the light back up in the morning.
