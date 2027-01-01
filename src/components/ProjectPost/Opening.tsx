import { useContext, type MouseEvent } from "react";
import { FlightContext } from "./Surface";
import { Picture } from "./Frame";
import type { Story, PostVariant } from "./types";
import styles from "./post.module.css";

function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
  event.preventDefault();
  const destination = document.getElementById(id);
  if (!destination) return;
  destination.focus({ preventScroll: true });
  destination.scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}

function Contents({ story }: { story: Story }) {
  return <nav className={styles.contents} aria-label="In this project">
    {story.chapters.map(({ id, title, image, portrait }) =>
      <a key={id} href={"#" + id} data-post-still="" onClick={event => jump(event, id)}>
        {image && <picture>
          {portrait && <source media="(min-width: 821px) and (min-aspect-ratio: 11/10)" srcSet={portrait.src} />}
          <Picture shot={image} />
        </picture>}
        <span>{title} <span aria-hidden="true">↓</span></span>
      </a>)}
  </nav>;
}

function Preview({ story }: { story: Story }) {
  const flight = useContext(FlightContext)!;
  return <div className={styles.screen} data-post-screen="">
    <Picture shot={story.cover} />
    <button type="button" aria-label="Pause preview" onClick={event => {
      event.currentTarget.setAttribute("aria-label", flight.togglePreview() ? "Resume preview" : "Pause preview");
    }} />
  </div>;
}

export function Opening({ story, variant }: { story: Story; variant: PostVariant }) {
  return <header className={styles.opening}>
    <div className={styles.heading}>
      <h1 id="post-heading"><span data-post-title="">{story.title}</span></h1>
      <p><span data-post-credit="">{story.subtitle}</span></p>
    </div>
    {story.intro && <div className={styles.intro}>{story.intro}</div>}
    <Preview story={story} />
    {variant === "C" && <Contents story={story} />}
  </header>;
}
