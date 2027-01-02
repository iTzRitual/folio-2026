import type { Story } from "../types";
import { Picture, Sequence } from "../Frame";
import { projectsData } from "@/data/content";

const project = projectsData.find(item => item.slug === "folio-2026")!;
const folder = "/media/projects/folio-2026/story/";
export const passage = { src: folder + "passage.mp4", frames: 112, fps: 30 };
const shot = (name: string, alt: string, width = 1840, height = 1150) => ({
  src: folder + name + ".webp", alt, width, height,
});
const skull = shot("skull", "The glass skull sits between the two halves of my name.");
const day = shot("day", "The same glass skull on the light version of the homepage.", 1760, 1100);
const phone = shot("phone", "On a phone, the skull sits above my surname.", 450, 924);
const ribbon = shot("ribbon", "A curved strip of projects. Titles follow the bottom of each frame.", 1760, 1100);
const portrait = shot("portrait", "The ribbon bends vertically on a phone.", 450, 924);
const glass = shot("glass", "A glimpse of the room in the fragments of the skull.", 1440, 900);
const signal = shot("signal", "A thin band of colour breaking through shards of glass.", 1440, 900);
const room = shot("room", "The monitor, records, keyboard and skateboard in my 3D studio.");
const files = shot("files", "My projects and documents inside Finder on the CRT.", 1590, 940);

export const folio2026: Story = {
  slug: project.slug,
  title: project.title,
  subtitle: project.contribution,
  role: project.role,
  year: project.year,
  cover: { src: project.preview, width: 1440, height: 900, alt: "An earlier version of Folio 2026" },
  link: { href: project.link, label: "Source code" },
  intro: <p>I wanted to build a site you could read in a minute and spend an hour playing with. The trick was letting you do both on the same screen.</p>,
  chapters: [
    {
      id: "type",
      title: "Two copies of every line",
      image: skull,
      portrait: phone,
      children: <>
        <p>Try selecting the caption under a project. The letters bend with the image, but you can copy them just like the text in this paragraph.</p>
        <p>I draw the visible letters in WebGL. A second copy lives in HTML for selection, search and screen readers. Getting the two to wrap in exactly the same place took a surprising amount of work.</p>
        <figure>
          <div data-pair="">
            <Picture shot={day} />
            <Picture shot={phone} />
          </div>
          <figcaption>Same name, different line break. On a phone the skull gets the space above my surname.</figcaption>
        </figure>
      </>,
    },
    {
      id: "ribbon",
      title: "Bending the list",
      image: ribbon,
      portrait,
      children: <>
        <p>The first version had a list and a floating preview. I kept moving the mouse across the names just to see what was there. So I put the previews out in the open.</p>
        <figure>
          <div data-pair="">
            <Picture shot={ribbon} />
            <Picture shot={portrait} />
          </div>
          <figcaption>On smaller screens the ribbon turns through ninety degrees. You keep scrolling down.</figcaption>
        </figure>
        <p>At first the titles sat on a straight line. The further a project curved away, the less its label seemed to belong to it. Now the image and the words follow the same curve.</p>
      </>,
    },
    {
      id: "glass",
      title: "A few frames early",
      image: signal,
      children: <>
        <p>I used to cut gameplay montages. My favourite part was finding a detail in one shot that could lead you into the next.</p>
        <Sequence {...passage} poster={glass} caption="Hold the skull and the room appears, first in the glass, then through the CRT." />
        <p>There’s a moment when the page has almost disappeared and the monitor is just a thin line of light. That’s where I wanted you to recognise the shape of the screen.</p>
      </>,
    },
    {
      id: "room",
      title: "After the last scroll",
      image: room,
      children: <>
        <p>The room started as a way to show my desk. Then I thought about what I’d do if I walked up to someone else’s. I’d probably look through their records first.</p>
        <figure><Picture shot={room} /></figure>
        <p>There’s a CV you can pick up, a collection of records you can take out of their sleeves and a skatepark that unfolds across the desk. If you skip straight here, you can still find the work on the monitor.</p>
        <figure data-inset=""><Picture shot={files} /><figcaption>Finder, running on the monitor inside the page.</figcaption></figure>
      </>,
    },
  ],
};
