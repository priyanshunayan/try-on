# Swish motion

Import from `../kit/motion/index.ts`. Visit `/demo` in development to replay the examples. Shell, Tray, Button, Stage, ItemTile and Notice already include their effects.

- `<BrushStroke mode="paint" />` fills its box in the current text colour. Modes are `paint`, `wipe`, `flick`, `half` for errors and `still`.
- `<StrokeWipe replay={outfitId}>{stage}<p>{reason}</p></StrokeWipe>` wipes both together when the ID changes. Set `--wipe-ground` for a background other than cobalt.
- `<FirstOutfitSweep>{stage}</FirstOutfitSweep>` from the kit wraps the first outfit once per page load.
- `<SwipeDeck index={index} onChange={setIndex}>{outfitSlides}</SwipeDeck>` takes one child per outfit and a zero-based index. It supplies arrows and a count.
- `<TabMarker active={selected} />` goes inside a relatively positioned link or button.
- `<SketchFigure>{photo?.baseUrl && stage}</SketchFigure>` draws while waiting, then paints in the child.
- `<Hanger />` swings above an item while its photo is being read.
- `<WriteIn>{item.name}</WriteIn>` writes the name when it becomes available.
- `<PaintedEdge />` goes inside a relatively positioned tile while work is pending.
- `<Rail items={closetTiles} matches={ready ? matchingTiles : undefined} />` runs beside the item being checked. Pass static tiles.
- `<Stamp><h2>We'd buy it</h2></Stamp>` lands the verdict over a broad stroke.
- `<SwingAway similar={similarTiles}>{candidate}</SwingAway>` places the item beside its alternatives.
- `<HopIn index={i}>{tile}</HopIn>` staggers matches by 60 ms after the stamp. The first index is zero.
- `<HangIn key={item.id} index={i}>{tile}</HangIn>` animates the first eight tiles on mount. Keep keys stable for the closet visit.
- `<HeartDab saved={saved} />` goes inside a labelled save button with `aria-pressed={saved}`.
- `flyTo(image, tab)` flies a copy to a tab, repaints its marker and returns a cancel function. For Closet use `document.querySelector<HTMLAnchorElement>('.kit-nav a[href="/closet"]')` and check for null.
