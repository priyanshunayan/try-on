# Swish architecture

This document tells you how Swish works. It describes the code in this repository.

Swish does four jobs:

1. It suggests an outfit for today.
2. It finds outfits that include one item.
3. It shows an outfit on a photo of you.
4. It tells you if a new item is a good buy.

## Words in this document

| Word | Meaning |
|---|---|
| Visitor | One person who uses Swish. A visitor has no account and no password. |
| Item | One piece of clothing, one pair of shoes, one bag or one accessory, such as sunglasses. |
| Base | A clean picture of the visitor in plain clothes. Swish makes one base for each visitor. |
| Layer | A transparent picture of one item, cut to fit the base. |
| Clip | A mask that hides the part of a top or dress that shows outside a jacket. |
| Tags | The facts about an item: name, category, colours, pattern, formality, warmth and fit. |
| Clean picture | The item without its background. The closet shows it. |
| Job | One slow task that runs in the background. |

## The full system

One Node.js process serves the web app, the API and the job queue. A second process does the heavy image work.

```mermaid
flowchart LR
  subgraph Browser
    web["React web app"]
  end
  subgraph Fly["One Fly Machine in Virginia, US (iad)"]
    api["Fastify server"]
    queue["Job queue"]
    pixels["Image worker process"]
    model["Clothes segmentation model"]
    subgraph Volume["3 GB volume at /data"]
      db[("SQLite database")]
      files[("Picture files")]
    end
  end
  subgraph OpenAI
    luna["gpt-6-luna reads items"]
    sol["gpt-6.2-sol styles outfits"]
    flare["gpt-image-2.6-flare draws"]
  end
  web -->|"HTTPS"| api
  api --> db
  api --> files
  api -->|"suggest outfits"| sol
  api -->|"judge a swap"| luna
  db -->|"waiting jobs"| queue
  queue -->|"results"| db
  queue -->|"results"| files
  queue -->|"read an item"| luna
  queue -->|"make a base or layer"| flare
  queue --> pixels
  pixels --> model
```

The design has these limits:

- Swish must run on one machine. The database, the pictures and the queue are all on that machine.
- A deploy can stop the site for a short time.
- The segmentation model runs on our machine. It costs no money for each picture.

## Where the code is

| Folder or file | Job |
|---|---|
| `web/src/screens` | The screens: landing, start, Today, Closet and "Should I buy this?" |
| `web/src/kit` | Shared parts: state, API calls, the outfit preview, controls and motion |
| `shared/types.ts` | The types that the server and the web app share |
| `server/index.ts` | Starts the store, the server and the job queue |
| `server/app.ts` | API routes, request limits and errors |
| `server/sessions.ts` | Cookies and private links |
| `server/store.ts` | SQLite tables and picture files |
| `server/jobs.ts` | The job queue |
| `server/budget.ts` | The daily AI spend limit |
| `server/closet.ts`, `server/outfits.ts` | Photos, items, suggestions and saved outfits |
| `server/ai` | Item reading, the AI stylist and the backup rules |
| `server/tryon` | Bases, layers and all image work |

`server/contracts.ts` defines the interfaces for the stylist and the try-on code. The tests use fake versions of both, so they do not call OpenAI.

## From the first photo to the first outfit

The visitor does not wait for one task to finish before the next task. The body photo and the clothes go through the queue at the same time.

```mermaid
sequenceDiagram
  actor V as Visitor
  participant W as Web app
  participant S as Server
  participant Q as Job queue
  participant O as OpenAI
  V->>W: Chooses a body photo
  W->>W: Makes the photo smaller
  W->>S: POST /api/photo
  S->>Q: Adds a base job
  S-->>W: 202 Accepted
  V->>W: Chooses photos of clothes
  W->>S: POST /api/items for each photo
  S->>Q: Adds a read job for each item
  par Base
    Q->>O: Makes the base
    O-->>Q: Picture
  and Clothes
    Q->>O: Reads each item
    O-->>Q: Tags
  end
  Q->>Q: Adds a layer job for each item
  loop Every 2 seconds while a job is not finished
    W->>S: GET /api/state
    S-->>W: Current state
  end
  W->>S: GET /api/suggestions
  S-->>W: Outfits
  Q->>O: Makes each layer
  O-->>Q: Picture
  W->>V: Shows the outfit on the photo
```

In one test on a Mac with 5 items and real AI, all previews were ready after about 57 seconds.

## The job queue

The queue is a table in SQLite. The server looks for waiting jobs every 250 ms.

