import { useWorkVariant } from "@/context/WorkPreviewContext";
import Image from "next/image";
import {
    bioData,
    bioImage,
    bioOpening,
    achievementsData,
    educationData,
    thesisAppendix,
    courseTopics,
    experienceData,
    hasProjectStory,
    projectsData,
    skillsData,
} from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { EmployerName } from "../EmployerName";

export function NoJsDetails() {
    const openWork = useWorkVariant();
    return (
        <section className="w-full max-w-275 px-4 pb-16 sm:px-8 sm:pb-24">
            <div className="mb-12">
                <h3 className="w-full border-b border-(--border) pb-2 text-left text-3xl font-black text-(--text-primary)">
                    {DETAILS_SECTION_HEADINGS.experience}
                </h3>
                <ul className="mt-6 grid gap-x-12 gap-y-8 font-karla font-light md:grid-cols-2">
                    {experienceData.map((item) => (
                        <li
                            key={item.company}
                            className="text-left text-(--text-body) first:col-span-full last:col-span-full"
                        >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <Image src={item.logo} width={40} height={40} className="size-8 sm:size-10" unoptimized alt="" />
                                <h4 className="text-lg tracking-tight text-(--text-primary)"><EmployerName item={item} /></h4>
                                <span className="ml-auto whitespace-nowrap text-sm">{item.duration}</span>
                            </div>
                            {"story" in item ? (
                                <p className="mt-4 max-w-[32em] text-xl leading-snug tracking-tight sm:text-2xl">
                                    {item.story.map(part => (
                                        <span key={part.focus}>
                                            {part.lead} <span className="whitespace-nowrap text-(--text-primary)">{part.focus}
                                                {"year" in part && <sup className="ml-1 text-sm text-(--text-hint)"><span className="sr-only"> in </span>{part.year}</sup>}
                                            </span>{" "}
                                        </span>
                                    ))}
                                </p>
                            ) : (
                                <p className="mt-1 pl-10 sm:pl-12">
                                    {item.position}{"note" in item && ` ${item.note}`}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="mb-12">
                <h3 className="w-full border-b border-(--border) pb-2 text-left text-3xl font-black text-(--text-primary)">
                    {DETAILS_SECTION_HEADINGS.projects}
                </h3>
                <ul className="mt-4 space-y-3">
                    {projectsData.map((item) => (
                        <li
                            key={item.name}
                            className="text-left text-lg leading-relaxed font-karla text-(--text-body)"
                        >
                            -{" "}
                            <a
                                href={item.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-(--text-hint) underline-offset-4 transition-colors hover:text-(--text-primary)"
                            >
                                {item.name}
                            </a>
                            {"litepaper" in item && (
                                <a
                                    href={item.litepaper}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="ml-4 underline decoration-(--text-hint) underline-offset-4 hover:text-(--text-primary)"
                                >
                                    Litepaper
                                </a>
                            )}
                            {openWork !== "B" && (
                                <p className="mt-1 max-w-[32em] text-base font-light leading-snug">
                                    {openWork === "D" && !hasProjectStory(item.slug) ? item.contribution
                                        : openWork === "E" || hasProjectStory(item.slug) ? item.credit : item.caption}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="mb-12">
                <h3 className="w-full border-b border-(--border) pb-2 text-left text-3xl font-black text-(--text-primary)">
                    {DETAILS_SECTION_HEADINGS.achievements}
                </h3>
                <ul className="mt-4 space-y-3">
                    {achievementsData.map((achievement) => (
                        <li
                            key={achievement.name}
                            className="text-left text-lg leading-relaxed font-karla text-(--text-body)"
                        >
                            <div className="flex items-center gap-3">
                                <Image src={experienceData[1].logo} alt="" width={38} height={38} unoptimized />
                                {achievement.name} · {achievement.year}
                            </div>
                            <strong>{achievement.rank}</strong> · {achievement.recognition} ·{" "}
                            <a
                                href={achievement.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-(--text-hint) underline-offset-4 transition-colors hover:text-(--text-primary)"
                            >
                                {achievement.project} ↗
                            </a>
                            <p>{achievement.description}</p>
                        </li>
                    ))}
                </ul>
            </div>

            <div className="mb-12 text-left font-karla font-light">
                <h3 className="mb-5 text-3xl text-(--text-primary)">{DETAILS_SECTION_HEADINGS.skills}</h3>
                <dl className="grid gap-5">
                    {skillsData.map(entry => (
                        <div key={entry.focus} className="grid gap-1 md:grid-cols-2 md:text-lg">
                            <dt className="text-(--text-primary)">{entry.focus}</dt>
                            <dd className="text-(--text-body)">{entry.line}</dd>
                        </div>
                    ))}
                </dl>
            </div>

            <div className="mb-12">
                <h3 className="w-full border-b border-(--border) pb-2 text-left text-3xl font-black text-(--text-primary)">
                    {DETAILS_SECTION_HEADINGS.education}
                </h3>
                <ul className="mt-4 space-y-3">
                    {educationData.map((item) => (
                        <li
                            key={`${item.institution}-${item.degree}`}
                            className="text-left text-lg leading-relaxed font-karla text-(--text-body)"
                        >
                            <h4>{item.field} · {item.degree} · {item.year}</h4>
                            <p>Specialization in {item.specialization}</p>
                            <p>{item.institution} · {item.grade} / 5.00{item.honors && " · With honors"}</p>
                            <a href={"/theses/" + item.file + ".pdf#page=" + item.entry} className="underline underline-offset-4">
                                {item.title} (PDF · PL)
                            </a>
                            {item.id === "master" && (
                                <p className="mt-2">
                                    <a className="underline underline-offset-4" href={thesisAppendix.href} target="_blank" rel="noopener noreferrer">
                                        {thesisAppendix.label} · {thesisAppendix.project.title} ↗
                                    </a>
                                    {" "}{thesisAppendix.description}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="mb-12">
                <h3 className="w-full border-b border-(--border) pb-2 text-left text-3xl font-black text-(--text-primary)">
                    {DETAILS_SECTION_HEADINGS.courses.replace("\n", " ")}
                </h3>
                {courseTopics.map(topic => (
                    <div className="mt-6" key={topic.name}>
                        <h4 className="text-xl">{topic.name} {topic.teacher && <small>with {topic.teacher}</small>}</h4>
                        <ul className="mt-2 space-y-2">
                            {topic.courses.map(item => (
                                <li key={item.title} className="flex items-baseline justify-between gap-4">
                                    <span>
                                        {item.href ? <a href={item.href} className="underline">{item.title}</a> : item.title}
                                        {!topic.teacher && <small className="block">{item.issuer}</small>}
                                    </span>
                                    <span className="shrink-0">{item.date}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>

            <div className="mb-36 grid grid-cols-[29%_1fr] items-start gap-x-[6%] gap-y-5 text-left font-karla font-light text-(--text-body) md:grid-cols-[minmax(0,18rem)_1fr] md:gap-y-7 md:text-lg">
                <Image
                    src={bioImage.src}
                    alt={bioImage.alt}
                    width={960}
                    height={1280}
                    className="row-span-2 h-auto w-full self-center md:row-span-4 md:self-start"
                />
                <h3 className="text-3xl tracking-tight text-(--text-primary) md:text-4xl">
                    {DETAILS_SECTION_HEADINGS.bio}
                </h3>
                <p className="contents max-w-[28.5em] leading-snug md:block">
                    <span>{bioOpening[0]}</span>{" "}
                    <span className="col-span-full">{bioOpening[1]}</span>
                </p>
                {bioData.slice(1).map(paragraph => (
                    <p
                        key={paragraph}
                        className="col-span-full max-w-[28.5em] leading-snug whitespace-pre-line md:col-start-2"
                    >
                        {paragraph}
                    </p>
                ))}
            </div>
        </section>
    );
}
