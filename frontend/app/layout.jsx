// app/layout.jsx

import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { AUTH_HINT_SCRIPT } from '@/lib/auth-hint';
import Script from "next/script";
import "./globals.css";
import LayoutWrapper from '@/components/LayoutWrapper';
import Providers from './providers';
import JsonLd from '@/components/JsonLd';
import { organizationSchema, websiteSchema, faqSchema } from '@/lib/schemas';
import { SITE_URL } from '@/lib/site';

// Inter: UI/body face built for screens (tall x-height, clear at small sizes).
// JetBrains Mono: technical labels; distinct 0/O and 1/l/I.
const inter = Inter({
    variable: "--font-inter",
    subsets: ["latin"],
    display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
    variable: "--font-jetbrains-mono",
    subsets: ["latin"],
    display: "swap",
});

// Bricolage Grotesque: display face for large headings only (h1/h2, >= 30px). Body stays Inter.
const bricolage = Bricolage_Grotesque({
    variable: "--font-bricolage",
    subsets: ["latin"],
    display: "swap",
});

// The on-screen keyboard shrinks the layout (Chrome/Android), so pinned composers stay visible.
// Zoom stays enabled: inputs use 16px text on phones, so iOS doesn't zoom in on focus.
export const viewport = {
    width: 'device-width',
    initialScale: 1,
    interactiveWidget: 'resizes-content',
};

export const metadata = {
    metadataBase: new URL(SITE_URL),

    title: {
        default:  "Dr Python Solutions | Custom Web Scraping & APIs",
        template: "%s | Dr Python Solutions",
    },

    description:
        "Hire expert Python engineers for industrial-grade web scraping, high-velocity API development, and scalable e-commerce data architectures. 150+ projects delivered.",

    keywords: [
        "hire python developer",
        "web scraping service",
        "django e-commerce developer",
        "API development service",
        "price monitoring system",
        "python automation expert",
        "web scraping company",
        "e-commerce development service",
    ],

    authors: [{ name: "Somir Chandra Dash", url: SITE_URL }],
    creator: "Somir Chandra Dash",

    openGraph: {
        type:        "website",
        url:         SITE_URL,
        siteName:    "Dr Python Solutions",
        locale:      "en_US",
        title:       "Dr Python Solutions | Production-Grade Software Engineering",
        description: "Industrial-grade web scraping, high-velocity API ecosystems, and premium e-commerce data architectures built for maximum scale.",
        images: [{
            url:    "/images/og-image.png",
            width:  1200,
            height: 630,
            alt:    "Dr Python Solutions",
        }],
    },

    twitter: {
        card:        "summary_large_image",
        title:       "Dr Python Solutions | Custom Web Scraping & APIs",
        description: "Industrial-grade web scraping, high-velocity API ecosystems, and premium e-commerce data architectures built for maximum scale.",
        images:      ["/images/og-image.png"],
    },

    robots: {
        index:     true,
        follow:    true,
        googleBot: {
            index:               true,
            follow:              true,
            "max-image-preview": "large",
        },
    },

    icons: {
        icon: '/logo/logo.png',
    },
};

export default function RootLayout({ children }) {
    // Combine standalone schemas into an item graph so Google maps your identity efficiently
    const schemaGraph = {
        "@context": "https://schema.org",
        "@graph": [
            organizationSchema,
            websiteSchema,
            faqSchema
        ]
    };

    return (
        <html
            lang="en"
            suppressHydrationWarning={true}
            data-scroll-behavior="smooth"
            className={`${inter.variable} ${jetbrainsMono.variable} ${bricolage.variable} h-full antialiased dark`}
        >
            <head>
                {/* Runs before first paint: marks <html data-auth="in"> when a login token is stored,
                    so the navbar shows an avatar placeholder instead of flashing "Sign in". */}
                <script dangerouslySetInnerHTML={{ __html: AUTH_HINT_SCRIPT }} />
                {/* Fixed Google Analytics to prevent build crashes */}
                <Script
                    src="https://www.googletagmanager.com/gtag/js?id=G-BLVNBL6E4B"
                    strategy="afterInteractive"
                />
                <Script id="google-analytics" strategy="afterInteractive">
                    {`
                        if (typeof window !== 'undefined') {
                            window.dataLayer = window.dataLayer || [];
                            function gtag(){window.dataLayer.push(arguments);}
                            gtag('js', new Date());
                            gtag('config', 'G-BLVNBL6E4B');
                        }
                    `}
                </Script>
            </head>

            <body
                className="font-sans antialiased bg-background text-foreground h-full"
                suppressHydrationWarning={true}
            >
                {/* Render everything as a unified identity graph */}
                <JsonLd data={schemaGraph} />

                <Providers>
                    <LayoutWrapper>
                        {children}
                    </LayoutWrapper>
                </Providers>
            </body>
        </html>
    );
}