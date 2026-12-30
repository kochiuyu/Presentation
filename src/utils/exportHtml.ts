import { build, type Plugin } from 'vite';

const download = 'Presentation.html';
const text = (source: string | Uint8Array) =>
  typeof source === 'string' ? source : new TextDecoder().decode(source);

// Build the blank file from the same reviewed code as the site. No browser DOM,
// saved classroom data, network-loaded fonts or external scripts go into it.
export function generateStandaloneHtml(html: string, js: string, css: string): string {
  const offline = html
    .replace('<html lang="en">', '<html lang="en" data-standalone>')
    .replace('<head>', '<head>\n    <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; worker-src blob:; font-src data:; base-uri \'none\'; form-action \'none\'">')
    .replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/, '<!-- inline app -->')
    .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/, '<!-- inline styles -->');
  if (!offline.includes('data-standalone') || !offline.includes('<!-- inline app -->') ||
      !offline.includes('<!-- inline styles -->') || /<(script|link)\b[^>]*\b(src|href)=/i.test(offline)) {
    throw new Error('Check the HTML entry point before exporting a standalone file.');
  }
  // Use replacement callbacks so dollar sequences in compiled code are literal.
  return offline
    .replace('<!-- inline styles -->', () => '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>')
    .replace('<!-- inline app -->', () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>');
}

export function classroomPages(): Plugin {
  return {
    name: 'classroom-pages',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        const files = Object.values(bundle);
        const scripts = files.filter(file => file.type === 'chunk');
        const styles = files.filter(file => file.type === 'asset' && file.fileName.endsWith('.css'));
        const script = scripts[0];
        const style = styles[0];
        if (page?.type !== 'asset' || scripts.length !== 1 || script.imports.length ||
            script.dynamicImports.length || styles.length !== 1 || style.type !== 'asset') {
          throw new Error('The standalone classroom needs a single self-contained script and stylesheet.');
        }
        const html = text(page.source);
        const source = generateStandaloneHtml(html, script.code, text(style.source));
        this.emitFile({ type: 'asset', fileName: download, source });
        this.emitFile({ type: 'asset', fileName: '404.html', source: html });
      },
    },
    // Keep Download HTML useful when developing with the Vite server, too.
    configureServer(server) {
      server.middlewares.use('/' + download, async (_request, response, next) => {
        try {
          const output = await build({ build: { write: false }, logLevel: 'error' });
          const result = Array.isArray(output) ? output[0] : output;
          const file = 'output' in result && result.output.find(item => item.fileName === download);
          if (!file || file.type !== 'asset') throw new Error('Missing standalone page.');
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(file.source);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
