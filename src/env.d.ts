declare namespace App {
  interface Locals {
    userId: string | null;
  }
}

interface ImportMetaEnv {
  readonly PUBLIC_CLERK_PUBLISHABLE_KEY?: string;
  readonly TRAVIZ_NODE_SERVER?: boolean;
  readonly TRAVIZ_BUILD_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "server-only" {}

declare module "virtual:traviz-inline-script/*" {
  const inlineScript: string;

  export default inlineScript;
}
