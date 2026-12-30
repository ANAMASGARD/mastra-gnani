import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  outputFileTracingRoot: path.resolve(process.cwd(), '..'),
  serverExternalPackages: ['@mastra/core', 'mastra-gnani'],
  devIndicators: false,
  experimental: { cpus: 2 },
};
export default config;
