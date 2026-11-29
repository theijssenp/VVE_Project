/**
 * Bijdrageschema-service — blok G05 (spec §6.5, §5.3, M5 · AC5.2–AC5.5 ·
 * tests #5–#7).
 *
 * Van begroting naar bedrag per eenheid per periode, op drie manieren:
 *
 *   1. `uit_begroting` (§5.3): jaarbedrag(e) = Σ over begrotingsregels r van
 *      verdeel(bedrag_r, sleutel_r)[e]; daarna periodebedrag(e) =
 *      verdeel(jaarbedrag(e), gelijke delen over N perioden) — de tweede
 *      verdeling opnieuw de grootste-restmethode, zodat het verschil van
 *      enkele centen in de eerste maanden valt, niet als sluitpost in december
 *      (§5.3, test #4-geest). Splitsing exploitatie/reserve over de
 *      `is_reservefonds`-vlag van de begrotingsregels (§5.3-tail).
 *
 *   2. `vast_bedrag` (overname): handmatige periodebedragen; het jaarbedrag
 *      wordt daaruit afgeleid. De begroting dient alleen voor dekkingsanalyse:
 *      `dekkingstekort` = begrotingstotaal − som van de jaarbedragen (test #6,
 *      AC5.2-tekst: "dekkingstekort € 1.240 per jaar" — hier in centen).
 *
 *   3. `vierkante_meters` (test #5-geest): totaalbedrag gedeeld door totaal
 *      m², maal m² per eenheid; de verdeling loopt via de §5.2-verdeler met
 *      m² als gewicht — factelijk methode 1 met één regel.
 *
 * **Test #7 (AC5.5):** het schema koppelt de sleutel *van het moment van
 * berekening*: het bewaart alleen de uitkomsten. Reeds gegenereerde nota's
 * (G06) verwijzen naar hun eigen bedragen; een later gewijzigde sleutel
 * verandert een nota nooit met terugwerkende kracht. De statusflow van het
 * schema volgt die van de begroting (zelfde enum).
 */

