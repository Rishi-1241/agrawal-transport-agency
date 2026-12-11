import path from 'node:path';
export default {
  output: 'standalone',
  serverExternalPackages: ['exceljs'],
  webpack(config) { config.resolve.alias['@'] = path.resolve('.'); return config; },
};
