"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
// Import the markdown file as raw text (Next.js supports the ?raw suffix)
import guide from "@/USAGE_GUIDE.md?raw";

export default function HelpPage() {
  return (
    <div className="prose mx-auto p-4 max-w-4xl">
      <ReactMarkdown>{guide}</ReactMarkdown>
    </div>
  );
}
