import Link from 'next/link';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { faqSchema } from '@/lib/schemas';
import SectionHeading from '@/components/site/SectionHeading';

// Same questions as the FAQPage JSON-LD in lib/schemas.js, so what search engines
// see and what visitors read never drift apart.
const faqs = faqSchema.mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text }));

export default function HomeFaq() {
    return (
        <section id="faq">
            <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 md:py-28 lg:grid-cols-12 lg:px-8">
                <div className="lg:col-span-4">
                    <SectionHeading index="06" label="FAQ" title="Price and timing">
                        Anything else? Ask in the{' '}
                        <Link href="/contact" className="font-medium text-brand-ink underline underline-offset-4">
                            contact form
                        </Link>{' '}
                        and you&apos;ll get a straight answer.
                    </SectionHeading>
                </div>
                <Accordion type="single" collapsible defaultValue="faq-0" className="lg:col-span-8">
                    {faqs.map((f, i) => (
                        <AccordionItem key={f.q} value={`faq-${i}`}>
                            <AccordionTrigger className="py-6 text-base font-semibold text-foreground hover:no-underline md:text-lg">
                                {f.q}
                            </AccordionTrigger>
                            <AccordionContent className="max-w-prose text-base leading-relaxed text-muted-foreground">
                                {f.a}
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            </div>
        </section>
    );
}
