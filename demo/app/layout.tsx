import '@fontsource-variable/space-grotesk/index.css';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import './style.css';
export const metadata = {
  title: 'Tara • Gnani AI × Mastra',
  description: 'Ask a travel question by voice and follow up in English or Hindi.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
