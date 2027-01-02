import { useLayoutEffect, useRef } from "react";
import { projectsData } from "@/data/content";
import { Opening } from "./Opening";
import { BackMark, Masthead } from "./Masthead";
import type { PostVariant, Story } from "./types";
import styles from "./post.module.css";

function Return({ back }: { back: () => void }) {
  return <button type="button" onClick={back} className={styles.back}>
    <BackMark />
    Featured Projects
  </button>;
}

function teaser(slug: string): Story | undefined {
  const project = projectsData.find(item => item.slug === slug);
  if (!project) return;
  return {
    slug,
    title: project.title,
    subtitle: project.contribution,
    cover: { src: project.preview, width: 1280, height: 800, alt: project.name },
    intro: <p>{project.caption}</p>,
    chapters: [],
    link: { label: project.link.includes("youtu") ? "Watch video" : "View on GitHub", href: project.link },
  };
}

type Props = { variant: PostVariant; stories: readonly Story[]; story: Story; active: string; select: (slug: string) => void; back: () => void };

export function Article({ variant, stories, story: original, active, select, back }: Props) {
  const article = useRef<HTMLElement>(null);
  const story = stories.find(item => item.slug === active) ?? teaser(active) ?? original;
  useLayoutEffect(() => {
    const dialog = article.current!.closest("dialog")!;
    if (!dialog.open) return;
    dialog.scrollTop = 0;
  }, [active]);

  return <>
    {variant === "D" ? <Masthead back={back} active={story.slug} select={select} /> : <div className={styles.bar}>
      <Return back={back} />
      {story.role && <span>{story.role}{story.year && " · " + story.year}</span>}
      {story.link && <a href={story.link.href} target="_blank" rel="noopener noreferrer">
        {story.link.label} <span aria-hidden="true">↗</span>
      </a>}
    </div>}
    <article ref={article} id="reading-column" className={styles.story} aria-labelledby="post-heading">
      <Opening variant={variant} story={story} preview={story !== original} />
      <div className={styles.chapters}>
        {story.chapters.map(({ id, title, children }) =>
          <section key={id} aria-labelledby={id}>
            <h2 id={id} tabIndex={-1}>{title}</h2>
            <div className={styles.prose}>{children}</div>
          </section>)}
        <footer>
          <Return back={back} />
          {variant === "D" && story.link && <a href={story.link.href} target="_blank" rel="noopener noreferrer">
            {story.link.label} <span aria-hidden="true">↗</span>
          </a>}
        </footer>
      </div>
    </article>
  </>;
}
