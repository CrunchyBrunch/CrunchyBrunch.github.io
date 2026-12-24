export type ProjectGroup = "Engineering tools" | "Personal software";

export interface ProjectLink {
  readonly label: string;
  readonly href: string;
  readonly kind: "github" | "demo" | "film";
}

export interface ProjectMetric {
  readonly value: string;
  readonly label: string;
  readonly scope: string;
}

export interface ProjectSection {
  readonly id: string;
  readonly title: string;
  readonly paragraphs?: readonly string[];
  readonly items?: readonly string[];
  readonly figure?: ProjectFigure;
  readonly metrics?: readonly ProjectMetric[];
  readonly note?: string;
}

export interface ProjectFigure {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly caption: string;
  /** Landscape interface captures stay full width in the case-study column. */
  readonly wide?: boolean;
}

export interface Project {
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
  readonly group: ProjectGroup;
  readonly type: string;
  readonly status: string;
  readonly summary: string;
  readonly introduction: string;
  readonly tagline?: string;
  readonly leadFigure?: ProjectFigure;
  readonly figures?: readonly ProjectFigure[];
  readonly brandMark?: string;
  /** A phone screenshot shown beside the title. */
  readonly screenshot?: ProjectFigure;
  readonly sections: readonly ProjectSection[];
  readonly cardTags: readonly string[];
  readonly technologies: readonly string[];
  readonly technicalNotes: readonly string[];
  readonly links: readonly ProjectLink[];
}

// The owner confirmed on 2026-12-06 that the site may link the SDI film (it includes excerpts of real
// drawing sets). Set this to false to remove the link and its rights note.
const sdiFilmLinkAuthorized = true;

