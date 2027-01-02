# Writing a project story

Edit [folio2026.tsx](./stories/folio2026.tsx) to change the article in all four previews. The gallery supplies the title, credit and film. Keep the slug identical to the project slug.

- Use `intro` for a short opening.
- Each entry in `chapters` gets a heading and a unique `id`. Its `children` can contain any JSX. Move, add or delete entries to change the reading order. Preview C builds its chapter links from this array.
- For a still, put its source, dimensions and alt text in a `Shot`. Use `<Picture shot={image} />` inside a figure. Put two pictures inside `<div data-pair="">` for a responsive pair. Use `data-inset=""` on a figure for a narrower image.
- `<Sequence src={path} poster={image} caption={caption} />` adds a silent clip with controls over the image. Include frame count and rate (e.g. `frames={112} fps={30}`) to display the duration before loading the video. The timeline steps through individual frames at the specified rate, defaulting to 30 fps.
- A chapter's optional `image` and `portrait` supply the contents thumbnails. The chapter body can use different media.

Compare the inline player on [the skull transition](/lab/case/folio-2026?reader=H&player=C). Keys 1–3 switch between controls over the film, a time ruler and a filmstrip. H hides or restores the switcher. A uses the same controls as the published article. B and C only change the timeline for `passage.mp4` in the lab. Its 112 frames at 30 fps and the twelve thumbnails in `passage-strip.webp` belong to this cut.

Open [the reader comparison](/lab/case?reader=H) and use 1, 2, 3 or 4 before opening Folio 2026. E keeps the original signature, F aligns it with the article and G puts a smaller signature across from the Projects link. H aligns the article with a compact signature. The chevron and the name are one button to return to the gallery. The active project shifts right in the list or up in the horizontal phone layout. Projects without stories open an in-place preview using the gallery film, crop and caption. The reader shares the slider’s video textures, including all three panels of Galactic Reborn. The name, Escape and browser history return to the selected project in the gallery.

All four views bend the text and media together. The [published reader](/projects/folio-2026) uses H with the line masks from the home page. Pick [Curl](/projects/folio-2026?reader=H&reveal=0) for just the bend or [Quote](/projects/folio-2026?reader=H&reveal=quote) to light up existing text as it moves into view.

Switch projects in the [published reader](/projects/folio-2026) with a click, a tap or the keyboard. The default [Roll](/lab/case/folio-2026?reader=H&reveal=1&turn=roll) moves the column up or down according to the order in the index. The lab also offers [Wipe](/lab/case/folio-2026?reader=H&reveal=1&turn=wipe), which opens the next image from the selected title. Both keep the header in place and use the same reveal for the new copy. Reduced motion and the HTML fallback switch projects immediately.

[The earlier transitions](/lab/case?variant=A) still use 1, 2, 3 and 4. Each accepts a direct link such as `/lab/case/folio-2026?variant=C`.

On the main site, Folio 2026 opens in the centered reader at [/projects/folio-2026](/projects/folio-2026). The other gallery entries retain their external destinations.

[Preview D](/lab/case?variant=D) keeps the film and copy in one centered column. The project title remains the article’s `h1` and uses the type scale of Featured Projects. Chapter headings follow the lead employer name in Experience, the paragraphs follow About me, and the space between chapters follows the main section spacing. The reader takes those sizes from the current page layout, including its phone and tablet adjustments.
