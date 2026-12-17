"use client";

import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@repo/design-system/components/ui/accordion";
import { getDictionary } from "@repo/internationalization/client";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";

export function HelpClient() {
    const { dictionary } = getDictionary();
    const helpCopy = dictionary.apps.app.pages.common.help;

    return (
        <>
            <Header page={helpCopy.title} />
            <Container
                header={
                    <PageHeader
                        description={helpCopy.subtitle}
                        title={helpCopy.title}
                    />
                }
                width="narrow"
            >
                <Accordion
                    aria-label={helpCopy.faqLabel}
                    className="w-full"
                    collapsible
                    type="single"
                >
                    {helpCopy.faq.map((item) => (
                        <AccordionItem key={item.id} value={item.id}>
                            <AccordionTrigger>{item.question}</AccordionTrigger>
                            <AccordionContent className="max-w-[70ch] text-pretty text-muted-foreground text-sm leading-6">
                                {item.answer}
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            </Container>
        </>
    );
}