There are five kinds of job:

| Kind | Result | Approximate cost |
|---|---|---|
| `read` | Tags for one item | Less than $0.01 |
| `base` | The base and its plain clothes | $0.035 |
| `cut` | The clean picture, cut from the visitor's photo on our server | Free |
| `iron` | A better clean picture: ironed, straight and complete | $0.031 |
| `layer` | One layer, and a clip for a jacket | $0.04 |

```mermaid
stateDiagram-v2
  [*] --> waiting: Upload or change
  waiting --> working: A slot is free and there is budget
  working --> ready: Success
  working --> waiting: Error, with tries left
  working --> failed: Third error, or a bad photo
  failed --> waiting: Visitor tries an item again
  ready --> [*]
```

These rules control the queue:

- Swish runs a maximum of 3 jobs at the same time.
- One visitor can use a maximum of 2 of those slots.
- Swish makes only one base at a time.
- A job gets a maximum of 3 tries. A bad photo fails immediately, because a second try cannot help.
- A layer job starts only after the base is ready and the item has tags.
- If the server restarts, all `working` jobs go back to `waiting`.
- If an item changes during a job, Swish discards the old result.

## From a photo to a clean picture

```mermaid
flowchart TD
  A["Photo or screenshot"] --> B["OpenAI finds the items, their tags and their positions"]
  B --> C{"More than one product picture?"}
  C -->|Yes| D["Cut the screenshot into one photo for each item"]
  C -->|No| E["Turn the photo if the item is on its side"]
  D --> F["Cut out the item on our server"]
  E --> F
  F --> G{"Is it a clean shop photo?"}
  G -->|Yes| H["Keep the cut-out"]
  G -->|No| I["OpenAI: iron the item and lay it flat"]
  I --> J["Cut out the ironed item"]
```

- A screenshot of past orders can give a maximum of 10 items. Swish does not keep the screenshot.
- Ironing happens last, so it does not delay the previews. Until then, the closet shows the cut-out.
- If ironing fails, the cut-out stays. If the cut-out fails, the photo stays. The item works in all cases.
- An ironed picture is a new picture. Small details, such as a seam or the exact shade, can be different from the real item.
- A layer always starts from the visitor's photo, not from the ironed picture.
- "Should I buy this?" does not iron the item, because the visitor does not own it yet. The `iron` job waits as `held`. It starts when the visitor adds the item to the closet.

## The time to wait

`GET /api/state` includes `waitSeconds`. The server adds the usual time for each job that the visitor still needs, and a part of the time for the jobs of other visitors. It is an estimate. After an upload is finished, the visitor can close Swish and the work continues.

## How the try-on works

Swish does not ask OpenAI for a new picture of each outfit. It asks for one picture of each item. Then it cuts the item from that picture and keeps it as a layer.

This has two results:

- A change of outfit is almost instant, because the browser only changes the layers.
- The face stays the same in all outfits, because the face comes from the base.

### Make the base

```mermaid
flowchart TD
  A["Body photo"] --> B["Find the person, face and shoes"]
  B --> C{"One person, whole body, face large enough?"}
  C -->|No| D["Tell the visitor what to change"]
  C -->|Yes| E["Crop the photo around the person"]
  E --> F["OpenAI: standing pose, grey T-shirt, light trousers, white shoes"]
  F --> G["Find the clothes and the head"]
  G --> H["Save the base"]
  G --> I["Save the plain top, bottom and shoes as layers"]
```

The prompt tells OpenAI to copy the face and hair and not to improve them. Swish cannot guarantee an exact copy.

### Make a layer

```mermaid
flowchart TD
  A["Base picture and item photo"] --> B["OpenAI: put this item on this person"]
  B --> C["Align the new picture with the base"]
  C --> D["Find the item in the new picture"]
  D --> E{"Is it a jacket?"}
  E -->|No| G["Cut the item"]
  E -->|Yes| F["Remove the bright shirt, add a shadow, make a clip"]
  F --> G
  G --> H["Remove the head from the layer"]
  H --> I["Save the layer"]
```

For a jacket, the prompt asks for a bright magenta or green shirt below it. Swish then removes that colour. Thus the visitor can wear any top with the jacket.

### Show the outfit

The browser puts the layers on the base in this order:

```mermaid
flowchart LR
  base["Base"] --> shoes["Shoes"] --> kind{"Dress?"}
  kind -->|Yes| dress["Dress"] --> jacket["Jacket"]
  kind -->|No| bottom["Bottom"] --> top["Top"] --> jacket
```

