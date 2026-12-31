import { projectsData } from "@/data/content";

export const project = projectsData.find(item => item.slug === "controller-configurator")!;
export const live = "https://r3f-controller-configurator-2025.vercel.app/";
