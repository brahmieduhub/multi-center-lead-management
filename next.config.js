// next.config.js – enable raw import of .md files for Turbopack
/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable the asset source loader for markdown files
  webpack(config, { isServer }) {
    // Add a rule to treat .md files as raw source strings
    config.module.rules.push({
      test: /\.md$/,
      type: 'asset/source',
    });
    return config;
  },
  // Ensure TypeScript picks up the custom module declarations
  // (no additional config needed beyond the .d.ts file)
};

module.exports = nextConfig;
