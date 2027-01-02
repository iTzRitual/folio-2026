import { useLayoutEffect, useRef } from "react";
import { projectsData } from "@/data/content";
import { arrowOutline } from "@/lib/rail/lettering";
import { Opening } from "./Opening";
import { BackMark, Masthead } from "./Masthead";
import type { PostVariant, Story } from "./types";
import styles from "./post.module.css";

const arrow = arrowOutline.map(([x, y]) => `${x},${-y}`).join(" ");

function ProjectLink({ link }: { link: NonNullable<Story["link"]> }) {
  return <a href={link.href} target="_blank" rel="noopener noreferrer">
    {link.label}
    <span aria-hidden="true">
      <svg viewBox="-0.5 -0.5 1 1" width="1em" height="1em" fill="currentColor">
        <polygon points={arrow} />
      </svg>
    </span>
  </a>;
}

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

type Props = { variant: PostVariant; story: Story; active: string; select: (slug: string) => void; back: () => void };

export function Article({ variant, story: original, active, select, back }: Props) {
  const article = useRef<HTMLElement>(null);
  const story = active === original.slug ? original : teaser(active) ?? original;
  useLayoutEffect(() => {
    const dialog = article.current!.closest("dialog")!;
    if (!dialog.open) return;
    dialog.scrollTop = 0;
  }, [active]);

  return <>
    {variant === "D" ? <Masthead back={back} active={story.slug} select={select} /> : <div className={styles.bar}>
      <Return back={back} />
      {story.role && <span>{story.role}{story.year && " · " + story.year}</span>}
      {story.link && <ProjectLink link={story.link} />}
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
          {variant === "D" && story.link && <ProjectLink link={story.link} />}
        </footer>
      </div>
    </article>
  </>;
}