// Display order also controls the next-project links on each case study.
export const projects: readonly Project[] = [
  {
    slug: "structural-drawing-intelligence",
    name: "Structural Drawing Intelligence",
    shortName: "SDI",
    group: "Engineering tools",
    type: "Drawing-review prototype",
    status: "Independent prototype · Nittany AI Challenge, Dec. 2026",
    tagline: "Drawing checks that show their evidence.",
    summary:
      "SDI reads a structural PDF drawing set, pairs each plan with the schedule that governs it, and flags size labels that disagree. Each flag shows both sources, and the engineer decides.",
    introduction:
      "A beam is defined twice: as a size label on a framing plan and as a row in a schedule. When the two disagree, someone has to ask which one to build. I kept running into this during my structural engineering internship, and I wanted the question raised at the desk, with its evidence attached.",
    leadFigure: {
      src: "/project-evidence/sdi-review.webp",
      width: 2400,
      height: 1350,
      alt: "SDI's review screen on a fictitious drawing set. The beam label B4 on a second-floor framing plan is clouded in red, and a side panel shows 300 by 600 on the plan against 300 by 450 in the schedule.",
      caption: "SDI reviewing Cedar Annex, a fictitious drawing set made for this page. The plan labels B4 as 300 × 600. The governing schedule lists 300 × 450.",
      wide: true,
    },
    sections: [
      {
        id: "plan-against-schedule",
        title: "Checking a plan against its schedule",
        paragraphs: [
          "SDI finds the structural sheets, separates schedules from plan labels, and compares each label that gives a size with the schedule that governs its sheet and level. Where they differ, it clouds the label and shows both sources side by side.",
          "SDI reports the disagreement. It doesn't say which side is right. That stays with the design team.",
          "A clean result only means something if you know what was read, so the Coverage tab lists every sheet SDI read, the schedule rows and plan labels it found, and what it skipped.",
        ],
        figure: {
          src: "/project-evidence/sdi-coverage.webp",
          width: 2400,
          height: 1350,
          alt: "SDI's Coverage tab for the fictitious drawing set: three sheets read, with schedule rows and plan labels counted for each, and one architectural sheet skipped.",
          caption: "The Coverage tab for the same fictitious set: three sheets read, one architectural sheet skipped.",
          wide: true,
        },
      },
      {
        id: "evidence-on-real-drawings",
        title: "Evidence on real drawings",
        paragraphs: [
          "I tested SDI on three real drawing sets and two non-drawing PDFs. I don't distribute the sets, and these are counts only.",
        ],
        metrics: [
          {
            value: "106",
            label: "size labels compared with a schedule",
            scope: "One 7-sheet reinforced-concrete set. 105 matched. SDI reported 1 discrepancy, and that discrepancy was confirmed on the rendered drawing (1 of 1).",
          },
          {
            value: "57 of 57",
            label: "hand-counted labels read correctly",
            scope: "Three sampled plan regions across two sets. The development agent counted each region by eye before listing SDI's output. This is a spot check, not an accuracy rate.",
          },
          {
            value: "0",
            label: "findings on two non-drawing PDF reports",
            scope: "207 pages in total, used as negative tests. Before a title-block rule was added, one report produced 240 false findings.",
          },
        ],
        note: "These are machine-assisted checks by an AI development agent, from a validation run on engine 2.0.1 in December 2026. No independent engineer has reviewed them.",
      },
      {
        id: "optional-second-reading",
        title: "An optional second reading",
        paragraphs: [
          "Some schedules use layouts the rules don't read. With consent for each drawing set, Claude reads the schedule text and nothing else: no images, plan text or file name. SDI shows what will be sent and what it should cost before anything leaves the computer.",
          "SDI then checks every row Claude reports against the drawing text. Rows that don't trace back are rejected. Nothing Claude reports changes a finding. The engineer confirms or dismisses it.",
        ],
        figure: {
          src: "/project-evidence/sdi-ai-check.webp",
          width: 2400,
          height: 1350,
          alt: "SDI's AI check tab on the fictitious drawing set, listing what would be sent, where, the estimated cost, a link to the exact text, and an unticked consent box.",
          caption: "The AI check tab on the fictitious set. Nothing is sent until the consent box is ticked.",
          wide: true,
        },
      },
      {
        id: "where-it-stops",
        title: "Where it stops",
        items: [
          "SDI reads text-based PDFs only. There is no OCR.",
          "Some graphical and notes-style schedules aren't read by the rules. The optional AI check reads some of them.",
          "Plans that give marks without sizes can't be size-checked. On a 117-page, publicly issued set, SDI found the 21 structural sheets but had no sizes to compare.",
          "Counts are label instances, not physical members.",
          "SDI reports the disagreements it finds in the labels it can read. It doesn't find every error, and a clean result doesn't show that a set is consistent.",
          "SDI checks how a drawing reads, not the design. Every result needs an engineer's confirmation.",
        ],
      },
      {
        id: "who-did-what",
        title: "Who did what",
        paragraphs: [
          "SDI is my project. I chose the problem, set the engineering direction, and make the decisions about what it checks, what it leaves to the engineer and what it claims.",
          "AI tools assisted at each stage. GPT (OpenAI) helped develop the concept, plan the work and review the technical approach. Claude Code (Anthropic) and Kiro did the implementation under my direction. In the app, Claude optionally reads schedules, only with consent.",
        ],
      },
    ],
    cardTags: ["Drawing review", "PDF analysis", "Optional AI check"],
    technologies: ["Python", "PyMuPDF", "Rule-based layout engine", "Local web interface", "Claude API (optional)"],
    technicalNotes: [
      "SDI is an independent student prototype for the Nittany AI Challenge. It isn't a GPI product, and no GPI drawings were used.",
      "It runs on the engineer's computer. Drawings aren't uploaded. The optional AI check sends schedule text only, after consent.",
      "The screenshots show a fictitious drawing set made for this page. The real drawing sets aren't shown here or distributed.",
      ...(sdiFilmLinkAuthorized ? ["The film includes excerpts of real drawing sets. Their rights remain with their owners."] : []),
      "The source code is private.",
    ],
    links: sdiFilmLinkAuthorized
      ? [{ label: "Watch the film (4:54)", href: "https://youtu.be/SWdQu5wVlik", kind: "film" }]
      : [],
  },
  {
    slug: "cad-revit-wind-generator",
    name: "CAD–Revit C&C Wind Generator",
    shortName: "C&C Wind Generator",
    group: "Engineering tools",
    type: "Calculation-to-drawing workflow",
    status: "Internal CAD tool · Revit in development",
    summary:
      "I built a Windows tool to carry completed TEDDS wind-pressure results into CAD details and QC files. A separate Revit version is in development.",
    introduction:
      "Finishing a wind-pressure calculation doesn't finish the drawing. I wanted to spend less time copying the results while keeping the transfer easy to check.",
    figures: [
      {
        src: "/project-evidence/cad-generated-detail.webp",
        width: 1870,
        height: 860,
        alt: "Generated CAD detail with roof and wall pressure rows organized by zone and tributary area, followed by sign and zone notes.",
        caption: "Render of a DXF generated by the released CAD tool. The pressures and zone distances come from fictional TEDDS-format inputs.",
      },
    ],
    sections: [
      {
        id: "calculation-to-drawing",
        title: "From a completed calculation to a drawing",
        paragraphs: [
          "The workflow starts with a Word export of a completed Tekla TEDDS component-and-cladding calculation. My Python application reads the tables, organizes the pressure results, and creates a DXF detail alongside CSV, JSON, and QC files.",
          "The CAD workflow is packaged for Windows, so coworkers can use it without installing Python. It transfers calculated values; it does not calculate wind loads or decide where they apply.",
        ],
      },
      {
        id: "checking-the-transfer",
        title: "Keeping the transfer checkable",
        paragraphs: [
          "The engineer checks values, signs, zones, and applicability against the governing calculation and the final drawing.",
        ],
        items: [
          "The parser preserves separate component and effective-area rows rather than collapsing them into one pressure value.",
          "Zone 3 and Zone 5 distances and note applicability are handled independently, with review-sensitive choices left to the user.",
          "Normalized CSV and JSON outputs and a QC report make it possible to compare the drawing with the governing calculation.",
        ],
      },
      {
        id: "cad-and-revit",
        title: "CAD works. Revit is a separate step.",
        paragraphs: [
          "The CAD workflow has been tested in AutoCAD and is available internally. The preferred output is a DXF detail, with a simpler text-based DXF available for diagnosis.",
          "The Revit 2025 renderer is a separate development track. In live Revit tests it drew the full blank detail layout. It doesn't fill in pressure values yet, and final acceptance is still pending.",
        ],
      },
    ],
    cardTags: ["TEDDS to CAD", "Python", "Drawing QC"],
    technologies: ["Python", "python-docx", "ezdxf", "PyInstaller", "AutoCAD / DXF", "Revit API / C#"],
    technicalNotes: [
      "Preferred DXF output uses AC1015. The diagnostic LINE/TEXT fallback uses AC1009.",
      "The Revit renderer validates templates and can roll back failed transactions.",
      "The source code, office templates, and employer project drawings are private.",
    ],
    links: [],
  },
  {
    slug: "aisc-section-finder",
    name: "AISC Section Finder",
    shortName: "AISC Section Finder",
    group: "Engineering tools",
    type: "Existing-member investigation",
    status: "Internal Windows application",
    summary:
      "Field measurements rarely match catalog dimensions exactly. This Python tool ranks likely steel sections so an engineer has a better place to start.",
    introduction:
      "I built this at GPI to make it easier to check field measurements against the AISC catalog without treating any single match as definitive.",
    figures: [
      {
        src: "/project-evidence/aisc-search.webp",
        width: 2107,
        height: 862,
        alt: "Section Finder showing four W-shape input dimensions, a 0.30-inch tolerance, and three ranked results with the top match and a separate alternative highlighted.",
        caption: "Fictional field measurements give three candidates. The top row is the closest dimensional match, and the green row is the alternative under the selected weight criterion.",
      },
    ],
    sections: [
      {
        id: "field-to-shortlist",
        title: "From field measurements to likely sections",
        paragraphs: [
          "Choose a shape family, enter the dimensions you measured, and set a search tolerance. Decimal and fractional inputs are accepted. The tool filters the catalog and ranks the remaining sections by weighted dimensional match.",
        ],
        items: [
          "W shapes: depth, flange width, flange thickness, and optional web thickness.",
          "Channels (C): depth, flange width, and web thickness.",
          "Angles (L): both leg dimensions and thickness.",
        ],
      },
      {
        id: "reading-results",
        title: "A match is a starting point",
        paragraphs: [
          "Results show the section label, key dimensions, weight, section modulus, area, match score, and relative confidence. A separate conservative alternative can be selected from near matches by weight, section modulus, or area.",
          "The shortlist guides field verification and engineering review. A dimensional match alone can't establish the member's identity or capacity.",
        ],
      },
      {
        id: "using-the-tool",
        title: "Making it practical to use",
        paragraphs: [
          "The packaged Windows app supports all three shape families, keyboard-first entry, a resizable interface, and light and dark themes. It is distributed internally, so using it does not require a Python setup.",
        ],
      },
    ],
    cardTags: ["Field investigation", "Steel sections", "Python"],
    technologies: ["Python", "Tkinter", "pandas", "openpyxl", "PyInstaller"],
    technicalNotes: [
      "The default tolerance is 0.25 inches per measured dimension. Confidence is a relative match score, not a probability of correct identification.",
      "The expected database sheet and required columns are checked at startup.",
      "The AISC Shapes Database is licensed reference material and is not distributed on this site. The tool is not an official AISC product.",
    ],
    links: [],
  },
  {
    slug: "design-criteria-calculator",
    name: "Design Criteria Calculator",
    shortName: "Design Criteria",
    group: "Engineering tools",
    type: "Design criteria workbook",
    status: "Internal workbook · In development",
    summary:
      "An Excel workbook that brings structural design inputs and calculation helpers together, with assumptions and unfinished checks kept visible.",
    introduction:
      "Design criteria have a habit of ending up in too many places: hazard reports, reference tables, spreadsheets, and separate engineering decisions. I wanted a clearer way to bring them together and review what goes into the calculation package.",
    figures: [
      {
        src: "/project-evidence/criteria-snow.webp",
        width: 1714,
        height: 627,
        alt: "Snow design worksheet with separate columns for values, sources, and review notes, plus editable engineer overrides.",
        caption: "With fictional inputs, the snow worksheet shows the suggested thermal factor beside the engineer’s override.",
      },
      {
        src: "/project-evidence/criteria-output-tight.webp",
        width: 1099,
        height: 585,
        alt: "Workbook output excerpt combining snow and wind criteria and referring component-and-cladding pressures to TEDDS.",
        caption: "Summary from the same demonstration workbook. The output brings snow and wind criteria together and points to TEDDS for component-and-cladding pressures.",
      },
    ],
    sections: [
      {
        id: "different-kinds-of-input",
        title: "Not every input means the same thing",
        paragraphs: [
          "A value copied from a hazard report, a formula result, and an engineer's selection shouldn't look interchangeable. The workbook separates inputs, calculations, sources, and guidance so the origin of a value stays visible.",
          "Hazard values are entered from external reports, engineer selections stay editable, and unfinished checks are marked VERIFY or Needs Review.",
        ],
      },
      {
        id: "calculation-helpers",
        title: "Where formulas help",
        items: [
          "Snow: factors for exposure, thermal conditions, and importance; flat-roof snow pressure; and a controlled slope-factor interpolation helper.",
          "Wind: a directional exposure review framework with engineer overrides, rather than an automatic exposure decision.",
          "Seismic: system lookup for R, Ω₀, Cd, and permitted-height status, with approximate-period and equivalent-lateral-force Cs guidance.",
          "Project information, rain, geotechnical inputs, and an expandable gravity-load table feed a consolidated output sheet alongside the other criteria.",
        ],
      },
      {
        id: "reviewable-summary",
        title: "One summary, with the working still visible",
        paragraphs: [
          "The output sheet collects selected values for review. The next engineer can trace each value back to its input, reference, or assumption.",
          "Full wind-pressure, component-and-cladding, and snow drift calculations are outside the workbook's scope.",
        ],
      },
    ],
    cardTags: ["Excel", "ASCE 7-16", "Design inputs"],
    technologies: ["Excel", "Formula-driven workflows", "ASCE 7-16", "Engineering QC"],
    technicalNotes: [
      "Fourteen sheets include centralized lookup tables and dedicated QC sheets.",
      "External design criteria and reference values need verification for the project. Formula results do not replace checking applicability and assumptions.",
      "The workbook and its reference content are internal and are not downloadable here.",
    ],
    links: [],
  },
  {
    slug: "fit-roulette",
    brandMark: "/project-marks/fit-roulette.svg",
    name: "Fit Roulette",
    shortName: "Fit Roulette",
    group: "Personal software",
    type: "Wardrobe PWA",
    status: "Public · Version 2.0.0",
    summary:
      "Fit Roulette has one outfit waiting when I open it, picked from clothes I already own. I wear it, say why not, or swipe for another. Wardrobe data stays in the browser.",
    introduction:
      "A simple randomizer was a start. Using it regularly gave me a much longer list of things I wanted it to understand, so version 2.0 replaced the randomizer with a picker that scores whole outfits.",
    screenshot: {
      src: "/project-evidence/fit-today.webp",
      width: 880,
      height: 1912,
      alt: "Fit Roulette on mobile with a drawn office outfit of a navy polo, khaki chinos and brown dress shoes. Below it are a Wear it button and six reasons to pass, such as Too warm and In the wash.",
      caption: "Version 2.0.0 with its sample closet.",
    },
    sections: [
      {
        id: "more-than-random",
        title: "A little less random than the name suggests",
        paragraphs: [
          "The app scores combinations for color, dress level, pattern, warmth and how recently I wore each piece. Some things are rules, not scores: no shorts in the cold, and no sweater with a hoodie.",
          "Tapping Wear it logs the outfit. Otherwise I tap a reason, such as too warm, too dressy or in the wash, and the app offers something else. I can also swipe for another outfit, or tap one piece to keep it, swap it or leave it out.",
        ],
      },
      {
        id: "using-it-every-day",
        title: "The parts that grew out of using it",
        figure: {
          src: "/project-evidence/fit-insights.webp",
          width: 880,
          height: 1912,
          alt: "Fit Roulette Insights showing 12 sample garments, one logged outfit, and a chart of the closet mix.",
          caption: "Insights after logging one outfit in the sample closet.",
        },
        items: [
          "Closet editing includes availability and archive states, duplicate warnings, and protection for unsaved changes. Pieces sent to the wash wait on a shelf until I mark them clean.",
          "Outfit history supports manual logging and editing, with saved garment snapshots so past outfits don't silently change when the closet does.",
          "Optional weather uses the forecast for the hours I'll be out. Without it, the app dresses me for a mild day and says so. Location is only requested with consent.",
          "Read-only insights show closet composition, logged activity, and compatibility coverage without treating a suggested outfit as one actually worn.",
        ],
      },
      {
        id: "keeping-data-local",
        title: "My closet doesn't need an account",
        paragraphs: [
          "Fit Roulette is a static HTML, CSS, and JavaScript app. Wardrobe and history data live in localStorage, and a service worker caches the app for offline use. There is no account, backend, or uploaded closet database.",
          "JSON export and restore let me keep my own backup. Migrations preserve a recovery copy before replacing older data.",
        ],
      },
      {
        id: "ongoing-work",
        title: "A small annoyance, a substantial project",
        paragraphs: [
          "This is the project I keep coming back to because I use it. The interesting work is often in the small interactions I notice after the original idea already works.",
          "The picker was tested in simulation, with made-up closets and a year of real weather data from four cities. It hasn't been formally tested with a real closet or on a physical iPhone.",
        ],
      },
    ],
    cardTags: ["Outfit picker", "PWA", "Local storage"],
    technologies: ["HTML", "CSS", "JavaScript", "PWA", "Service Worker", "localStorage"],
    technicalNotes: [
      "Opt-in weather sends rounded coordinates to Open-Meteo, never wardrobe or outfit-history data. Weather can also be set by hand, without location or network access.",
      "Learned taste stays off until it predicts my past choices better than the standard picker. It is tested on the device.",
      "Insights are calculated locally. Coverage analysis reports a lower bound if its candidate limit is reached; it does not extrapolate a total.",
      "The picker handles a base, a mid layer and an outer layer. Dresses and one-piece outfits don't fit the model, and it doesn't judge physical fit.",
    ],
    links: [
      { label: "Try Fit Roulette", href: "https://crunchybrunch.github.io/fit-roulette/", kind: "demo" },
      { label: "View GitHub", href: "https://github.com/CrunchyBrunch/fit-roulette", kind: "github" },
    ],
  },
  {
    slug: "lionlog",
    brandMark: "/project-marks/lionlog.svg",
    name: "LionLog",
    shortName: "LionLog",
    group: "Personal software",
    type: "Penn State dining plate picker",
    status: "Public · Version 0.6.0 · In development",
    summary:
      "An unofficial Penn State dining app. Pick a hall, answer one question about what you don't eat, and it suggests a balanced plate from that day's menu.",
    introduction:
      "I wanted to check what was serving at the dining hall without digging through several pages on my phone. A list of foods still left the harder question, which is what to put on the plate.",
    screenshot: {
      src: "/project-evidence/lionlog-plate.webp",
      width: 780,
      height: 2260,
      alt: "LionLog on mobile with a drawn plate for a sample dinner: herb roasted chicken from The Grill, and brown rice and roasted broccoli from Grain & Greens. Buttons offer Another plate and Get this plate.",
      caption: "Version 0.6.0 with its sample menu, not a real Penn State menu.",
    },
    sections: [
      {
        id: "starting-with-a-plate",
        title: "Starting with a plate",
        paragraphs: [
          "LionLog draws a meal from the day's menu and lists the foods and the counters that serve them. I can ask for another plate, or tap a food to swap it, change the amount or keep it. Get this plate turns the meal into a checklist by counter.",
          "Nutrition numbers stay hidden until you ask for them. Students who track macros can set exact targets.",
        ],
      },
      {
        id: "food-rules",
        title: "What the food rules can't promise",
        paragraphs: [
          "Allergy and diet filters check Penn State's labels and the ingredient text, and hide foods with no listed ingredients. The second check is there because some published labels disagree with their own ingredients.",
          "The filters can't establish that a food is safe. They can't see shared utensils, recipe changes or substitutions, and the app says so wherever an allergy is chosen.",
        ],
      },
      {
        id: "trusting-the-data",
        title: "The harder part is knowing what to show",
        paragraphs: [
          "A separate workflow reads and validates Penn State's public menus before publishing static snapshots for the app. The app labels older menus and shows when menu data is unavailable.",
          "Sample demo is available separately, under Menu source. It uses illustrative menu data, and the app never switches to it automatically.",
        ],
      },
      {
        id: "where-it-stands",
        title: "Where it stands",
        paragraphs: [
          "The app is available on GitHub Pages. Menu coverage depends on the latest successful publication. The plate rules were checked offline against past published menus. It hasn't been tested with first-time students yet, and a dietitian hasn't reviewed it.",
          "LionLog is independent of Penn State and uses public menu pages. Its plates are general suggestions, not medical advice.",
        ],
      },
    ],
    cardTags: ["Dining menus", "Meal suggestions", "Food filters"],
    technologies: ["React", "TypeScript", "Vinext", "Vite", "Zod", "PWA"],
    technicalNotes: [
      "Public-menu HTML is parsed outside the browser app. Snapshots are validated at ingestion and again before static export.",
      "Preparing a snapshot and promoting it to GitHub Pages are separate steps. A failed promotion can leave the previous publication in place.",
      "Food rules, stations and plates stay on the device. There are no accounts, and nothing is logged as eaten.",
    ],
    links: [
      { label: "Try LionLog", href: "https://crunchybrunch.github.io/lionlog/", kind: "demo" },
      { label: "View GitHub", href: "https://github.com/CrunchyBrunch/LionLog", kind: "github" },
    ],
  },
  {
    slug: "margin-of-error",
    brandMark: "/project-marks/margin-of-error.svg",
    name: "Margin of Error",
    shortName: "Margin of Error",
    group: "Personal software",
    type: "Study game",
    status: "Public · In development",
    summary:
      "A study game for a computer. I solve a problem on paper, then bet how sure I am of the answer. When a wrong answer matches a common mistake, that mistake comes back later with new numbers.",
    introduction:
      "I made this to study for my own finals. A wrong answer I was unsure about is no surprise. One I was sure about is worth finding before the exam, so the game asks how sure I am before it shows the key.",
    leadFigure: {
      src: "/project-evidence/moe-bet.webp",
      width: 1600,
      height: 900,
      wide: true,
      alt: "A Margin of Error problem about a block sliding down a 35 degree incline. The normal force and acceleration are filled in, and three lamps below them are labelled Hunch, Sure and Certain.",
      caption: "A Dynamics problem from the public edition. Lighting a lamp places the bet and hands in the answer.",
    },
    sections: [
      {
        id: "betting-honestly",
        title: "The honest bet pays best",
        paragraphs: [
          "There are three bets: Hunch, Sure and Certain. A bigger bet pays more when I'm right and costs more when I'm wrong. Certain only pays off if I expect at least four fifths of the credit.",
          "The points follow a straight line in the credit earned, so bluffing never helps. The idea comes from certainty-based marking at University College London.",
        ],
      },
      {
        id: "mistakes-with-names",
        title: "Mistakes that come back",
        paragraphs: [
          "Each calculation knows the wrong answers that common mistakes produce. Using N\u00a0=\u00a0mg on a slope gives one particular wrong number. If I hand that number in, the game names the mistake and turns it into a masked enemy.",
          "It's due again after three hours, in a new problem where the same mistake is possible. I have to beat it twice, the second time after a night.",
        ],
        figure: {
          src: "/project-evidence/moe-nemesis.webp",
          width: 1584,
          height: 882,
          wide: true,
          alt: "The same incline problem after a wrong answer of 225.6 newtons against a key of 185. The game names the mistake The Flat Earther and asks which of three lines of the solution is right.",
          caption: "The same problem, answered with N\u00a0=\u00a0mg. The solution stops at the line that broke and asks for the right one.",
        },
      },
      {
        id: "courses",
        title: "Two courses, or your own notes",
        items: [
          "Dynamics covers 23 skills and linear algebra covers 32. Every problem was written for the game. None comes from an exam, homework or textbook.",
          "The game can also read slides, PDFs and notes, and cut questions from their own lines without an AI. About one in three of those questions is poor, and one click removes it.",
        ],
      },
      {
        id: "what-it-cannot-claim",
        title: "What I can't claim yet",
        paragraphs: [
          "Nobody has measured whether it raises grades. Its exam estimate is a model, not a promise, and it stays blank until at least half of the exam has been practiced.",
          "I designed and playtested the game. AI coding agents wrote most of the code.",
        ],
      },
    ],
    cardTags: ["Study game", "Confidence bets", "Spaced practice"],
    technologies: ["HTML", "CSS", "JavaScript", "WebGL", "PWA", "localStorage", "IndexedDB"],
    technicalNotes: [
      "It needs Chrome or Edge, a window at least 840 px wide, and paper. There is no phone version. It has only been tested on Windows 11.",
      "There is no account or server. Progress and imported files stay in the browser, and a save file can be exported.",
      "Review dates use the FSRS forgetting curve, which was fitted to flashcards, so they are a guide.",
      "Written answers are marked by the player against the key ideas.",
      "The public edition is open source under GPL-3.0. It uses Mozilla's PDF reader and no other libraries.",
    ],
    links: [
      { label: "Try Margin of Error", href: "https://crunchybrunch.github.io/margin-of-error-open/", kind: "demo" },
      { label: "View GitHub", href: "https://github.com/CrunchyBrunch/margin-of-error-open", kind: "github" },
    ],
  },
] as const;

export const engineeringProjects = projects.filter((project) => project.group === "Engineering tools");
export const personalProjects = projects.filter((project) => project.group === "Personal software");

export function getProject(slug: string): Project {
  const project = projects.find((candidate) => candidate.slug === slug);
  if (!project) throw new Error(`Unknown project slug: ${slug}`);
  return project;
}
