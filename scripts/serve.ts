// `npm start`: builds the site and serves it on this computer, as GitHub Pages would.

import { build } from "./build.ts";
import { startStaticServer } from "./static-server.ts";

const DEFAULT_PORT = 8137;

const { url } = await startStaticServer(await build(), Number(process.env.PORT ?? DEFAULT_PORT));
console.log(`Solder Web: ${url}`);
