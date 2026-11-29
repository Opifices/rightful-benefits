import type { Passage } from '../domain/pack';

declare const publicBrand: unique symbol;

/**
 * Text that may be sent to the cloud (class U). It can only be built from official
 * passages, official texts an editor pastes, or fixed templates; never from a profile.
 * The gateway still scans it for private values at run time (R2).
 */
export type PublicText = string & { readonly [publicBrand]: true };

const brand = (text: string): PublicText => text as PublicText;

export const publicFromPassage = (passage: Passage): PublicText =>
  brand(`${passage.article}. ${passage.summary}${passage.quote ? `\nOriginal text: "${passage.quote}"` : ''}`);

/** An official text pasted by a rule editor from a registered source. */
export const officialText = (text: string): PublicText => brand(text);

/** The only shape a public news question can take. */
export const newsQuestion = (programName: string, requirementTitle: string, article: string): PublicText =>
  brand(`What has changed recently in Spain about the ${programName} rule "${requirementTitle}" (Ley 19/2021, ${article})? Cite official sources.`);

/** Fixed official excerpts, not household input. Original Spanish is intentional. */
export const PUBLIC_LAW_DEMO = {
  prior: 'Artículo 11.2. Se apreciará que concurre este requisito cuando el promedio mensual del conjunto de ingresos y rentas anuales computables [...] correspondientes al ejercicio anterior [...] sea inferior, al menos en 10 euros, a la cuantía mensual de la renta garantizada.',
  current: 'Artículo 11.5. Cuando no se reúna el requisito de vulnerabilidad económica en el ejercicio anterior, se podrá solicitar desde el 1 de abril hasta el 31 de diciembre del año en curso [...] en aquellos supuestos en los que la situación de vulnerabilidad económica haya sobrevenido durante el año en curso.',
} as const;
export const publicCloudDemoText = (): PublicText => brand(PUBLIC_LAW_DEMO.current);
