<div align="center">

<img src="design/banner.gif" alt="A duck chasing Margaret, a pixel-art red panda, past her own name" width="880">

**A tiny red panda who lives on your desktop, delivers your notes, and is scared of ducks.**

macOS · Electron · every pixel drawn in code

</div>

---

Margaret walks across your screen, on top of whatever you're doing. She drags in notes and photos you wrote for someone, one at a time, then moves in for good: wandering, napping, pushing a rock around, and occasionally borrowing the mouse pointer.

I made her as a birthday present. You can use her to make one too.

## Meet Margaret

<table>
  <tr>
    <td align="center"><img src="design/walk.gif" width="240" alt="Margaret walking"><br><b>Wanders</b> around your screen</td>
    <td align="center"><img src="design/delivery.gif" width="240" alt="Margaret dragging in a note"><br><b>Delivers</b> notes and photos</td>
    <td align="center"><img src="design/duck.gif" width="240" alt="A duck chasing Margaret"><br><b>Flees</b> from the duck</td>
  </tr>
  <tr>
    <td align="center"><img src="design/rock.gif" width="240" alt="Margaret pushing a rock"><br><b>Loves</b> her rock</td>
    <td align="center"><img src="design/skate.gif" width="240" alt="Margaret ice skating"><br><b>Skates</b> when she's happy</td>
    <td align="center"><img src="design/nap.gif" width="240" alt="Margaret asleep"><br><b>Naps</b> a lot</td>
  </tr>
</table>

**Things to try**

- Click her. She reacts every time, but only talks every 8th click.
- Click her **5 times** in a row to summon the duck, or **10** to drop in a rock.
- Right-click her (or use the paw print in the menu bar) for her menu.

She's built to stay out of the way. Clicks pass straight through everything except her, and she only steals the pointer after 10 seconds without mouse or keyboard use. You can turn that off in her menu.

## Quick start

You'll need a Mac and [Node.js](https://nodejs.org).

```bash
git clone https://github.com/Hobbs2k8/Margaret.git
```

```bash
cd Margaret && npm install
```

```bash
npm run test-story
```

That plays the sample story at high speed. Close each note or photo to get the next one.

## Write your own story

The first run creates a `story/` folder from `story.example/`. Git ignores it, so your notes and photos stay on your computer.

Everything lives in `story/story.yaml`:

```yaml
her_name: Sam
your_name: Alex

scenes:
  - name: A photo
    steps:
      - say: "Psst. {name}. I found something…"
      - photo: beach.png        # goes in story/photos/
      - hearts: 8
      - note:
          title: "coupon.txt"
          text: |
            GOOD FOR:
            one ice skating trip
          from: "— {you}"
      - skate: 10
```

| Step | What she does |
|---|---|
| `say` | Talks in a speech bubble |
| `note` | Drags in a text window |
| `photo` | Drags in a picture |
| `walk` / `run` | Goes to `center`, `left`, `right`, `random` or `offscreen` |
| `hop` / `skate` / `hearts` | Hops, ice skates, throws hearts |
| `wait` | Pauses for some seconds |

The same file sets her size, her fur color, what she says, and which antics she gets up to.

<details>
<summary><b>Testing shortcuts</b></summary>

<br>

Start from a later scene:

```bash
MARGARET_FROM_SCENE=2 npm run test-story
```

See every emote, heart and paw print:

```bash
MARGARET_DEMO=1 MARGARET_FROM_SCENE=9 npm run test-story
```

In test mode her menu can also skip to the next scene and reload `story.yaml`.

</details>

## Give her to someone

```bash
npm run build
```

This makes `dist/Margaret.zip`, with the app (Apple Silicon and Intel) and an `instructions.readme.txt` you can edit. The story starts the first time the app is opened, so don't open their copy yourself.

The app isn't notarized by Apple, so macOS will block it the first time. They can click **Done**, then go to **System Settings → Privacy & Security → Open Anyway**.

She comes back at login by default. Turn that off with **Visit when I log in** in her menu.

<details>
<summary><b>Uninstalling</b></summary>

<br>

Quit from her menu, then delete:

- `Margaret.app`
- `~/Library/LaunchAgents/com.[name].margaret.plist`
- `~/Library/Application Support/Margaret`

</details>

## Design

There are no sprite sheets. Margaret, the duck, the rock and the font are all drawn by code on a small pixel grid, so she can face any direction, and her bandana is a little weight on a spring that swings as she moves.

<img src="design/margaret-poses.png" alt="Fifteen of Margaret's poses" width="880">

<details>
<summary><b>Palette, font, duck and rock</b></summary>

<br>

<img src="design/palette.png" alt="Color palette with hex codes" width="700">

<img src="design/pixel-font.png" alt="The pixel font, emotes and a speech bubble" width="700">

<img src="design/duck-and-rock.png" alt="Duck and rock sprites" width="700">

</details>

Everything in [`design/`](design) is exported from the game's own drawing code. Change the art, then run `npm run design`.

## How it's put together

```
src/
  main.js       the see-through window, menu, login item, saved progress
  app.js        the main loop, and where everything starts
  body.js       walking, hopping, and the swing of her bandana
  antics.js     what she gets up to on her own
  duck.js       the duck, and running away from it
  rock.js       her rock
  skating.js    ice skating
  story.js      plays the scenes in story.yaml
  windows.js    the notes and photos she drags in
  bubble.js     her speech bubble
  mouse.js      clicking her, and staying out of the way
  draw.js       puts it all on screen
  effects.js    hearts, emotes, paw prints
  setup.js      settings and small helpers
  pixel.js      Margaret's pixel art
  friends.js    the duck's and the rock's
  pixfont.js    the pixel font
story.example/  the sample story
design/         sprites, palette and GIFs
scripts/        build and export tools
```

## Credits

Made by [Arnav Kakarala](https://github.com/Hobbs2k8). Inspired by [Desktop Goose](https://samperson.itch.io/desktop-goose) by samperson. Margaret's code and art are her own.
