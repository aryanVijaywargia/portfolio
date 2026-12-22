
export interface Project {
  name: string;
  type: string[];
  tech: TECH[];
  url: string;
  repository: string;
  description: string;
  content: string;
  featuredImage: string;
  year: string;
}

export enum TECH {
  typescript = "TypeScript",
  vercel = "Vercel",
  nextjs = "Next.js",
  reactjs = "React.js",
  tailwindcss = "Tailwind CSS",
  prisma = "Prisma",
  planetscale = "PlanetScale",
  trpc = "TRPC",
  jsdom = "JSDOM",
}

export enum PORTFOLIO {
  pre = "Projects",
  heading = "Some Things I've Built",
};


export const PROJECTS: Project[] = [];
