export const siteConfig = {
  githubUrl: "https://github.com/CrunchyBrunch",
  linkedinUrl: "https://www.linkedin.com/in/brooksestadt/",
  email: "brooksestadt80@gmail.com",
  schoolEmail: "bce5138@psu.edu",
  resumePath: "/brooks-estadt-resume.pdf",
} as const;

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Add the repository base path, when there is one, to a path on this site. */
export function withBasePath(path: string): string {
  return path.startsWith("/") ? `${base}${path}` : path;
}
