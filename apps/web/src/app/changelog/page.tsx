import type { Metadata } from "next";
import Link from "next/link";
import Changelog from "../../../../../CHANGELOG.md";

export const metadata: Metadata = {
  title: "Changelog | Annotect",
  description: "Release notes for Annotect.",
};

export default function ChangelogPage() {
  return (
    <div className="changelog-page fixed inset-0 overflow-y-auto bg-background text-foreground">
      <main className="changelog mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 sm:py-14">
        <Link href="/" className="mb-5 inline-block text-sm text-muted-foreground underline-offset-4 hover:underline">
          Back to docs
        </Link>
        <Changelog />
      </main>
    </div>
  );
}
