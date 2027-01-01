# Writing a project story

Edit [folio2026.tsx](./stories/folio2026.tsx) to change the article in all four previews. The gallery supplies the title, credit and film. Keep the slug identical to the project slug.

- Use `intro` for a short opening.
- Each entry in `chapters` gets a heading and a unique `id`. Its `children` can contain any JSX. Move, add or delete entries to change the reading order. Preview C builds its chapter links from this array.
- For a still, put its source, dimensions and alt text in a `Shot`. Use `<Picture shot={image} />` inside a figure. Put two pictures inside `<div data-pair="">` for a responsive pair. Use `data-inset=""` on a figure for a narrower image.
- `<Sequence src={path} poster={image} caption={caption} />` adds a silent clip with playback controls.
- A chapter's optional `image` and `portrait` supply the contents thumbnails. The chapter body can use different media.

Open [the gallery](/lab/case?variant=A) and use 1, 2, 3 or 4 to compare the transitions. Only Folio 2026 opens the reader. Each preview also accepts a direct link such as `/lab/case/folio-2026?variant=C`. Escape and browser history return to the same project when opened from the gallery.

On the main site, Folio 2026 opens in the centered reader at [/projects/folio-2026](/projects/folio-2026). The other gallery entries retain their external destinations.

[Preview D](/lab/case?variant=D) keeps the film and copy in one centered column. The project title remains the article’s `h1` and uses the type scale of Featured Projects. Chapter headings follow the lead employer name in Experience, the paragraphs follow About me, and the space between chapters follows the main section spacing. The reader takes those sizes from the current page layout, including its phone and tablet adjustments.
