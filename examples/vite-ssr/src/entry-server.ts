export async function render(pathname: string): Promise<string> {
  return `<main data-ssr="vite"><h1>Nitrox + Vite SSR</h1><p>Rendered path: <code>${pathname}</code></p></main>`;
}
