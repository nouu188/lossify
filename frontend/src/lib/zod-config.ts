/**
 * By default zod turns schemas into code with new Function, which the page's security policy forbids. It keeps its
 * settings in this object and takes what is there when it loads, so main.tsx imports this before any page. Without
 * zod's own `config`: that would bring a part of zod into the first load of every page.
 */
Object.assign(globalThis, { __zod_globalConfig: { jitless: true } })
