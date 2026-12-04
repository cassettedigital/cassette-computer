/** CSS modules, as the host app's bundler (Next) compiles them: a map of class names. */
declare module "*.module.css" {
  const classes: { readonly [key: string]: string };
  export default classes;
}

/**
 * The one thing the kit reads from its host's build: whether it is a development build, for the checks a part runs on
 * itself while someone builds with it (ActionRow's give-way rule). The host's bundler writes the value in; the kit
 * carries no Node types, so this names it (design wave 1a's lesson: the kit's own tsc couldn't name `process`).
 */
declare var process: { env: { NODE_ENV?: string } };
