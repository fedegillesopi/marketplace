import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ["var(--font-heading)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
      },
      colors: {
        primary: {
          main: "#0B5D4B",
          dark: "#063A30",
          light: "#D6EBE3",
        },
        text: {
          primary: "#063A30",
          secondary: "#5B6B64",
          hint: "whitesmoke",
        },
        sand: {
          DEFAULT: "#E9DCC3",
          line: "#D9CDB4",
        },
        cream: "#FAF6EE",
        saffron: {
          DEFAULT: "#F2A316",
          foreground: "#2A1B02",
        },
        others: {
          white: "#ffffff",
          black: "#000000",
          "grey-50": "#dbdbdb",
          "grey-100": "#b6b6b6",
          "grey-200": "#929292",
          "grey-300": "#6d6d6d",
          "grey-400": "#494949",
          "grey-500": "#242424",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: {
            DEFAULT: "hsl(var(--sidebar-primary))",
            foreground: "hsl(var(--sidebar-primary-foreground))",
          },
          accent: {
            DEFAULT: "hsl(var(--sidebar-accent))",
            foreground: "hsl(var(--sidebar-accent-foreground))",
          },
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      spacing: {
        "space-0": "4px",
        "space-1": "8px",
        "space-2": "16px",
        "space-3": "24px",
        "space-4": "32px",
        "space-5": "40px",
        "space-6": "48px",
        "space-7": "56px",
        "space-8": "64px",
        "space-9": "72px",
        "space-10": "80px",
      },
      fontSize: {
        "h1": ["68px", { lineHeight: "110%", fontWeight: "500" }],
        "h2": ["36px", { lineHeight: "100%", fontWeight: "700" }],
        "h3": ["40px", { lineHeight: "105%", fontWeight: "600" }],
        "h4": ["28px", { lineHeight: "100%", fontWeight: "700" }],
        "h5": ["28px", { lineHeight: "115%", fontWeight: "700" }],
        "subtitle-1": ["20px", { lineHeight: "100%", fontWeight: "300" }],
        "subtitle-2": ["16px", { lineHeight: "100%", fontWeight: "300" }],
        "body-1": ["16px", { lineHeight: "135%", fontWeight: "300" }],
        "overline": ["14px", { lineHeight: "120%", fontWeight: "300" }],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "1": "8px",
        "2": "16px",
        "3": "24px",
      },
    },
  },
  plugins: [
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("tailwindcss-animate"),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("@tailwindcss/container-queries"),
  ],
} satisfies Config;
