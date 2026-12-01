import PublicPage from '@/components/site/PublicPage';
import HomeHero from '@/components/home/HomeHero';
import HomeAudience from '@/components/home/HomeAudience';
import HomeServices from '@/components/home/HomeServices';
import HomeFeaturedWork from '@/components/home/HomeFeaturedWork';
import HomeProcess from '@/components/home/HomeProcess';
import HomeShowcase from '@/components/home/HomeShowcase';
import HomeTeam from '@/components/home/HomeTeam';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import HomeFaq from '@/components/home/HomeFaq';
import HomeCta from '@/components/home/HomeCta';

// Public design system v1 (locked, docs/06-design.md "Public design system v1"): PublicPage + Section tones.
// Rhythm: paper, paper, teal (Services), muted (Work), teal (Process), paper, muted (Reviews), paper, teal CTA card.
export default function HomeView() {
    return (
        <PublicPage>
            <HomeHero />
            <HomeAudience />
            <HomeServices />
            <HomeFeaturedWork />
            <HomeProcess />
            <HomeShowcase />
            {/* Hidden until real people are added in lib/site-config.js */}
            <HomeTeam />
            <HomeTestimonials />
            <HomeFaq />
            <HomeCta />
        </PublicPage>
    );
}
