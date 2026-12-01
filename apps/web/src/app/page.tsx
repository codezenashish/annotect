import { DocsShell } from "@/components/docs/docs-shell";
import Overview from "@/content/docs/overview.mdx";
import About from "@/content/docs/about.mdx";
import Installation from "@/content/docs/installation.mdx";
import Features from "@/content/docs/features.mdx";
import Integrations from "@/content/docs/integrations.mdx";
import ApiReference from "@/content/docs/api.mdx";
import Contributing from "@/content/docs/contributing.mdx";

export default function HomePage() {
  return (
    <DocsShell>
      <Overview />
      <About />
      <Installation />
      <Features />
      <Integrations />
      <ApiReference />
      <Contributing />
    </DocsShell>
  );
}
