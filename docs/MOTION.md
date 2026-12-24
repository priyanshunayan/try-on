# Motion

The brushstroke is Swish's signature. It paints things in, points at what changed and wipes things away. Clothes behave like cloth: they swing, drop and settle. Everything else stays still.

## Rules
- Motion answers a tap or shows real progress. It never delays the answer: content is usable at once and input is never blocked.
- Interrupting is fine. A second tap starts from where things are now; nothing queues.
- Animate only transform, opacity, clip-path and stroke-dashoffset. 60 frames a second on a mid-range phone.
- Timing: unhurried, so people can enjoy it. Tap feedback 150 ms, trays, tabs and swipes 420 ms, small changes 450 ms, an outfit wipe 1.1 s, signature moments 1.5 s. The new content is already in place underneath, so nobody waits for it.
- Easing: `--ease-out: cubic-bezier(.2,.8,.2,1)`, and `--ease-settle: linear(...)`, a soft spring with one small overshoot, for clothes and stamps only.
- Reduced motion: every moment has a still version that says the same thing. Simple 120 ms fades are allowed.
- Use CSS, the Web Animations API and pointer events. No animation library, no confetti, no bouncing dots, no grey shimmer blocks.

## Moments
| Where | What happens |
|---|---|
| Our drawings | A light breeze moves hair, hems, scarves and hanging clothes. A slow gust passes across. Faces, hands and photos of real people never move. Trousers and shoes stay still too. `Breeze` with a mask per drawing, painted by `scripts/wind.ts` |
| Landing page | She changes through five outfits in a slow loop: 2.6 s to enjoy each one, 1.6 s for the wipe to the next. It stops off screen and with reduced motion, and can be paused with the keyboard |
| Finding an outfit | Clothes from your closet swing together on hangers. One stays while another slips back and the next drops into place. The outfit takes over as soon as it’s ready |
| First outfit | The brushstroke sweeps across and the outfit is painted in behind it. 1.5 s, once |
| Swapping an item | The new item drops in about 14 px from above, settles, and a thin brushstroke flicks behind the person. The rest of the outfit does not move. The tapped tile dips |
| Show another outfit | A stroke wipes across and the next outfit appears behind it; the reason line changes with it |
| Swiping outfits | The person follows the finger with a slight tilt, the next outfit already peeking in. A flick carries its speed. At the end it resists and comes back. Arrow keys and buttons do the same thing |
| Switching tabs | The bar's marker is a small brushstroke that repaints itself under the new tab. The screen slides a little in the direction of the tab. Scroll positions are kept |
| Tray | Rises from the bottom and can be dragged down to close; the person moves up a little to stay visible |
| Saving | The heart fills like a dab of paint, with one small ring |
| Reading an item | A hanger swings gently above the photo; the name writes itself in when known |
| Getting an item ready | A line of paint slowly goes round the tile's edge while work is under way. It never shows a percentage or pretends to know how long is left |
| Preparing the standing photo | An outline figure is sketched by one continuous brush line, then coloured in, looping slowly. When ready, the real photo is painted over it |
| Checking an item to buy | Closet items flick past beside the new one like clothes on a rail, then slow down and stop on the ones that go with it |
| We'd buy it | The headline lands like a stamp with a settle, a broad stroke is painted behind it, then the matching items hop in one after another, 120 ms apart |
| We'd skip it | Calm, never a telling-off: the item swings back on its hanger to one side and the similar items slide in next to it |
| Added to closet or wishlist | The item's picture shrinks and flies to its tab, and the tab's stroke repaints |
| Closet opens | Clothes settle onto their rods, 60 ms apart, first eight only, once per visit. Hangers lean as you slide the rail or press an item and swing gently back to rest. Shelves stay still |
| Something went wrong | No shaking. The stroke stops halfway and the message appears |
