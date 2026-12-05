import { readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = new Map();

async function bundle(path) {
  const absolute = resolve(root, path);
  if (modules.has(absolute)) return modules.get(absolute).id;

  const id = 'module' + modules.size;
  const module = { id, source: '' };
  modules.set(absolute, module);
  let source = await readFile(absolute, 'utf8');
  const imports = [...source.matchAll(/^import\s+\{([^}]+)\}\s+from\s+'([^']+)';\s*$/gm)];
  for (const [statement, names, dependency] of imports) {
    const imported = await bundle(resolve(dirname(absolute), dependency));
    source = source.replace(statement, `const {${names}} = ${imported};\n`);
  }
  const names = [];
  source = source.replace(/^export (const|function) (\w+)/gm, (_, kind, name) => {
    names.push(name);
    return kind + ' ' + name;
  });
  if (/^\s*(import|export)\b/m.test(source)) {
    throw new Error('Unsupported module syntax in ' + relative(root, absolute));
  }
  module.source = `const ${id} = (() => {\n// ${relative(root, absolute)}\n${source}\nreturn { ${names.join(', ')} };\n})();`;
  // Emit dependencies before their importer, including shared dependencies.
  modules.delete(absolute);
  modules.set(absolute, module);
  return id;
}

await bundle('src/main.js');
const template = await readFile(resolve(root, 'src/index.html'), 'utf8');
const css = await readFile(resolve(root, 'src/styles.css'), 'utf8');
const js = [...modules.values()].map(module => module.source).join('\n\n');
const html = template
  .replace('<!-- STYLE -->', () => `<style>\n${css}</style>`)
  .replace('<!-- SCRIPT -->', () => `<script>\n'use strict';\n(() => {\n${js}\n})();\n</script>`);
await writeFile(resolve(root, 'pixel_clash_2d.html'), html);
console.log(`Built pixel_clash_2d.html (${Buffer.byteLength(html)} bytes)`);
