/** `bun build --compile` arguments for release binaries and their CI check. */
export function bunCompileArgs(options: {
  /** Omit to build for this machine. */
  target?: string;
  version: string;
  outfile: string;
}): string[] {
  return [
    "build",
    "--compile",
    ...(options.target ? [`--target=${options.target}`] : []),
    // Otherwise the binary reads .env and bunfig.toml (whose `preload` runs
    // code) from whatever directory the user runs it in.
    "--no-compile-autoload-dotenv",
    "--no-compile-autoload-bunfig",
    "--loader=.md:text",
    "--define",
    `__VANTA_VERSION__=${JSON.stringify(options.version)}`,
    "--outfile",
    options.outfile,
    "src/cli.ts",
  ];
}
