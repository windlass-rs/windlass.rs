// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

import { GITHUB_ORG, SITE_REPO } from './src/consts.ts';

export default defineConfig({
  site: 'https://windlass.rs',
  integrations: [
    starlight({
      title: 'Windlass',
      description:
        'A Rust kernel for local-first apps where every capability is a typed action, callable the same way by people, the CLI and coding agents.',
      favicon: '/favicon.svg',
      head: [{ tag: 'meta', attrs: { name: 'theme-color', content: '#0A0B0D' } }],
      social: [{ icon: 'github', label: 'GitHub', href: GITHUB_ORG }],
      editLink: { baseUrl: `${SITE_REPO}/edit/main/` },
      components: {
        SiteTitle: './src/components/SiteTitle.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
      },
      customCss: [
        '@fontsource-variable/geist',
        '@fontsource-variable/geist-mono',
        './src/styles/starlight.css',
      ],
      expressiveCode: {
        themes: ['min-dark', 'min-light'],
        styleOverrides: {
          borderRadius: '6px',
          borderColor: ({ theme }) => (theme.type === 'dark' ? '#23252b' : '#e4e5e8'),
          codeFontFamily: 'var(--wl-font-mono)',
          codeFontSize: '0.8125rem',
          uiFontFamily: 'var(--wl-font)',
          codeBackground: ({ theme }) => (theme.type === 'dark' ? '#121317' : '#f6f7f8'),
          textMarkers: {
            insBackground: 'rgb(242 183 5 / 0.08)',
            insBorderColor: 'rgb(242 183 5 / 0.6)',
            insDiffIndicatorColor: '#F2B705',
            markBackground: 'rgb(139 144 154 / 0.12)',
            markBorderColor: 'rgb(139 144 154 / 0.5)',
          },
          frames: {
            shadowColor: 'transparent',
            terminalBackground: ({ theme }) => (theme.type === 'dark' ? '#121317' : '#f6f7f8'),
            terminalTitlebarBackground: ({ theme }) => (theme.type === 'dark' ? '#121317' : '#f6f7f8'),
            terminalTitlebarBorderBottomColor: ({ theme }) => (theme.type === 'dark' ? '#23252b' : '#e4e5e8'),
            terminalTitlebarDotsOpacity: '0.25',
            editorTabBarBackground: ({ theme }) => (theme.type === 'dark' ? '#0a0b0d' : '#ffffff'),
            editorActiveTabBackground: ({ theme }) => (theme.type === 'dark' ? '#121317' : '#f6f7f8'),
            editorActiveTabIndicatorTopColor: '#F2B705',
            editorTabBarBorderBottomColor: ({ theme }) => (theme.type === 'dark' ? '#23252b' : '#e4e5e8'),
          },
        },
      },
      sidebar: [
        { label: 'Start here', items: ['introduction', 'principles', 'apps', 'security'] },
        {
          label: 'Concepts',
          items: [
            'concepts/actions',
            'concepts/approvals',
            'concepts/products',
            'concepts/events-and-jobs',
            'concepts/secrets',
            'concepts/mcp',
            'concepts/daemon',
            'concepts/desktop-app',
            'concepts/generated-docs',
          ],
        },
        { label: 'Guides', items: ['build-an-app', 'app-mesh'] },
        { label: 'Project', items: ['roadmap', 'contributing'] },
      ],
    }),
  ],
});
