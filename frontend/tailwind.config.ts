import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        hbdDark: '#04101c',
        hbdCard: '#0b1626',
        hbdBorder: '#1e293b',
        hbdIndigo: '#5033e0',
        hbdRed: '#ef4444',
        hbdAmber: '#f59e0b',
        hbdGreen: '#22c55e',
        hbdCyan: '#38bdf8',
      },
      fontFamily: {
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        sans: ['var(--font-sans)', 'Arial', 'Helvetica', 'sans-serif'],
      },
      boxShadow: {
        glowIndigo: '0 0 16px rgba(80,51,224,0.4)',
        glowRed: '0 0 16px rgba(239,68,68,0.30)',
        glowAmber: '0 0 16px rgba(245,158,11,0.30)',
        glowGreen: '0 0 16px rgba(34,197,94,0.30)',
      },
    },
  },
  plugins: [],
};
export default config;
