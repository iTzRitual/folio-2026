import type { experienceData } from "@/data/content";
import styles from "./employerName.module.css";

type Props = {
    item: typeof experienceData[number];
    readingOffset?: number;
};

export function EmployerName({ item, readingOffset }: Props) {
    if (!("href" in item)) return item.company;
    return (
        <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${item.company} (opens in a new tab)`}
            className={`scene-focus ${styles.link}`}
            data-reading-section={readingOffset === undefined ? undefined : "experience"}
            data-reading-offset={readingOffset}
        >
            {item.company}
        </a>
    );
}