import { and, asc, desc, eq, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { Bedrag, grootsteRestVerdeler } from '@vve/domein';

import { begroting, begrotingsregel } from '../database/schema/begroting.js';
import { bijdrageSchema, bijdrageRegel } from '../database/schema/bijdrage.js';
import { boekjaar } from '../database/schema/boekjaar.js';
import { eigenaarschap } from '../database/schema/eigenaarschap.js';
import { persoon } from '../database/schema/persoon.js';
import { wooneenheid } from '../database/schema/wooneenheid.js';
import { maakAuditService } from '../gemeenschappelijk/audit/audit-service.js';
import { inTenantTransactie } from '../gemeenschappelijk/tenant/tenant-context.js';
import { InvoerFout, NietGevondenFout } from './boekhouding.js';
import { gewichten } from './verdeelsleutel-service.js';

export interface BijdrageRegelRij {
  readonly wooneenheidId: bigint;
  readonly code: string;
  readonly exploitatieCent: number;
  readonly reservefondsCent: number;
  readonly bron: 'berekend' | 'handmatig';
}

export interface Dekking {
  /** Begrotingstotaal dit jaar. */
  readonly begrotingCenten: number;
  /** Som van de jaarbedragen (periodebedragen × N) van het schema. */
  readonly bijdrageCenten: number;
  /** Positief = dekkingstekort, negatief = overschot (AC5.2-analyse). */
  readonly dekkingsverschilCenten: number;
}

export interface BijdrageOverzicht {
  readonly schema: {
    readonly id: bigint;
    readonly methode: string;
    readonly periodiciteit: string;
    readonly ingangsdatum: string;
    readonly status: string;
  };
  readonly regels: readonly BijdrageRegelRij[];
  /** De totaalsommen over alle eenheden (controle op de begroting). */
  readonly totaalPerPeriodeExploitatieCenten: number;
  readonly totaalPerPeriodeReservefondsCenten: number;
  /** Alleen bij `vast_bedrag`: de AC5.2-dekkingstekort-analyse. */
  readonly dekking: Dekking | null;
}

/** Eén regel van het vaststellingsscherm: nieuw naast oud (AC5.3). */
export interface EenheidVergelijking {
  readonly wooneenheidId: bigint;
  readonly code: string;
  /** Jaarbedragen in dit schema; null = nog geen regel. */
  readonly exploitatieCent: number | null;
  readonly reservefondsCent: number | null;
  /** Jaarbedrag (exploitatie + reserve) van het vorige vastgestelde schema. */
  readonly vorigJaarCent: number | null;
  /** Wie op de ingangsdatum de nota krijgt; null = geen eigenaar → geen nota. */
  readonly eigenaar: string | null;
}

export interface SchemaSamenvatting {
  readonly id: bigint;
  readonly boekjaarId: bigint;
  readonly jaar: number;
  readonly methode: string;
  readonly periodiciteit: string;
  readonly ingangsdatum: string;
  readonly status: string;
  readonly aantalRegels: number;
  readonly jaarTotaalCent: number;
}

/** Aantal perioden per jaar voor de periodiciteit (§5.3). */
export function periodenVan(periodiciteit: string): number {
  if (periodiciteit === 'kwartaal') return 4;
  if (periodiciteit === 'jaar') return 1;
  return 12;
}

export interface BijdrageService {
  /** Recomputeert de per-eenheid-bedragen volgens de methode van het schema. */
  herbereken(
    vveId: bigint,
    bijdrageSchemaId: bigint,
    doorPersoonId: bigint,
  ): Promise<{ regels: number; totaalExploitatieCenten: number; totaalReservefondsCenten: number }>;
  /** Vast_bedrag: handmatige periodebedragen per eenheid overschrijven. */
  zetVasteBedragen(
    vveId: bigint,
    bijdrageSchemaId: bigint,
    regels: readonly { wooneenheidId: bigint; exploitatieCent: number; reservefondsCent: number }[],
    doorPersoonId: bigint,
  ): Promise<void>;
  detail(
    vveId: bigint,
    bijdrageSchemaId: bigint,
  ): Promise<{
    schema: {
      id: bigint;
      methode: string;
      periodiciteit: string;
      ingangsdatum: string;
      status: string;
      boekjaarId: bigint;
    };
    regels: readonly BijdrageRegelRij[];
    dekking: Dekking | null;
    /** Alle actieve eenheden, met het vorige schema en de eigenaar ernaast. */
    eenheden: readonly EenheidVergelijking[];
    vorigSchemaId: bigint | null;
  }>;
  /** Alle schema's van de VvE, nieuwste eerst. */
  lijst(vveId: bigint): Promise<readonly SchemaSamenvatting[]>;
  /**
   * AC5.1: concept → vastgesteld. Onomkeerbaar; een wijziging wordt een nieuw
   * schema met een latere ingangsdatum (AC5.5).
   */
  vaststellen(
    vveId: bigint,
    bijdrageSchemaId: bigint,
    doorPersoonId: bigint,
  ): Promise<{ aantalRegels: number; jaarTotaalCent: number }>;
  /** Alleen een concept mag weg (een vergissing bij het aanmaken). */
  verwijder(vveId: bigint, bijdrageSchemaId: bigint, doorPersoonId: bigint): Promise<void>;
  maak(
    vveId: bigint,
    invoer: {
      boekjaarId: bigint;
      methode: 'uit_begroting' | 'vast_bedrag' | 'vierkante_meters';
      periodiciteit: 'maand' | 'kwartaal' | 'jaar';
      ingangsdatum: string;
    },
    doorPersoonId: bigint,
  ): Promise<{ id: bigint }>;
}

export function maakBijdrageService(config: { readonly db: NodePgDatabase }): BijdrageService {
  const { db } = config;
  const audit = maakAuditService({ db });

  return {
    async maak(vveId, invoer, doorPersoonId) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(invoer.ingangsdatum)) {
        throw new InvoerFout('Veld "ingangsdatum" moet de vorm YYYY-MM-DD hebben.');
      }
      const id = await inTenantTransactie(db, vveId, async (tx) => {
        const [jaar] = await tx
          .select({ id: boekjaar.id })
          .from(boekjaar)
          .where(sql`${boekjaar.id} = ${invoer.boekjaarId} AND ${boekjaar.vveId} = ${vveId}`)
          .limit(1);
        if (jaar === undefined) throw new NietGevondenFout('Boekjaar niet gevonden.');
        const [rij] = await tx
          .insert(bijdrageSchema)
          .values({
            vveId,
            boekjaarId: invoer.boekjaarId,
            methode: invoer.methode,
            periodiciteit: invoer.periodiciteit,
            ingangsdatum: invoer.ingangsdatum,
          })
          .returning({ id: bijdrageSchema.id });
        if (rij === undefined) throw new Error('bijdrage_schema-insert leverde geen id op');
        return rij.id;
      });
      await audit.registreer({
        vveId,
        persoonId: doorPersoonId,
        gebeurtenis: 'bijdrage.aangemaakt',
        categorie: 'financieel',
        onderwerpTabel: 'bijdrage_schema',
        onderwerpId: id,
        details: { methode: invoer.methode },
      });
      return { id };
    },

    async herbereken(vveId, bijdrageSchemaId, doorPersoonId) {
      const uitkomst = await inTenantTransactie(db, vveId, async (tx) => {
        const [schema] = await tx
          .select()
          .from(bijdrageSchema)
          .where(
            sql`${bijdrageSchema.vveId} = ${vveId} AND ${bijdrageSchema.id} = ${bijdrageSchemaId}`,
          )
          .limit(1);
        if (schema === undefined) throw new NietGevondenFout('Bijdrageschema niet gevonden.');
        if (schema.status !== 'concept') {
          throw new InvoerFout('Hербerekenen kan alleen zolang het schema concept is.');
        }

        const eenheden = await tx
          .select({
            id: wooneenheid.id,
            code: wooneenheid.code,
            breukdeelTeller: wooneenheid.breukdeelTeller,
            oppervlakteM2: wooneenheid.oppervlakteM2,
            stemmen: wooneenheid.stemmen,
          })
          .from(wooneenheid)
          .where(sql`${wooneenheid.vveId} = ${vveId}`)
          .orderBy(asc(wooneenheid.id));
        if (eenheden.length === 0) {
          throw new InvoerFout('Er zijn nog geen eenheden in deze VvE.');
        }

        const jaarPerEenheid = new Map<bigint, { exploitatie: number; reservefonds: number }>();

        if (schema.methode === 'uit_begroting') {
          // De begroting van dit boekjaar moet bestaan en vastgesteld óf
          // concept zijn (de berekening mag ook vóór vaststelling een
          // proefverdeling leveren — AC5.3 vergelijkt juist op het scherm).
          const [begrotingRij] = await tx
            .select({ id: begroting.id, status: begroting.status })
            .from(begroting)
            .where(
              sql`${begroting.vveId} = ${vveId} AND ${begroting.boekjaarId} = ${schema.boekjaarId}`,
            )
            .limit(1);
          if (begrotingRij === undefined) {
            throw new InvoerFout('Er is nog geen begroting voor dit boekjaar.');
          }
          const regels = await tx
            .select({
              bedragCent: begrotingsregel.bedragCent,
              isReservefonds: begrotingsregel.isReservefonds,
              verdeelsleutelId: begrotingsregel.verdeelsleutelId,
            })
            .from(begrotingsregel)
            .where(sql`${begrotingsregel.begrotingId} = ${begrotingRij.id}`);
          if (regels.length === 0) {
            throw new InvoerFout('De begroting van dit boekjaar heeft geen regels.');
          }

          // Per begrotingsregel: verdeel over de actieve eenheden via de
          // §5.2-verdeler, met de gewichten van G03 (live berekend).
          for (const r of regels) {
            const gewichtenMap = await gewichten(tx, vveId, r.verdeelsleutelId);
            const delen = grootsteRestVerdeler.verdeel(
              Bedrag.vanCenten(r.bedragCent),
              gewichtenMap,
            );
            for (const [eenheidId, bedrag] of delen) {
              const huidig = jaarPerEenheid.get(eenheidId) ?? { exploitatie: 0, reservefonds: 0 };
              if (r.isReservefonds) huidig.reservefonds += bedrag.centen;
              else huidig.exploitatie += bedrag.centen;
              jaarPerEenheid.set(eenheidId, huidig);
            }
          }
        } else if (schema.methode === 'vierkante_meters') {
          // Factelijk methode 1 met één regel: totaal ÷ totaal m² × m² (§5.3-
          // tekst bij methode 3). De totaal-eis: het totaal is hier opgegeven
          // als het exploitatietotaal van de begroting.
          const [begrotingRij] = await tx
            .select({ id: begroting.id })
            .from(begroting)
            .where(
              sql`${begroting.vveId} = ${vveId} AND ${begroting.boekjaarId} = ${schema.boekjaarId}`,
            )
            .limit(1);
          if (begrotingRij === undefined) {
            throw new InvoerFout('Er is nog geen begroting voor dit boekjaar.');
          }
          const [totaal] = await tx
            .select({ som: sql<number>`coalesce(sum(${begrotingsregel.bedragCent}), 0)::int` })
            .from(begrotingsregel)
            .where(sql`${begrotingsregel.begrotingId} = ${begrotingRij.id}`);
          const totaalCenten = totaal?.som ?? 0;
          const m2Map = new Map<bigint, number>();
          for (const e of eenheden) {
            const m2 = e.oppervlakteM2 ?? 0;
            if (m2 > 0) m2Map.set(e.id, m2);
          }
          const delen = grootsteRestVerdeler.verdeel(Bedrag.vanCenten(totaalCenten), m2Map);
          for (const [eenheidId, bedrag] of delen) {
            jaarPerEenheid.set(eenheidId, { exploitatie: bedrag.centen, reservefonds: 0 });
          }
        } else {
          // vast_bedrag: de handmatige regels staan er al (zetVasteBedragen);
          // herbereken is hier een no-op behalve de jaarbedragen afleiden.
          const vaste = await tx
            .select({
              wooneenheidId: bijdrageRegel.wooneenheidId,
              exploitatieCent: bijdrageRegel.exploitatieCent,
              reservefondsCent: bijdrageRegel.reservefondsCent,
            })
            .from(bijdrageRegel)
            .where(sql`${bijdrageRegel.bijdrageSchemaId} = ${bijdrageSchemaId}`);
          for (const r of vaste) {
            // De regels zijn al jaarbedragen (zoals overal in bijdrage_regel;
            // de nota-generatie deelt ze door het aantal perioden).
            jaarPerEenheid.set(r.wooneenheidId, {
              exploitatie: r.exploitatieCent,
              reservefonds: r.reservefondsCent,
            });
          }
          if (jaarPerEenheid.size === 0) {
            throw new InvoerFout(
              'Er zijn nog geen vaste bedragen ingevoerd (zetVasteBedragen eerst).',
            );
          }
        }

        // De tweede verdeling (§5.3): jaarbedrag → N perioden. Hier bewaren
        // we het jaarbedrag per eenheid; de periodeverdeling (grootste-rest
        // over N perioden, centen in de eerste maanden) doet G06 bij de
        // nota-generatie. De som over de eenheden == de begroting (AC5.4).
        const nieuweRegels: {
          wooneenheidId: bigint;
          exploitatieCent: number;
          reservefondsCent: number;
        }[] = [];
        for (const [eenheidId, jaar] of jaarPerEenheid) {
          nieuweRegels.push({
            wooneenheidId: eenheidId,
            exploitatieCent: jaar.exploitatie,
            reservefondsCent: jaar.reservefonds,
          });
        }

        // Regels overschrijven (schema is concept; CASCADE-kinderen).
        await tx
          .delete(bijdrageRegel)
          .where(sql`${bijdrageRegel.bijdrageSchemaId} = ${bijdrageSchemaId}`);
        await tx.insert(bijdrageRegel).values(
          nieuweRegels.map((r) => ({
            bijdrageSchemaId: bijdrageSchemaId,
            wooneenheidId: r.wooneenheidId,
            exploitatieCent: r.exploitatieCent,
            reservefondsCent: r.reservefondsCent,
            bron: schema.methode === 'vast_bedrag' ? ('handmatig' as const) : ('berekend' as const),
          })),
        );
        const totaalExploitatie = nieuweRegels.reduce((s, r) => s + r.exploitatieCent, 0);
        const totaalReservefonds = nieuweRegels.reduce((s, r) => s + r.reservefondsCent, 0);
        return {
          regels: nieuweRegels.length,
          totaalExploitatieCenten: totaalExploitatie,
          totaalReservefondsCenten: totaalReservefonds,
        };
      });
      await audit.registreer({
        vveId,
        persoonId: doorPersoonId,
        gebeurtenis: 'bijdrage.herberekend',
        categorie: 'financieel',
        onderwerpTabel: 'bijdrage_schema',
        onderwerpId: bijdrageSchemaId,
        details: { ...uitkomst },
      });
      return uitkomst;
    },

    async zetVasteBedragen(vveId, bijdrageSchemaId, regels, doorPersoonId) {
      if (regels.length === 0) throw new InvoerFout('Ten minste één regel is verplicht.');
      await inTenantTransactie(db, vveId, async (tx) => {
        const [schema] = await tx
          .select()
          .from(bijdrageSchema)
          .where(
            sql`${bijdrageSchema.vveId} = ${vveId} AND ${bijdrageSchema.id} = ${bijdrageSchemaId}`,
          )
          .limit(1);
        if (schema === undefined) throw new NietGevondenFout('Bijdrageschema niet gevonden.');
        if (schema.methode !== 'vast_bedrag') {
          throw new InvoerFout('Vaste bedragen horen bij de methode "vast_bedrag".');
        }
        if (schema.status !== 'concept') {
          throw new InvoerFout('Bedragen wijzigen kan alleen zolang het schema concept is.');
        }
        await tx
          .delete(bijdrageRegel)
          .where(sql`${bijdrageRegel.bijdrageSchemaId} = ${bijdrageSchemaId}`);
        await tx.insert(bijdrageRegel).values(
          regels.map((r) => ({
            bijdrageSchemaId,
            wooneenheidId: r.wooneenheidId,
            exploitatieCent: r.exploitatieCent,
            reservefondsCent: r.reservefondsCent,
            bron: 'handmatig' as const,
          })),
        );
        await audit.registreer({
          vveId,
          persoonId: doorPersoonId,
          gebeurtenis: 'bijdrage.vaste_bedragen',
          categorie: 'financieel',
          onderwerpTabel: 'bijdrage_schema',
          onderwerpId: bijdrageSchemaId,
          details: { aantalRegels: regels.length },
        });
      });
    },

    async detail(vveId, bijdrageSchemaId) {
      return inTenantTransactie(db, vveId, async (tx) => {
        const [schema] = await tx
          .select()
          .from(bijdrageSchema)
          .where(
            sql`${bijdrageSchema.vveId} = ${vveId} AND ${bijdrageSchema.id} = ${bijdrageSchemaId}`,
          )
          .limit(1);
        if (schema === undefined) throw new NietGevondenFout('Bijdrageschema niet gevonden.');

        const regels = await tx
          .select({
            wooneenheidId: bijdrageRegel.wooneenheidId,
            code: wooneenheid.code,
            exploitatieCent: bijdrageRegel.exploitatieCent,
            reservefondsCent: bijdrageRegel.reservefondsCent,
            bron: bijdrageRegel.bron,
          })
          .from(bijdrageRegel)
          .innerJoin(wooneenheid, eq(wooneenheid.id, bijdrageRegel.wooneenheidId))
          .where(sql`${bijdrageRegel.bijdrageSchemaId} = ${bijdrageSchemaId}`)
          .orderBy(asc(wooneenheid.code));

        // AC5.2-analyse: bij vast_bedrag de begroting ernaast en het verschil.
        let dekking: Dekking | null = null;
        if (schema.methode === 'vast_bedrag') {
          const [begrotingRij] = await tx
            .select({ id: begroting.id })
            .from(begroting)
            .where(
              sql`${begroting.vveId} = ${vveId} AND ${begroting.boekjaarId} = ${schema.boekjaarId}`,
            )
            .limit(1);
          if (begrotingRij !== undefined) {
            const [totaal] = await tx
              .select({ som: sql<number>`coalesce(sum(${begrotingsregel.bedragCent}), 0)::int` })
              .from(begrotingsregel)
              .where(sql`${begrotingsregel.begrotingId} = ${begrotingRij.id}`);
            const begrotingBedrag = Bedrag.vanCenten(totaal?.som ?? 0);
            // bijdrage_regel bevat jaarbedragen (de nota-generatie deelt ze
            // door het aantal perioden), dus hier niet nog eens vermenigvuldigen.
            const bijdrageBedrag = regels.reduce(
              (s, r) => s.plus(Bedrag.vanCenten(r.exploitatieCent + r.reservefondsCent)),
              Bedrag.nul(),
            );
            dekking = {
              begrotingCenten: begrotingBedrag.centen,
              bijdrageCenten: bijdrageBedrag.centen,
              dekkingsverschilCenten: begrotingBedrag.min(bijdrageBedrag).centen,
            };
          }
        }

        // AC5.3: het vorige vastgestelde schema (laatste ingangsdatum vóór
        // deze) levert de oude bedragen voor de vergelijking.
        const [vorig] = await tx
          .select({ id: bijdrageSchema.id })
          .from(bijdrageSchema)
          .where(
            and(
              eq(bijdrageSchema.vveId, vveId),
              eq(bijdrageSchema.status, 'vastgesteld'),
              lt(bijdrageSchema.ingangsdatum, schema.ingangsdatum),
            ),
          )
          .orderBy(desc(bijdrageSchema.ingangsdatum))
          .limit(1);
        const vorigeRegels =
          vorig === undefined
            ? []
            : await tx
                .select({
                  wooneenheidId: bijdrageRegel.wooneenheidId,
                  som: sql<string>`(${bijdrageRegel.exploitatieCent} + ${bijdrageRegel.reservefondsCent})::bigint`,
                })
                .from(bijdrageRegel)
                .where(eq(bijdrageRegel.bijdrageSchemaId, vorig.id));

        const eenheden = await actieveEenheden(tx, vveId, schema.ingangsdatum);
        const eigenaren = await tx
          .select({
            wooneenheidId: eigenaarschap.wooneenheidId,
            isPrimair: eigenaarschap.isPrimairContact,
            voornaam: persoon.voornaam,
            tussenvoegsel: persoon.tussenvoegsel,
            achternaam: persoon.achternaam,
          })
          .from(eigenaarschap)
          .innerJoin(persoon, eq(persoon.id, eigenaarschap.persoonId))
          .where(
            sql`${eigenaarschap.vveId} = ${vveId} AND ${eigenaarschap.periode} @> ${schema.ingangsdatum}::date`,
          );

        const vergelijking: EenheidVergelijking[] = eenheden.map((e) => {
          const regel = regels.find((r) => r.wooneenheidId === e.id);
          const oud = vorigeRegels.find((r) => r.wooneenheidId === e.id);
          const vanEenheid = eigenaren.filter((x) => x.wooneenheidId === e.id);
          const eigenaar = vanEenheid.find((x) => x.isPrimair) ?? vanEenheid[0];
          return {
            wooneenheidId: e.id,
            code: e.code,
            exploitatieCent: regel?.exploitatieCent ?? null,
            reservefondsCent: regel?.reservefondsCent ?? null,
            vorigJaarCent: oud === undefined ? null : Number(oud.som),
            eigenaar:
              eigenaar === undefined
                ? null
                : [eigenaar.voornaam, eigenaar.tussenvoegsel, eigenaar.achternaam]
                    .filter((d) => d !== null && d !== '')
                    .join(' '),
          };
        });

        return {
          schema: {
            id: schema.id,
            methode: schema.methode,
            periodiciteit: schema.periodiciteit,
            ingangsdatum: schema.ingangsdatum,
            boekjaarId: schema.boekjaarId,
            status: schema.status,
          },
          regels,
          dekking,
          eenheden: vergelijking,
          vorigSchemaId: vorig?.id ?? null,
        };
      });
    },

    async lijst(vveId) {
      return inTenantTransactie(db, vveId, async (tx) => {
        const rijen = await tx
          .select({
            id: bijdrageSchema.id,
            boekjaarId: bijdrageSchema.boekjaarId,
            jaar: boekjaar.jaar,
            methode: bijdrageSchema.methode,
            periodiciteit: bijdrageSchema.periodiciteit,
            ingangsdatum: bijdrageSchema.ingangsdatum,
            status: bijdrageSchema.status,
            aantalRegels: sql<number>`(SELECT count(*) FROM bijdrage_regel r WHERE r.bijdrage_schema_id = ${bijdrageSchema.id})::int`,
            jaarTotaalCent: sql<string>`(SELECT coalesce(sum(r.exploitatie_cent + r.reservefonds_cent), 0) FROM bijdrage_regel r WHERE r.bijdrage_schema_id = ${bijdrageSchema.id})::bigint`,
          })
          .from(bijdrageSchema)
          .innerJoin(boekjaar, eq(boekjaar.id, bijdrageSchema.boekjaarId))
          .where(eq(bijdrageSchema.vveId, vveId))
          .orderBy(desc(bijdrageSchema.ingangsdatum));
        return rijen.map((r) => ({ ...r, jaarTotaalCent: Number(r.jaarTotaalCent) }));
      });
    },

    async vaststellen(vveId, bijdrageSchemaId, doorPersoonId) {
      const uitkomst = await inTenantTransactie(db, vveId, async (tx) => {
        const [schema] = await tx
          .select()
          .from(bijdrageSchema)
          .where(
            sql`${bijdrageSchema.vveId} = ${vveId} AND ${bijdrageSchema.id} = ${bijdrageSchemaId}`,
          )
          .for('update')
          .limit(1);
        if (schema === undefined) throw new NietGevondenFout('Bijdrageschema niet gevonden.');
        if (schema.status !== 'concept') {
          throw new InvoerFout(
            'Dit schema is al vastgesteld; maak voor een wijziging een nieuw schema met een latere ingangsdatum.',
          );
        }
        const [jaar] = await tx
          .select({ status: boekjaar.status, start: boekjaar.startDatum, eind: boekjaar.eindDatum })
          .from(boekjaar)
          .where(eq(boekjaar.id, schema.boekjaarId))
          .limit(1);
        if (jaar === undefined) throw new NietGevondenFout('Boekjaar niet gevonden.');
        if (jaar.status !== 'open' && jaar.status !== 'concept') {
          throw new InvoerFout(
            'Het boekjaar is afgesloten; daarin kan geen schema meer worden vastgesteld.',
          );
        }
        if (schema.ingangsdatum < jaar.start || schema.ingangsdatum > jaar.eind) {
          throw new InvoerFout('De ingangsdatum valt buiten het boekjaar.');
        }
        if (schema.methode === 'uit_begroting') {
          const [b] = await tx
            .select({ status: begroting.status })
            .from(begroting)
            .where(
              sql`${begroting.vveId} = ${vveId} AND ${begroting.boekjaarId} = ${schema.boekjaarId}`,
            )
            .limit(1);
          if (b?.status !== 'vastgesteld') {
            throw new InvoerFout(
              'Bijdragen uit de begroting kunnen pas worden vastgesteld als de begroting is vastgesteld (AC5.1).',
            );
          }
        }
        const regels = await tx
          .select({
            wooneenheidId: bijdrageRegel.wooneenheidId,
            exploitatieCent: bijdrageRegel.exploitatieCent,
            reservefondsCent: bijdrageRegel.reservefondsCent,
          })
          .from(bijdrageRegel)
          .where(eq(bijdrageRegel.bijdrageSchemaId, bijdrageSchemaId));
        const eenheden = await actieveEenheden(tx, vveId, schema.ingangsdatum);
        const zonder = eenheden.filter((e) => !regels.some((r) => r.wooneenheidId === e.id));
        if (zonder.length > 0) {
          throw new InvoerFout(
            `Nog geen bedrag voor ${zonder.map((e) => e.code).join(', ')}. Vul 0 in als een eenheid niets betaalt.`,
          );
        }
        const jaarTotaal = regels.reduce((s, r) => s + r.exploitatieCent + r.reservefondsCent, 0);
        if (jaarTotaal <= 0) throw new InvoerFout('Het schema levert geen bijdragen op.');
        await tx
          .update(bijdrageSchema)
          .set({ status: 'vastgesteld' })
          .where(eq(bijdrageSchema.id, bijdrageSchemaId));
        return { aantalRegels: regels.length, jaarTotaalCent: jaarTotaal };
      });
      await audit.registreer({
        vveId,
        persoonId: doorPersoonId,
        gebeurtenis: 'bijdrage.vastgesteld',
        categorie: 'financieel',
        onderwerpTabel: 'bijdrage_schema',
        onderwerpId: bijdrageSchemaId,
        details: { ...uitkomst },
      });
      return uitkomst;
    },

    async verwijder(vveId, bijdrageSchemaId, doorPersoonId) {
      await inTenantTransactie(db, vveId, async (tx) => {
        const [schema] = await tx
          .select({ status: bijdrageSchema.status })
          .from(bijdrageSchema)
          .where(
            sql`${bijdrageSchema.vveId} = ${vveId} AND ${bijdrageSchema.id} = ${bijdrageSchemaId}`,
          )
          .limit(1);
        if (schema === undefined) throw new NietGevondenFout('Bijdrageschema niet gevonden.');
        if (schema.status !== 'concept') {
          throw new InvoerFout('Alleen een concept kan worden verwijderd.');
        }
        await tx.delete(bijdrageSchema).where(eq(bijdrageSchema.id, bijdrageSchemaId));
      });
      await audit.registreer({
        vveId,
        persoonId: doorPersoonId,
        gebeurtenis: 'bijdrage.verwijderd',
        categorie: 'financieel',
        onderwerpTabel: 'bijdrage_schema',
        onderwerpId: bijdrageSchemaId,
        details: {},
      });
    },
  };
}

/** Eenheden die op de peildatum bestaan (niet vóór die datum opgeheven). */
async function actieveEenheden(
  tx: Parameters<Parameters<typeof inTenantTransactie>[2]>[0],
  vveId: bigint,
  peildatum: string,
): Promise<{ id: bigint; code: string }[]> {
  return tx
    .select({ id: wooneenheid.id, code: wooneenheid.code })
    .from(wooneenheid)
    .where(
      sql`${wooneenheid.vveId} = ${vveId} AND (${wooneenheid.actiefTot} IS NULL OR ${wooneenheid.actiefTot} > ${peildatum}::date)`,
    )
    .orderBy(asc(wooneenheid.code));
}
