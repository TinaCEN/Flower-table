# Meadow Table

A little table, seen from above. Clay jars sit on a cloth you can restyle. Tap a jar and its mouth wobbles into the next one. Hold a jar to slide it. On the white pad, draw a petal. The stems grow on their own, and the flowers take that shape.

**Play it:** [tinacen.github.io/Flower-table](https://tinacen.github.io/Flower-table/)

The playable build is on the `gh-pages` branch. In the repository settings, open Pages, choose “Deploy from a branch”, select `gh-pages` and `/ (root)`, then save. The link above starts working after that.

| Fair day | Fine rain |
| --- | --- |
| ![A gingham table of jars and flowers in daylight](docs/preview/fair.jpg) | ![The same table in a cool fine rain](docs/preview/rain.jpg) |

| Sunset | Fireflies |
| --- | --- |
| ![The table under a peach and pink sunset](docs/preview/sunset.jpg) | ![The table at night with fireflies](docs/preview/fireflies.jpg) |

Draw a petal, or switch the bunch. Empty jars ring, soil pots thud, and water jars tap, gulp, and drip.

![The sketchpad and flower kinds beside a selected gerbera](docs/preview/draw.jpg)

## How to play

- Drag to turn the view. Scroll to come closer.
- Tap a jar. Its mouth leans, and often clinks against a neighbor. The base stays put until you select the jar and drag it to a new spot.
- Drag the cloth to tug a hem. It hangs, and a breeze keeps the edge moving. Sweep the cursor across the flowers and they lean with it.
- Tap a jar to open the sketchpad. Draw a petal on the white board. The stems grow in their usual way, and the flowers take the shape you drew: daisy, tulip, ranunculus, anthurium, gerbera, cosmos, grass, succulent, or foliage. Soil fills the pot in brown, ochre, gray, or black, sometimes gritty. Water is clear. Draw again to change the petals. Hold a jar, or its flowers, to drag it.
- Tap a bunch and the page on the right can change its kind, colors, count, height, and spread. Drag a selected jar, or its flowers, to move it across the cloth. A short click away from the jar lets it go.
- Tap the cloth. Patterns and colors float up: stripes, gingham, dots, waves, or checks.
- The minus beside the title hides the introduction. Plus brings it back.
- Under the title, pick a sky: fair day, fine rain, sunset, or a dark hour with fireflies.
- Drag the numbered knob to set out anywhere from 1 to 8 jars. A new jar rises through the cloth, clinks, and pushes its neighbors aside so the clay does not overlap. “Refresh the jars” deals a new set of shapes and places them again. “Clear the flowers” clears the blooms, and “Let the table bloom” sits just under it.

Jars, drawings, and the cloth are remembered in the browser.

## Run it locally

```bash
npm install
npm run dev
```

The dev server listens on `127.0.0.1:5287`.
