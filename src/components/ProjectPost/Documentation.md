# Writing a project story

Edit [folio2026.tsx](./stories/folio2026.tsx) to change the article in all four previews. The gallery supplies the title, credit and film. Keep the slug identical to the project slug.

- Use `intro` for a short opening.
- Each entry in `chapters` gets a heading and a unique `id`. Its `children` can contain any JSX. Move, add or delete entries to change the reading order. Preview C builds its chapter links from this array.
- For a still, put its source, dimensions and alt text in a `Shot`. Use `<Picture shot={image} />` inside a figure. Put two pictures inside `<div data-pair="">` for a responsive pair. Use `data-inset=""` on a figure for a narrower image.
- `<Sequence src={path} poster={image} caption={caption} />` adds a silent clip with playback controls.
- A chapter's optional `image` and `portrait` supply the contents thumbnails. The chapter body can use different media.

Open [the reader comparison](/lab/case?reader=F) and use 1, 2 or 3 before opening Folio 2026. E keeps the original signature, F aligns it with the article and G puts a smaller signature across from the Projects link. Toggle Reveal to compare line animation on the next visit. A direct link such as `/projects/folio-2026?reader=F&reveal=1` opens the same view. Escape and browser history return to the same project.

[The earlier transitions](/lab/case?variant=A) still use 1, 2, 3 and 4. Each accepts a direct link such as `/lab/case/folio-2026?variant=C`.

On the main site, Folio 2026 opens in the centered reader at [/projects/folio-2026](/projects/folio-2026). The other gallery entries retain their external destinations.

[Preview D](/lab/case?variant=D) keeps the film and copy in one centered column. The project title remains the article’s `h1` and uses the type scale of Featured Projects. Chapter headings follow the lead employer name in Experience, the paragraphs follow About me, and the space between chapters follows the main section spacing. The reader takes those sizes from the current page layout, including its phone and tablet adjustments.
