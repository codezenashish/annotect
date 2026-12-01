const repositoryUrl = "https://github.com/codezenashish/visor";
const sourceUrl = `${repositoryUrl}/blob/main`;

export interface DocsLink {
  id: string;
  label: string;
}

export const docsSections: readonly DocsLink[] = [
  { id: "overview", label: "Overview" },
  { id: "about", label: "About" },
  { id: "installation", label: "Installation" },
  { id: "features", label: "Features" },
  { id: "integrations", label: "Integrations" },
  { id: "api", label: "API" },
  { id: "contributing", label: "Contributing" },
];

export const docsResources = [
  { label: "Changelog", href: `${sourceUrl}/CHANGELOG.md` },
  { label: "Roadmap", href: `${sourceUrl}/docs/ROADMAP.md` },
  { label: "GitHub", href: repositoryUrl },
];