- If the outfit has no top, bottom or shoes, the browser uses the plain ones from the base.
- If the outfit has a jacket, the browser uses its clip on the top or dress.
- Bags and accessories have no layer. Swish never changes the face. Today includes these items and clothes still being prepared in the row of buttons below the photo. Other screens show them beside the visitor.
- The browser loads all pictures of the new outfit before it shows them. Thus the visitor does not see half an outfit.

On Today, the photo fills the top of a phone or the left side of a wide screen. The browser extends the empty sides of the studio background to fill the panel. All the layers share one frame, including when the visitor enlarges the outfit. The full-screen dialog keeps the close button in place as the photo zooms and returns focus when it closes. Without a base, Today lays out the clothes instead.

Finding an outfit uses the same space as the photo. Below it, Today leaves room for the whole sentence and the kit’s `Wait` message. While the photo or clothes are being prepared, `Wait` uses `waitSeconds` from the server and says whether Swish can close. The photo stays the same size across suggestions.

## How Swish chooses outfits

AI is the stylist. It sees the clothes and the person, and it makes the outfits. The code checks each answer.

```mermaid
flowchart TD
  A["Items in the closet that are not in the wash"] --> D{"Is there AI budget?"}
  D -->|Yes| E["AI sees a small picture of each item and the base picture of the visitor"]
  E --> F["AI makes up to 8 outfits and writes one sentence for each"]
  F --> V{"Can the visitor wear it?"}
  V -->|Yes| H["Show the outfits"]
  V -->|"No outfit is valid, or the call failed"| G["Rules make the outfits"]
  D -->|No| G
  G --> H
```

The instructions for the stylist are in `server/ai/stylist.ts`. They tell it to:

- Start each outfit from an idea, and use 2 or 3 colours.
- Choose colours near the face that suit the visitor's own colouring. A fixed table of colour pairs cannot do this.
- Balance loose and neat items, and keep the items at the same level of formality.
- Examine each outfit again before it answers.
- Write about the clothes only, and never about the visitor's body, skin, hair, age or face.

The code accepts an outfit only if all of these are true:

- Each item is in the closet and is not in the wash.
- There is a dress, or a top and a bottom. There is not more than one item of each category.
- The visitor did not wear it today or in the last 2 days.

If one sentence breaks the copy rules, Swish uses a sentence from the rules. Swish does not store anything about the visitor's colouring.

The stylist gets a limit of 14 words for one sentence. The server rejects sentences longer than 130 characters.

After a swap, Today reuses the sentence from a matching suggestion. For any other outfit, `useOutfits` stores a sentence from `opinion()` immediately so the visitor can save the outfit. It shows “Checking the outfit…” and waits 600 ms after the last swap before calling `api.getOpinion`. The answer replaces the stored sentence. If the request fails, Today shows the sentence from the rules. Changing the outfit or occasion or leaving Today cancels the timer and discards late replies.

Swish keeps AI answers in memory until the end of the UTC day. The same question does not cost money again. It does not keep answers from the rules, so the next visit can ask the AI again.

The rules are in `shared/style.ts`. They compare colour, light and dark, fit, pattern, formality and warmth. They also set the order of the items to swap, because that must be immediate.

