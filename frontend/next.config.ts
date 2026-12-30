import type { NextConfig } from 'next';
const config: NextConfig = {poweredByHeader:false,serverExternalPackages:['@libsql/client'],turbopack:{root:process.cwd()}};
export default config;
