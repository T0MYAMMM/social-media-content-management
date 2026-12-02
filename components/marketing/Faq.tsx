"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Section, Eyebrow } from "./Section";
import { useT } from "@/lib/i18n/provider";

const FAQS = ["owns", "metaApp", "model", "platforms", "autopost", "times"] as const;

export function Faq() {
  const c = useT().landing.faq;
  return (
    <Section className="reveal">
      <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <Eyebrow>{c.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
          <p className="mt-4 text-muted-foreground">{c.body}</p>
        </div>

        <Accordion type="single" collapsible className="w-full">
          {FAQS.map((key, i) => (
            <AccordionItem key={key} value={`item-${i}`} className="border-border/60">
              <AccordionTrigger className="text-left text-base font-medium hover:no-underline">
                {c.items[key].q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {c.items[key].a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </Section>
  );
}