We wrote the instructions ourselves. We examined these public stylist skills for ideas: [fashion-skill](https://github.com/googlarz/fashion-skill), [clawic/skills](https://github.com/clawic/skills), [EngineeredPromptLibrary](https://github.com/princemanjee/EngineeredPromptLibrary) and [STYLA](https://github.com/Khushi1310-nayak/STYLA).

## How "Should I buy this?" decides

The AI stylist sees the new item and the closet. It gives the good outfits and the similar items. Then it decides, and it gives the fact that decided it in one sentence. The screen shows that sentence below the answer.

```mermaid
flowchart TD
  A["Photo of the new item"] --> B["AI reads the tags"]
  B --> C["AI makes good outfits with this item and the closet"]
  B --> D["AI finds items in the closet that do the same job"]
  C --> E{"AI decides: does it add something useful to this closet?"}
  D --> E
  E -->|Yes| F["We'd buy it"]
  E -->|No| G["We'd skip it"]
```

If the AI is not available, the rules decide. They say yes if the item makes 3 outfits and there are fewer than 2 similar items. In a small closet, the item needs only as many outfits as there are items to wear it with.

For the rules, an item is similar if it has the same category, colour family and pattern, and almost the same formality.

A new item is in the `checking` list until the visitor saves it. A visitor can check one item at a time. The next check removes the last one.

## Data

```mermaid
erDiagram
  visitors ||--o{ sessions : "opens with"
  visitors ||--o{ photos : has
  visitors ||--o{ items : has
  visitors ||--o{ outfits : "saves or wears"
  visitors ||--o{ jobs : "waits for"
  visitors ||--o{ spend : uses
  photos ||--o{ layers : "fits"
  items ||--o| layers : "has"
  photos ||--o{ jobs : "base, layer"
  items ||--o{ jobs : "read, layer"
  visitors {
    text id
    text linkHash
  }
  items {
    text id
    text image
    text clean
    text list "closet, wishlist or checking"
    text tags
    int inWash
    int version
  }
  photos {
    text id
    text base
    text reference
  }
  layers {
    text image
    text clip
  }
  outfits {
    text itemIds
    text reason
    int saved
    text wornOn
  }
  jobs {
    text kind
    text status
    int attempts
  }
  spend {
    text day
    text kind
    int micros
  }
```

The database keeps the names of the picture files. The pictures are in `/data/files`. If a database change fails, Swish deletes the new pictures. It deletes old pictures only after the change is safe.

Swish deletes the original body photo after it makes the base, or after the base job fails. It keeps the base.

## How the web app stays current

- One store in `web/src/kit/state.ts` keeps the full state.
- The web app asks for new state every 2 seconds, but only while a job is not finished and the page is visible.
- When the visitor makes a change, the screen changes immediately. The web app then sends the changes in order.
- If the server refuses a change, only that change goes back.

## Privacy and safety

**Session.** The first visit makes a random secret in a cookie. The database keeps only a hash of the secret. Scripts on the page cannot read the cookie.

**Private link.** A visitor can make a link to open the closet on a different device. Anyone with that link can see and change the closet. A new link stops the old link.

**Pictures.** The server sends a picture only to its owner.

**Uploads.** The server accepts JPEG, PNG and WebP up to 15 MB. It cannot open most HEIC photos and asks for a different format. It makes a new JPEG from each upload.

**Logs.** The server removes text that looks like a key, a link or photo data from its error logs.

This is the data that goes to OpenAI:

| Task | Data |
|---|---|
| Read an item | The item photo |
| Suggest outfits, judge a new item or a swap | Small pictures, names and categories of the items, the occasion and the base picture |
| Make a base | The cropped body photo |
| Iron an item | The item photo |
| Make a layer | The base picture and the item photo |

The OpenAI key is only on the server. The image worker process does not get the key.

## Limits

| Limit | Value |
|---|---|
| AI spend for all visitors | $10 for each UTC day (`DAILY_AI_USD`) |
| Image jobs for one visitor | 100 for each UTC day |
| Stylist questions for one visitor | 100 for each UTC day |
| Requests from one IP address | 300 each minute, and 3,000 each minute for pictures |
| New sessions from one IP address | 10 each hour |

The spend limit is an estimate. Before each job, Swish reserves money for it. The real bill can be a little more than the limit.

When the budget is empty, the visitor cannot add photos. Ready previews still work, and the rules still suggest outfits.

## Deploy

```mermaid
flowchart LR
  A["fly deploy"] --> B["Docker build"]
  B --> C["Download the segmentation model"]
  B --> D["Build the web app"]
  C --> E["One image"]
  D --> E
  E --> F["Replace the Fly Machine"]
  V[("Volume with the database and pictures")] --> F
```

- The live site is <https://swish-closet.fly.dev>.
- `fly.toml` sets the region, the memory and the contact address on the privacy page.
- `OPENAI_API_KEY` is a Fly secret. It is not in the image or in Git.
- The machine has 2 GB of memory. The image worker alone needs about 800 MB, and 1 GB was not sufficient.
- The machine has 8 shared CPUs. On 1 shared CPU, Fly slowed the image work, and 3 items needed about 98 seconds. On 8 shared CPUs, they needed about 44 seconds.
- The machine always runs, so jobs can finish after the visitor closes the page.
- A deploy does not change the volume.
- `scripts/backup.ts` copies the database and the pictures together. No schedule runs it now.

The [README](../README.md) has the commands.

## When to change this design

| Signal | Change |
|---|---|
| The volume is almost full | Make the volume larger, or move the pictures to object storage |
| Visitors wait a long time for previews | Put the image worker on its own machine |
| One machine is not sufficient for the traffic | Move from SQLite to a database that many machines can share |
| Visitors lose their closets | Add accounts |
