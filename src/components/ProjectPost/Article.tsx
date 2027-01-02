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

type Props = { variant: PostVariant; story: Story; back: () => void };

export function Article({ variant, story, back }: Props) {
  return <>
    {variant === "D" ? <Masthead back={back} /> : <div className={styles.bar}>
      <Return back={back} />
      {story.role && <span>{story.role}{story.year && " · " + story.year}</span>}
      {story.link && <a href={story.link.href} target="_blank" rel="noopener noreferrer">
        {story.link.label} <span aria-hidden="true">↗</span>
      </a>}
    </div>}
    <article className={styles.story} aria-labelledby="post-heading">
      <Opening variant={variant} story={story} />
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
