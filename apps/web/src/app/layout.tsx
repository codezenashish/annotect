import { Annotect } from "@annotect/react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Annotect | UI feedback for React",
  description: "Inspect, annotate, and share UI feedback from your React development workspace. Try the live Annotect demo and read the setup and API guides.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Annotect demo persistence={false} projectKey="annotect-marketing" />
      </body>
    </html>
  );
}
